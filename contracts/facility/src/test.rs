extern crate std;

use super::*;
use flowline_interfaces::Tranche;
use pool::{Pool, PoolClient};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Bytes, BytesN, Env,
};

/// Test double for the ZK verifier: accepts any non-empty proof, rejects an empty one.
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

const PERIOD: u64 = 100;
const GRACE: u64 = 50;

struct Ctx<'a> {
    env: Env,
    pool: PoolClient<'a>,
    fac: FacilityContractClient<'a>,
    token: TokenClient<'a>,
    startup: Address,
    commitment: BytesN<32>,
}

fn setup<'a>(senior: i128, junior: i128) -> Ctx<'a> {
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
    let (s, j, startup) = (
        Address::generate(&env),
        Address::generate(&env),
        Address::generate(&env),
    );
    for a in [&s, &j, &startup] {
        mint.mint(a, &10_000_000);
    }
    pool.deposit(&s, &Tranche::Senior, &senior);
    pool.deposit(&j, &Tranche::Junior, &junior);
    let commitment = BytesN::from_array(&env, &[7u8; 32]);
    let fac = FacilityContractClient::new(&env, &fac_id);
    Ctx {
        env,
        pool,
        fac,
        token,
        startup,
        commitment,
    }
}

fn open(c: &Ctx) -> u32 {
    c.fac.open_facility(
        &c.startup,
        &1,
        &100_000,
        &11_500,
        &c.commitment,
        &50_000,
        &PERIOD,
        &GRACE,
    )
}

fn proof(c: &Ctx) -> Bytes {
    Bytes::from_array(&c.env, &[1u8; 4])
}

#[test]
fn open_funds_startup_and_registers_terms() {
    let c = setup(700_000, 300_000);
    let before = c.token.balance(&c.startup);
    let id = open(&c);
    assert_eq!(id, 1);
    assert_eq!(c.token.balance(&c.startup), before + 100_000);
    let f = c.fac.get_facility(&id);
    assert_eq!(
        (f.advance, f.cap, f.status),
        (100_000, 115_000, Status::Active)
    );
    assert_eq!(f.opened_at, 1_000);
    assert_eq!(c.pool.outstanding(), 100_000);
    // ids increment
    assert_eq!(open(&c), 2);
}

#[test]
fn rejects_invalid_terms() {
    let c = setup(700_000, 300_000);
    let t = |adv: i128, cap: u32, per: u64| {
        c.fac
            .try_open_facility(&c.startup, &1, &adv, &cap, &c.commitment, &1, &per, &GRACE)
    };
    assert_eq!(t(0, 11_500, PERIOD), Err(Ok(Error::InvalidTerms)));
    assert_eq!(t(1_000, 9_999, PERIOD), Err(Ok(Error::InvalidTerms)));
    assert_eq!(t(1_000, 20_001, PERIOD), Err(Ok(Error::InvalidTerms)));
    assert_eq!(t(1_000, 11_500, 0), Err(Ok(Error::InvalidTerms)));
}

#[test]
fn repays_over_three_periods_and_closes_at_cap() {
    let c = setup(700_000, 300_000);
    let id = open(&c);
    assert_eq!(c.fac.repay(&id, &202601, &40_000, &proof(&c)), 40_000);
    assert_eq!(c.fac.repay(&id, &202602, &40_000, &proof(&c)), 40_000);
    // The third payment is clamped to what remains of the cap (35_000, not 40_000).
    assert_eq!(c.fac.repay(&id, &202603, &40_000, &proof(&c)), 35_000);
    let f = c.fac.get_facility(&id);
    assert_eq!(
        (f.status, f.repaid, f.periods_paid),
        (Status::Repaid, 115_000, 3)
    );
    assert_eq!(c.pool.outstanding(), 0);
    assert_eq!(
        c.fac.try_repay(&id, &202604, &1, &proof(&c)),
        Err(Ok(Error::NotActive))
    );
    // Pool books: senior got 3_500 coupon, junior 11_500 profit.
    assert_eq!(c.pool.tranche(&Tranche::Senior).nav, 703_500);
    assert_eq!(c.pool.tranche(&Tranche::Junior).nav, 311_500);
}

