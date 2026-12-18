extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, Env};

#[allow(dead_code)]
mod params {
    include!("../fixtures/params.rs");
}

const VK: &[u8] = include_bytes!("../fixtures/vk");
const PROOF: &[u8] = include_bytes!("../fixtures/valid.proof");

fn unhex(env: &Env, s: &str) -> BytesN<32> {
    let mut out = [0u8; 32];
    for i in 0..32 {
        out[i] = u8::from_str_radix(&s[2 * i..2 * i + 2], 16).unwrap();
    }
    BytesN::from_array(env, &out)
}

struct Ctx<'a> {
    env: Env,
    client: RevenueVerifierClient<'a>,
    commitment: BytesN<32>,
}

fn setup<'a>() -> Ctx<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    let admin = Address::generate(&env);
    let id = env.register(
        RevenueVerifier,
        (
            admin,
            Bytes::from_slice(&env, VK),
            unhex(&env, params::ORACLE_KEY_HASH),
        ),
    );
    let client = RevenueVerifierClient::new(&env, &id);
    client.set_facility(&Address::generate(&env));
    let commitment = unhex(&env, params::RATE_COMMITMENT);
    Ctx {
        env,
        client,
        commitment,
    }
}

fn proof(c: &Ctx) -> Bytes {
    Bytes::from_slice(&c.env, PROOF)
}

fn call(
    c: &Ctx,
    period: u64,
    min_rev: u64,
    due: u64,
    commitment: &BytesN<32>,
    p: &Bytes,
) -> Result<(), Error> {
    match c
        .client
        .try_verify_repayment(&params::STARTUP_ID, &period, commitment, &min_rev, &due, p)
    {
        Ok(Ok(())) => Ok(()),
        Err(Ok(e)) => Err(e),
        other => panic!("unexpected: {other:?}"),
    }
}

#[test]
fn accepts_valid_zk_proof_and_burns_nullifier() {
    let c = setup();
    assert!(!c.client.is_used(&params::STARTUP_ID, &params::PERIOD));
    c.env.cost_estimate().budget().reset_default();
    call(
        &c,
        params::PERIOD,
        params::MIN_REVENUE,
        params::AMOUNT_DUE,
        &c.commitment,
        &proof(&c),
    )
    .unwrap();
    std::println!(
        "verify_repayment CPU instructions: {}",
        c.env.cost_estimate().budget().cpu_instruction_cost()
    );
    assert!(c.client.is_used(&params::STARTUP_ID, &params::PERIOD));
}

#[test]
fn rejects_replay_of_the_same_period() {
    let c = setup();
    call(
        &c,
        params::PERIOD,
        params::MIN_REVENUE,
        params::AMOUNT_DUE,
        &c.commitment,
        &proof(&c),
    )
    .unwrap();
    assert_eq!(
        call(
            &c,
            params::PERIOD,
            params::MIN_REVENUE,
            params::AMOUNT_DUE,
            &c.commitment,
            &proof(&c)
        ),
        Err(Error::AlreadyUsed)
    );
}

#[test]
fn rejects_a_forged_proof() {
    let c = setup();
    let mut bytes = std::vec::Vec::from(PROOF);
    let mid = bytes.len() / 2;
    bytes[mid] ^= 0x01;
    let forged = Bytes::from_slice(&c.env, &bytes);
    let r = call(
        &c,
        params::PERIOD,
        params::MIN_REVENUE,
        params::AMOUNT_DUE,
        &c.commitment,
        &forged,
    );
    assert!(
        matches!(r, Err(Error::InvalidProof) | Err(Error::MalformedProof)),
        "{r:?}"
    );
    // A failed verification must not burn the nullifier.
    assert!(!c.client.is_used(&params::STARTUP_ID, &params::PERIOD));
}

#[test]
fn rejects_truncated_proof() {
    let c = setup();
    let short = Bytes::from_slice(&c.env, &PROOF[..PROOF.len() - 32]);
    assert_eq!(
        call(
            &c,
            params::PERIOD,
            params::MIN_REVENUE,
            params::AMOUNT_DUE,
            &c.commitment,
            &short
        ),
        Err(Error::MalformedProof)
    );
}

#[test]
fn rejects_proof_bound_to_other_public_statement() {
    let c = setup();
    let p = proof(&c);
    // Overstated / understated amount, other period, other covenant, other rate commitment.
    let bad = |r: Result<(), Error>| assert_eq!(r, Err(Error::InvalidProof));
    bad(call(
        &c,
        params::PERIOD,
        params::MIN_REVENUE,
        params::AMOUNT_DUE - 1,
        &c.commitment,
        &p,
    ));
    bad(call(
        &c,
        params::PERIOD + 1,
        params::MIN_REVENUE,
        params::AMOUNT_DUE,
        &c.commitment,
        &p,
    ));
    bad(call(
        &c,
        params::PERIOD,
        params::MIN_REVENUE + 1,
        params::AMOUNT_DUE,
        &c.commitment,
        &p,
    ));
    let other = BytesN::from_array(&c.env, &[9u8; 32]);
    bad(call(
        &c,
        params::PERIOD,
        params::MIN_REVENUE,
        params::AMOUNT_DUE,
        &other,
        &p,
    ));
    // Other startup id.
    let r = c.client.try_verify_repayment(
        &2,
        &params::PERIOD,
        &c.commitment,
        &params::MIN_REVENUE,
        &params::AMOUNT_DUE,
        &p,
    );
    assert_eq!(r, Err(Ok(Error::InvalidProof)));
}

#[test]
fn facility_must_be_registered_once() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let id = env.register(
        RevenueVerifier,
        (
            admin,
            Bytes::from_slice(&env, VK),
            unhex(&env, params::ORACLE_KEY_HASH),
        ),
    );
    let client = RevenueVerifierClient::new(&env, &id);
    let c = unhex(&env, params::RATE_COMMITMENT);
    let p = Bytes::from_slice(&env, PROOF);
    assert_eq!(
        client.try_verify_repayment(&1, &1, &c, &1, &1, &p),
        Err(Ok(Error::FacilityNotSet))
    );
    client.set_facility(&Address::generate(&env));
    assert_eq!(
        client.try_set_facility(&Address::generate(&env)),
        Err(Ok(Error::FacilityAlreadySet))
    );
}

#[test]
#[should_panic]
fn constructor_rejects_malformed_vk() {
    let env = Env::default();
    let admin = Address::generate(&env);
    env.register(
        RevenueVerifier,
        (
            admin,
            Bytes::from_slice(&env, &VK[..100]),
            BytesN::from_array(&env, &[0u8; 32]),
        ),
    );
}
