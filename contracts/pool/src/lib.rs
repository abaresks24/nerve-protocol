//! Two-tranche lending pool with a sequential waterfall.
//!
//! Accounting model (all integer, floor rounding unless stated):
//! * Each tranche has a NAV (`nav`) and shares. Share price = nav / total_shares.
//! * Invariant: `nav[Senior] + nav[Junior] == cash + outstanding` where `outstanding`
//!   is the principal of active facilities at book value.
//! * A facility advance `A` is funded `senior_funding_bps` by Senior (floor) and the rest
//!   by Junior. Senior is owed `sr_funded + coupon` (coupon = floor(sr_funded * coupon_bps / 10000)),
//!   Junior the rest of the repayment cap.
//! * Each repayment fills Senior's remaining entitlement first, then Junior.
//!   Within a tranche, payments return principal first; the excess is income to NAV.
//! * On default, the unrecovered principal is a loss absorbed by Junior NAV first, then Senior.
#![no_std]

use flowline_interfaces::Tranche;
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
};

const BPS: i128 = 10_000;
/// Share-price scale (1.0000000).
pub const PRICE_SCALE: i128 = 10_000_000;

#[contracttype]
enum DataKey {
    Admin,
    Token,
    Facility,
    Config,
    Cash,
    Outstanding,
    Tranche(u32),
    Shares(u32, Address),
    Position(u32),
}

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub senior_funding_bps: u32,
    pub senior_coupon_bps: u32,
}

#[contracttype]
#[derive(Clone, Default)]
pub struct TrancheState {
    pub nav: i128,
    pub total_shares: i128,
}

/// Per-facility waterfall position.
#[contracttype]
#[derive(Clone)]
pub struct Position {
    pub advance: i128,
    pub cap: i128,
    /// Principal funded by each tranche and not yet returned.
    pub sr_out: i128,
    pub jr_out: i128,
    /// Senior's remaining entitlement (principal + coupon).
    pub sr_due_left: i128,
    /// Total remaining cap.
    pub total_due_left: i128,
    pub closed: bool,
}

#[contracterror]
#[repr(u32)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Error {
    AlreadyFacilitySet = 201,
    FacilityNotSet = 202,
    InvalidAmount = 203,
    InvalidConfig = 204,
    /// Tranche has shares outstanding but zero NAV (fully written off).
    TrancheWipedOut = 205,
    InsufficientShares = 206,
    InsufficientLiquidity = 207,
    InvalidTerms = 208,
    PositionExists = 209,
    UnknownPosition = 210,
    PositionClosed = 211,
    Overpayment = 212,
    MathOverflow = 213,
}

#[contractevent]
pub struct Deposited {
    #[topic]
    pub lender: Address,
    pub tranche: u32,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent]
pub struct Withdrawn {
    #[topic]
    pub lender: Address,
    pub tranche: u32,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent]
pub struct Funded {
    #[topic]
    pub facility_id: u32,
    pub advance: i128,
    pub senior_funded: i128,
    pub junior_funded: i128,
}

#[contractevent]
pub struct Waterfall {
    #[topic]
    pub facility_id: u32,
    pub paid: i128,
    pub to_senior: i128,
    pub to_junior: i128,
}

#[contractevent]
pub struct WrittenOff {
    #[topic]
    pub facility_id: u32,
    pub loss: i128,
    pub junior_loss: i128,
    pub senior_loss: i128,
}

#[contract]
pub struct Pool;

fn mul_div(a: i128, b: i128, d: i128) -> Result<i128, Error> {
    a.checked_mul(b)
        .ok_or(Error::MathOverflow)?
        .checked_div(d)
        .ok_or(Error::MathOverflow)
}

fn tranche_key(t: Tranche) -> DataKey {
    DataKey::Tranche(t as u32)
}

