extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, token::StellarAssetClient, token::TokenClient, Env};

struct Ctx<'a> {
    _env: Env,
    pool: PoolClient<'a>,
    token: TokenClient<'a>,
    facility: Address,
    startup: Address,
    senior: Address,
    junior: Address,
}

fn setup<'a>(senior_dep: i128, junior_dep: i128) -> Ctx<'a> {
    let env = Env::default();
    env.mock_all_auths_allowing_non_root_auth();
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let token = TokenClient::new(&env, &sac.address());
    let mint = StellarAssetClient::new(&env, &sac.address());
    // 70% of each advance funded by Senior; Senior coupon 5% of its funded part.
    let pool_id = env.register(Pool, (admin.clone(), sac.address(), 7_000u32, 500u32));
    let pool = PoolClient::new(&env, &pool_id);
    let facility = Address::generate(&env);
    pool.set_facility(&facility);
    let (startup, senior, junior) = (
        Address::generate(&env),
        Address::generate(&env),
        Address::generate(&env),
    );
    for a in [&startup, &senior, &junior] {
        mint.mint(a, &10_000_000);
    }
    if senior_dep > 0 {
        pool.deposit(&senior, &Tranche::Senior, &senior_dep);
    }
    if junior_dep > 0 {
        pool.deposit(&junior, &Tranche::Junior, &junior_dep);
    }
    Ctx {
        _env: env,
        pool,
        token,
        facility,
        startup,
        senior,
        junior,
    }
}

fn nav(c: &Ctx, t: Tranche) -> i128 {
    c.pool.tranche(&t).nav
}

/// nav_senior + nav_junior == cash + outstanding, and cash == token balance.
fn assert_invariant(c: &Ctx) {
    assert_eq!(
        nav(c, Tranche::Senior) + nav(c, Tranche::Junior),
        c.pool.cash() + c.pool.outstanding()
    );
    assert_eq!(c.token.balance(&c.pool.address), c.pool.cash());
}

#[test]
fn deposit_mints_one_to_one_then_proportional() {
    let c = setup(0, 0);
    assert_eq!(c.pool.deposit(&c.senior, &Tranche::Senior, &1_000), 1_000);
    assert_eq!(c.pool.share_price(&Tranche::Senior), PRICE_SCALE);
    // Facility income lifts the NAV: later depositors get fewer shares per unit.
    c.pool.deposit(&c.junior, &Tranche::Junior, &1_000);
    c.pool.fund(&1, &c.startup, &1_000, &1_150);
    c.pool.repay(&1, &c.startup, &1_150);
    let price = c.pool.share_price(&Tranche::Senior);
    assert!(price > PRICE_SCALE);
    let minted = c.pool.deposit(&c.senior, &Tranche::Senior, &1_000);
    assert!(minted < 1_000);
    assert_invariant(&c);
}

