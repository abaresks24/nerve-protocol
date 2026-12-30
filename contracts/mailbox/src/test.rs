extern crate std;

use super::*;
use facility::{FacilityContract, FacilityContractClient};
use flowline_interfaces::Tranche;
use pool::{Pool, PoolClient};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Bytes, BytesN, Env,
};

mod mock_verifier {
    use soroban_sdk::{contract, contractimpl, Bytes, BytesN, Env};
    #[contract]
    pub struct MockVerifier;
    #[contractimpl]
    impl MockVerifier {
        pub fn verify_repayment(
            _env: Env,
            _startup_id: u64,
            _period: u64,
            _rate_commitment: BytesN<32>,
            _min_revenue: u64,
            _amount_due: u64,
            proof: Bytes,
        ) {
            assert!(!proof.is_empty(), "invalid proof");
        }
    }
}

struct Ctx<'a> {
    env: Env,
    mailbox: MailboxClient<'a>,
    mailbox_id: Address,
    fac: FacilityContractClient<'a>,
    pool: PoolClient<'a>,
    token: TokenClient<'a>,
    mint: StellarAssetClient<'a>,
    anchor: Address,
    fid: u32,
}

fn setup<'a>() -> Ctx<'a> {
    let env = Env::default();
    env.mock_all_auths_allowing_non_root_auth();
    env.ledger().set_timestamp(1_000);
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let token = TokenClient::new(&env, &sac.address());
    let mint = StellarAssetClient::new(&env, &sac.address());
    let pool_id = env.register(Pool, (admin.clone(), sac.address(), 7_000u32, 500u32));
    let pool = PoolClient::new(&env, &pool_id);
    let verifier = env.register(mock_verifier::MockVerifier, ());
    let fac_id = env.register(FacilityContract, (admin.clone(), pool_id.clone(), verifier));
    pool.set_facility(&fac_id);
    let (s, j, borrower, anchor) = (
        Address::generate(&env),
        Address::generate(&env),
        Address::generate(&env),
        Address::generate(&env),
    );
    for a in [&s, &j] {
        mint.mint(a, &1_000_000);
    }
    pool.deposit(&s, &Tranche::Senior, &700_000);
    pool.deposit(&j, &Tranche::Junior, &300_000);
    let mailbox_id = env.register(
        Mailbox,
        (
            admin.clone(),
            borrower,
            sac.address(),
            pool_id,
            anchor.clone(),
            BytesN::from_array(&env, &[9u8; 32]),
        ),
    );
    let fac = FacilityContractClient::new(&env, &fac_id);
    let fid = fac.open_facility(
        &mailbox_id,
        &1,
        &100_000,
        &11_500,
        &BytesN::from_array(&env, &[7u8; 32]),
        &50_000,
        &100,
        &50,
    );
    let mailbox = MailboxClient::new(&env, &mailbox_id);
    mailbox.bind(&fac_id, &fid);
    Ctx {
        env,
        mailbox,
        mailbox_id,
        fac,
        pool,
        token,
        mint,
        anchor,
        fid,
    }
}

fn proof(c: &Ctx) -> Bytes {
    Bytes::from_array(&c.env, &[1u8; 4])
}

#[test]
fn advance_lands_in_the_mailbox_and_is_released_once() {
    let c = setup();
    assert_eq!(c.token.balance(&c.mailbox_id), 100_000);
    assert_eq!(c.mailbox.release_advance(), 100_000);
    assert_eq!(c.token.balance(&c.anchor), 100_000);
    assert_eq!(c.token.balance(&c.mailbox_id), 0);
    assert_eq!(
        c.mailbox.try_release_advance(),
        Err(Ok(Error::AlreadyReleased))
    );
}

#[test]
fn settle_repays_the_pool_first_then_pays_out_the_rest() {
    let c = setup();
    c.mailbox.release_advance();
    let customer = Address::generate(&c.env);
    c.mint.mint(&customer, &50_000);
    c.mailbox.receive(&customer, &50_000);
    let (repaid, out) = c.mailbox.settle(&202601, &8_000, &proof(&c));
    assert_eq!(repaid, 8_000);
    assert_eq!(out, 42_000);
    assert_eq!(c.token.balance(&c.anchor), 100_000 + 42_000);
    assert_eq!(c.token.balance(&c.mailbox_id), 0);
    assert_eq!(c.fac.get_facility(&c.fid).repaid, 8_000);
    assert_eq!(c.pool.outstanding(), 92_000);
}

#[test]
fn final_period_is_capped_at_what_remains() {
    let c = setup();
    c.mailbox.release_advance();
    let customer = Address::generate(&c.env);
    c.mint.mint(&customer, &200_000);
    for (p, due) in [(1u64, 50_000u64), (2, 50_000), (3, 50_000)] {
        c.mailbox.receive(&customer, &60_000);
        c.mailbox.settle(&p, &due, &proof(&c));
    }
    // cap is 115,000: 50,000 + 50,000 + 15,000
    assert_eq!(c.fac.get_facility(&c.fid).repaid, 115_000);
    assert_eq!(c.fac.remaining(&c.fid), 0);
}

#[test]
fn settle_with_an_invalid_proof_changes_nothing() {
    let c = setup();
    let customer = Address::generate(&c.env);
    c.mint.mint(&customer, &50_000);
    c.mailbox.receive(&customer, &50_000);
    let empty = Bytes::new(&c.env);
    assert!(c.mailbox.try_settle(&202601, &8_000, &empty).is_err());
    assert_eq!(c.token.balance(&c.mailbox_id), 100_000 + 50_000);
    assert_eq!(c.token.balance(&c.anchor), 0);
}

#[test]
fn bind_works_once_and_receive_rejects_zero() {
    let c = setup();
    assert_eq!(
        c.mailbox.try_bind(&c.fac.address, &c.fid),
        Err(Ok(Error::AlreadyBound))
    );
    assert_eq!(
        c.mailbox.try_receive(&c.anchor, &0),
        Err(Ok(Error::InvalidAmount))
    );
}