#[test]
fn rejects_stale_or_repeated_period_and_bad_proof() {
    let c = setup(700_000, 300_000);
    let id = open(&c);
    c.fac.repay(&id, &202602, &10_000, &proof(&c));
    assert_eq!(
        c.fac.try_repay(&id, &202602, &10_000, &proof(&c)),
        Err(Ok(Error::StalePeriod))
    );
    assert_eq!(
        c.fac.try_repay(&id, &202601, &10_000, &proof(&c)),
        Err(Ok(Error::StalePeriod))
    );
    // A proof the verifier rejects aborts the whole call: no state change, no funds moved.
    let before = c.fac.get_facility(&id);
    let empty = Bytes::new(&c.env);
    assert!(c.fac.try_repay(&id, &202603, &10_000, &empty).is_err());
    let after = c.fac.get_facility(&id);
    assert_eq!(
        (before.repaid, before.periods_paid),
        (after.repaid, after.periods_paid)
    );
}

#[test]
fn unknown_facility() {
    let c = setup(700_000, 300_000);
    assert_eq!(
        c.fac.try_repay(&42, &1, &1, &proof(&c)),
        Err(Ok(Error::UnknownFacility))
    );
    assert_eq!(
        c.fac.try_declare_default(&42),
        Err(Ok(Error::UnknownFacility))
    );
}

#[test]
fn default_only_after_grace_and_loss_hits_junior_first() {
    let c = setup(700_000, 300_000);
    let id = open(&c);
    c.fac.repay(&id, &202601, &20_000, &proof(&c));
    // due at opened_at + 2 periods = 1_200, grace until 1_250.
    assert_eq!(c.fac.due_at(&id), 1_000 + 2 * PERIOD);
    c.env.ledger().set_timestamp(1_250);
    assert!(!c.fac.is_defaultable(&id));
    assert_eq!(c.fac.try_declare_default(&id), Err(Ok(Error::NotInDefault)));
    c.env.ledger().set_timestamp(1_251);
    assert!(c.fac.is_defaultable(&id));
    assert_eq!(c.fac.declare_default(&id), (80_000, 0));
    assert_eq!(c.fac.get_facility(&id).status, Status::Defaulted);
    assert_eq!(c.pool.tranche(&Tranche::Junior).nav, 220_000);
    assert_eq!(c.pool.tranche(&Tranche::Senior).nav, 700_000);
    // No further repayment or second declaration.
    assert_eq!(
        c.fac.try_repay(&id, &202602, &1, &proof(&c)),
        Err(Ok(Error::NotActive))
    );
    assert_eq!(c.fac.try_declare_default(&id), Err(Ok(Error::NotActive)));
}

#[test]
fn late_repayment_is_accepted_until_default_is_declared() {
    let c = setup(700_000, 300_000);
    let id = open(&c);
    c.env.ledger().set_timestamp(5_000); // way past due and grace, but nobody declared it
    assert!(c.fac.is_defaultable(&id));
    assert_eq!(c.fac.repay(&id, &202601, &10_000, &proof(&c)), 10_000);
}

#[test]
fn only_admin_may_open_or_default() {
    let env = Env::default(); // no mocked auths
    let admin = Address::generate(&env);
    let pool = Address::generate(&env);
    let verifier = Address::generate(&env);
    let fac_id = env.register(FacilityContract, (admin, pool, verifier));
    let fac = FacilityContractClient::new(&env, &fac_id);
    let startup = Address::generate(&env);
    let commitment = BytesN::from_array(&env, &[0u8; 32]);
    assert!(fac
        .try_open_facility(&startup, &1, &1_000, &11_500, &commitment, &1, &100, &10)
        .is_err());
    assert!(fac.try_declare_default(&1).is_err());
}