fn get_tranche(env: &Env, t: Tranche) -> TrancheState {
    env.storage()
        .persistent()
        .get(&tranche_key(t))
        .unwrap_or_default()
}

fn set_tranche(env: &Env, t: Tranche, s: &TrancheState) {
    env.storage().persistent().set(&tranche_key(t), s);
}

fn get_i128(env: &Env, k: &DataKey) -> i128 {
    env.storage().instance().get(k).unwrap_or(0)
}

fn token_client(env: &Env) -> token::Client<'_> {
    let t: Address = env
        .storage()
        .instance()
        .get(&DataKey::Token)
        .expect("token");
    token::Client::new(env, &t)
}

fn require_facility(env: &Env) -> Result<(), Error> {
    let f: Address = env
        .storage()
        .instance()
        .get(&DataKey::Facility)
        .ok_or(Error::FacilityNotSet)?;
    f.require_auth();
    Ok(())
}

fn load_position(env: &Env, id: u32) -> Result<Position, Error> {
    env.storage()
        .persistent()
        .get(&DataKey::Position(id))
        .ok_or(Error::UnknownPosition)
}

#[contractimpl]
impl Pool {
    pub fn __constructor(
        env: Env,
        admin: Address,
        token: Address,
        senior_funding_bps: u32,
        senior_coupon_bps: u32,
    ) -> Result<(), Error> {
        if senior_funding_bps > BPS as u32 || senior_coupon_bps > BPS as u32 {
            return Err(Error::InvalidConfig);
        }
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Token, &token);
        s.set(
            &DataKey::Config,
            &Config {
                senior_funding_bps,
                senior_coupon_bps,
            },
        );
        Ok(())
    }

    /// Register the facility contract allowed to move funds. One-shot, admin only.
    pub fn set_facility(env: Env, facility: Address) -> Result<(), Error> {
        let s = env.storage().instance();
        let admin: Address = s.get(&DataKey::Admin).ok_or(Error::FacilityNotSet)?;
        admin.require_auth();
        if s.has(&DataKey::Facility) {
            return Err(Error::AlreadyFacilitySet);
        }
        s.set(&DataKey::Facility, &facility);
        Ok(())
    }

    // ---------------------------------------------------------------- lenders

    /// Deposit `amount` into a tranche; returns the shares minted (floor).
    pub fn deposit(
        env: Env,
        lender: Address,
        tranche: Tranche,
        amount: i128,
    ) -> Result<i128, Error> {
        lender.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let mut t = get_tranche(&env, tranche);
        let shares = if t.total_shares == 0 {
            amount
        } else if t.nav == 0 {
            return Err(Error::TrancheWipedOut);
        } else {
            mul_div(amount, t.total_shares, t.nav)?
        };
        if shares <= 0 {
            return Err(Error::InvalidAmount);
        }
        token_client(&env).transfer(&lender, env.current_contract_address(), &amount);
        t.nav = t.nav.checked_add(amount).ok_or(Error::MathOverflow)?;
        t.total_shares = t
            .total_shares
            .checked_add(shares)
            .ok_or(Error::MathOverflow)?;
        set_tranche(&env, tranche, &t);
        let key = DataKey::Shares(tranche as u32, lender.clone());
        let held: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        env.storage().persistent().set(&key, &(held + shares));
        let cash = get_i128(&env, &DataKey::Cash);
        env.storage()
            .instance()
            .set(&DataKey::Cash, &(cash + amount));
        Deposited {
            lender,
            tranche: tranche as u32,
            amount,
            shares,
        }
        .publish(&env);
        Ok(shares)
    }

    /// Redeem `shares` for `floor(shares * nav / total_shares)`, limited by pool cash.
    pub fn withdraw(
        env: Env,
        lender: Address,
        tranche: Tranche,
        shares: i128,
    ) -> Result<i128, Error> {
        lender.require_auth();
        if shares <= 0 {
            return Err(Error::InvalidAmount);
        }
        let key = DataKey::Shares(tranche as u32, lender.clone());
        let held: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        if held < shares {
            return Err(Error::InsufficientShares);
        }
        let mut t = get_tranche(&env, tranche);
        let amount = mul_div(shares, t.nav, t.total_shares)?;
        let cash = get_i128(&env, &DataKey::Cash);
        if amount > cash {
            return Err(Error::InsufficientLiquidity);
        }
        t.nav -= amount;
        t.total_shares -= shares;
        set_tranche(&env, tranche, &t);
        env.storage().persistent().set(&key, &(held - shares));
        env.storage()
            .instance()
            .set(&DataKey::Cash, &(cash - amount));
        if amount > 0 {
            token_client(&env).transfer(&env.current_contract_address(), &lender, &amount);
        }
        Withdrawn {
            lender,
            tranche: tranche as u32,
            amount,
            shares,
        }
        .publish(&env);
        Ok(amount)
    }

    // --------------------------------------------------------- facility-driven

    pub fn fund(
        env: Env,
        facility_id: u32,
        to: Address,
        advance: i128,
        cap: i128,
    ) -> Result<(), Error> {
        require_facility(&env)?;
        if advance <= 0 {
            return Err(Error::InvalidAmount);
        }
        if env
            .storage()
            .persistent()
            .has(&DataKey::Position(facility_id))
        {
            return Err(Error::PositionExists);
        }
        let cfg: Config = env
            .storage()
            .instance()
            .get(&DataKey::Config)
            .ok_or(Error::InvalidConfig)?;
        let sr_funded = mul_div(advance, cfg.senior_funding_bps as i128, BPS)?;
        let jr_funded = advance - sr_funded;
        let coupon = mul_div(sr_funded, cfg.senior_coupon_bps as i128, BPS)?;
        let sr_due = sr_funded + coupon;
        // The cap must at least return every tranche's principal plus Senior's coupon.
        if cap < advance + coupon {
            return Err(Error::InvalidTerms);
        }
        let cash = get_i128(&env, &DataKey::Cash);
        if advance > cash {
            return Err(Error::InsufficientLiquidity);
        }
        let outstanding = get_i128(&env, &DataKey::Outstanding);
        env.storage()
            .instance()
            .set(&DataKey::Cash, &(cash - advance));
        env.storage()
            .instance()
            .set(&DataKey::Outstanding, &(outstanding + advance));
        env.storage().persistent().set(
            &DataKey::Position(facility_id),
            &Position {
                advance,
                cap,
                sr_out: sr_funded,
                jr_out: jr_funded,
                sr_due_left: sr_due,
                total_due_left: cap,
                closed: false,
            },
        );
        token_client(&env).transfer(&env.current_contract_address(), &to, &advance);
        Funded {
            facility_id,
            advance,
            senior_funded: sr_funded,
            junior_funded: jr_funded,
        }
        .publish(&env);
        Ok(())
    }

    pub fn repay(
        env: Env,
        facility_id: u32,
        from: Address,
        amount: i128,
    ) -> Result<(i128, i128), Error> {
        require_facility(&env)?;
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let mut p = load_position(&env, facility_id)?;
        if p.closed {
            return Err(Error::PositionClosed);
        }
        if amount > p.total_due_left {
            return Err(Error::Overpayment);
        }
        token_client(&env).transfer(&from, env.current_contract_address(), &amount);

        let to_senior = amount.min(p.sr_due_left);
        let to_junior = amount - to_senior;

        // Senior: principal first, then coupon (income).
        let sr_ret = to_senior.min(p.sr_out);
        let sr_income = to_senior - sr_ret;
        // Junior: principal first, then residual profit (income).
        let jr_ret = to_junior.min(p.jr_out);
        let jr_income = to_junior - jr_ret;

        p.sr_out -= sr_ret;
        p.jr_out -= jr_ret;
        p.sr_due_left -= to_senior;
        p.total_due_left -= amount;
        if p.total_due_left == 0 {
            p.closed = true;
        }
        env.storage()
            .persistent()
            .set(&DataKey::Position(facility_id), &p);

        if sr_income > 0 {
            let mut t = get_tranche(&env, Tranche::Senior);
            t.nav += sr_income;
            set_tranche(&env, Tranche::Senior, &t);
        }
        if jr_income > 0 {
            let mut t = get_tranche(&env, Tranche::Junior);
            t.nav += jr_income;
            set_tranche(&env, Tranche::Junior, &t);
        }
        let cash = get_i128(&env, &DataKey::Cash);
        let outstanding = get_i128(&env, &DataKey::Outstanding);
        env.storage()
            .instance()
            .set(&DataKey::Cash, &(cash + amount));
        env.storage()
            .instance()
            .set(&DataKey::Outstanding, &(outstanding - sr_ret - jr_ret));
        Waterfall {
            facility_id,
            paid: amount,
            to_senior,
            to_junior,
        }
        .publish(&env);
        Ok((to_senior, to_junior))
    }

    pub fn write_off(env: Env, facility_id: u32) -> Result<(i128, i128), Error> {
        require_facility(&env)?;
        let mut p = load_position(&env, facility_id)?;
        if p.closed {
            return Err(Error::PositionClosed);
        }
        let loss = p.sr_out + p.jr_out;
        let mut jr = get_tranche(&env, Tranche::Junior);
        let mut sr = get_tranche(&env, Tranche::Senior);
        let junior_loss = loss.min(jr.nav);
        let senior_loss = loss - junior_loss;
        // Guaranteed by the invariant nav_sr + nav_jr = cash + outstanding >= loss.
        if senior_loss > sr.nav {
            return Err(Error::MathOverflow);
        }
        jr.nav -= junior_loss;
        sr.nav -= senior_loss;
        set_tranche(&env, Tranche::Junior, &jr);
        set_tranche(&env, Tranche::Senior, &sr);
        let outstanding = get_i128(&env, &DataKey::Outstanding);
        env.storage()
            .instance()
            .set(&DataKey::Outstanding, &(outstanding - loss));
        p.sr_out = 0;
        p.jr_out = 0;
        p.sr_due_left = 0;
        p.total_due_left = 0;
        p.closed = true;
        env.storage()
            .persistent()
            .set(&DataKey::Position(facility_id), &p);
        WrittenOff {
            facility_id,
            loss,
            junior_loss,
            senior_loss,
        }
        .publish(&env);
        Ok((junior_loss, senior_loss))
    }

    // ------------------------------------------------------------------ views

    pub fn tranche(env: Env, tranche: Tranche) -> TrancheState {
        get_tranche(&env, tranche)
    }

    pub fn shares_of(env: Env, tranche: Tranche, lender: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Shares(tranche as u32, lender))
            .unwrap_or(0)
    }

    /// Value of one share, scaled by `PRICE_SCALE`. 1.0 when the tranche is empty.
    pub fn share_price(env: Env, tranche: Tranche) -> i128 {
        let t = get_tranche(&env, tranche);
        if t.total_shares == 0 {
            PRICE_SCALE
        } else {
            t.nav.saturating_mul(PRICE_SCALE) / t.total_shares
        }
    }

    pub fn cash(env: Env) -> i128 {
        get_i128(&env, &DataKey::Cash)
    }

    pub fn outstanding(env: Env) -> i128 {
        get_i128(&env, &DataKey::Outstanding)
    }

    pub fn position(env: Env, facility_id: u32) -> Option<Position> {
        env.storage()
            .persistent()
            .get(&DataKey::Position(facility_id))
    }

    pub fn config(env: Env) -> Config {
        env.storage()
            .instance()
            .get(&DataKey::Config)
            .expect("config")
    }
}

#[cfg(test)]
mod test;