#[test]
fn withdraw_returns_nav_share_and_checks_limits() {
    let c = setup(1_000, 500);
    assert_eq!(c.pool.withdraw(&c.senior, &Tranche::Senior, &400), 400);
    assert_eq!(c.pool.shares_of(&Tranche::Senior, &c.senior), 600);
    assert_eq!(
        c.pool.try_withdraw(&c.senior, &Tranche::Senior, &601),
        Err(Ok(Error::InsufficientShares))
    );
    assert_eq!(
        c.pool.try_withdraw(&c.senior, &Tranche::Senior, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_invariant(&c);
}

#[test]
fn withdraw_blocked_when_cash_is_lent_out() {
    let c = setup(700_000, 300_000);
    c.pool.fund(&1, &c.startup, &1_000_000, &1_150_000);
    assert_eq!(c.pool.cash(), 0);
    assert_eq!(
        c.pool.try_withdraw(&c.senior, &Tranche::Senior, &1),
        Err(Ok(Error::InsufficientLiquidity))
    );
    assert_invariant(&c);
}

#[test]
fn funding_splits_70_30_and_sets_waterfall_position() {
    let c = setup(700_000, 300_000);
    c.pool.fund(&1, &c.startup, &100_000, &115_000);
    let p = c.pool.position(&1).unwrap();
    assert_eq!((p.sr_out, p.jr_out), (70_000, 30_000));
    assert_eq!(p.sr_due_left, 73_500); // 70_000 + 5% coupon
    assert_eq!(p.total_due_left, 115_000);
    assert_eq!(c.token.balance(&c.startup), 10_000_000 + 100_000);
    assert_invariant(&c);
}

#[test]
fn waterfall_pays_senior_first_then_junior() {
    let c = setup(700_000, 300_000);
    c.pool.fund(&1, &c.startup, &100_000, &115_000);

    // 1. Partial: below Senior's entitlement, everything goes to Senior as principal.
    assert_eq!(c.pool.repay(&1, &c.startup, &40_000), (40_000, 0));
    assert_eq!(nav(&c, Tranche::Senior), 700_000);
    assert_eq!(nav(&c, Tranche::Junior), 300_000);
    assert_invariant(&c);

    // 2. Completes Senior: 30_000 principal + 3_500 coupon income.
    assert_eq!(c.pool.repay(&1, &c.startup, &33_500), (33_500, 0));
    assert_eq!(nav(&c, Tranche::Senior), 703_500);
    assert_invariant(&c);

    // 3. Junior gets the rest: 30_000 principal + 11_500 profit.
    assert_eq!(c.pool.repay(&1, &c.startup, &41_500), (0, 41_500));
    assert_eq!(nav(&c, Tranche::Junior), 311_500);
    assert_eq!(c.pool.outstanding(), 0);
    assert_eq!(c.pool.cash(), 1_000_000 - 100_000 + 115_000);
    assert!(c.pool.position(&1).unwrap().closed);
    assert_invariant(&c);

    // Junior earns 3.8% on its 30_000 share vs Senior 5%: here Junior return = 11_500/30_000.
    assert!(c.pool.share_price(&Tranche::Junior) > c.pool.share_price(&Tranche::Senior));
}

#[test]
fn one_payment_can_span_both_tranches() {
    let c = setup(700_000, 300_000);
    c.pool.fund(&1, &c.startup, &100_000, &115_000);
    assert_eq!(c.pool.repay(&1, &c.startup, &80_000), (73_500, 6_500));
    assert_invariant(&c);
}

#[test]
fn default_is_absorbed_by_junior_first() {
    let c = setup(700_000, 300_000);
    c.pool.fund(&1, &c.startup, &100_000, &115_000);
    // 20_000 repaid (all Senior principal), then default: 80_000 unrecovered principal.
    c.pool.repay(&1, &c.startup, &20_000);
    assert_eq!(c.pool.write_off(&1), (80_000, 0));
    assert_eq!(nav(&c, Tranche::Junior), 220_000);
    assert_eq!(nav(&c, Tranche::Senior), 700_000);
    assert_eq!(c.pool.outstanding(), 0);
    assert_invariant(&c);
    // Closed positions cannot be touched again.
    assert_eq!(c.pool.try_write_off(&1), Err(Ok(Error::PositionClosed)));
    assert_eq!(
        c.pool.try_repay(&1, &c.startup, &1),
        Err(Ok(Error::PositionClosed))
    );
}

#[test]
fn default_exhausting_junior_then_hits_senior() {
    // Junior is thin: 50_000 against a 100_000 advance going fully bad.
    let c = setup(700_000, 50_000);
    c.pool.fund(&1, &c.startup, &100_000, &115_000);
    assert_eq!(c.pool.write_off(&1), (50_000, 50_000));
    assert_eq!(nav(&c, Tranche::Junior), 0);
    assert_eq!(nav(&c, Tranche::Senior), 650_000);
    assert_invariant(&c);
    // A wiped-out tranche with shares outstanding refuses new deposits (no free ride).
    assert_eq!(
        c.pool.try_deposit(&c.junior, &Tranche::Junior, &1_000),
        Err(Ok(Error::TrancheWipedOut))
    );
    // Its shares are now worth nothing.
    assert_eq!(c.pool.withdraw(&c.junior, &Tranche::Junior, &50_000), 0);
}

#[test]
fn two_facilities_one_defaults_other_repays() {
    let c = setup(700_000, 300_000);
    c.pool.fund(&1, &c.startup, &100_000, &115_000);
    c.pool.fund(&2, &c.startup, &100_000, &115_000);
    c.pool.repay(&1, &c.startup, &115_000);
    c.pool.write_off(&2);
    // Facility 1 pays Senior 3_500 coupon and Junior 11_500 profit; facility 2 costs Junior 100_000.
    assert_eq!(nav(&c, Tranche::Senior), 703_500);
    assert_eq!(nav(&c, Tranche::Junior), 300_000 + 11_500 - 100_000);
    assert_invariant(&c);
}

#[test]
fn rejects_bad_calls() {
    let c = setup(700_000, 300_000);
    // Cap below advance + senior coupon is not a valid facility.
    assert_eq!(
        c.pool.try_fund(&1, &c.startup, &100_000, &103_000),
        Err(Ok(Error::InvalidTerms))
    );
    assert_eq!(
        c.pool.try_fund(&1, &c.startup, &0, &1),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        c.pool.try_fund(&1, &c.startup, &2_000_000, &2_300_000),
        Err(Ok(Error::InsufficientLiquidity))
    );
    c.pool.fund(&1, &c.startup, &100_000, &115_000);
    assert_eq!(
        c.pool.try_fund(&1, &c.startup, &1_000, &1_200),
        Err(Ok(Error::PositionExists))
    );
    assert_eq!(
        c.pool.try_repay(&1, &c.startup, &115_001),
        Err(Ok(Error::Overpayment))
    );
    assert_eq!(
        c.pool.try_repay(&9, &c.startup, &1),
        Err(Ok(Error::UnknownPosition))
    );
    assert_eq!(c.pool.try_write_off(&9), Err(Ok(Error::UnknownPosition)));
    assert_eq!(
        c.pool.try_deposit(&c.senior, &Tranche::Senior, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        c.pool.try_set_facility(&c.facility),
        Err(Ok(Error::AlreadyFacilitySet))
    );
}

#[test]
fn rounding_never_creates_value() {
    // Odd amounts: floors are documented; the invariant must hold exactly regardless.
    let c = setup(333_333, 111_111);
    c.pool.fund(&1, &c.startup, &99_999, &114_999);
    c.pool.repay(&1, &c.startup, &12_345);
    c.pool.repay(&1, &c.startup, &61_111);
    c.pool.write_off(&1);
    assert_invariant(&c);
    let total_nav = nav(&c, Tranche::Senior) + nav(&c, Tranche::Junior);
    assert_eq!(total_nav, c.pool.cash());
}
