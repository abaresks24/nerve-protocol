//! Revenue-based financing facility lifecycle: open -> active -> repaid | defaulted.
#![no_std]

use flowline_interfaces::{PoolClient, RevenueVerifierClient};
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Bytes, BytesN, Env,
};

const BPS: i128 = 10_000;
/// Repayment cap bounds, in bps of the advance (1.00x to 2.00x).
const MIN_CAP_BPS: u32 = 10_000;
const MAX_CAP_BPS: u32 = 20_000;

#[contracttype]
enum DataKey {
    Admin,
    Pool,
    Verifier,
    NextId,
    Facility(u32),
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    Active = 0,
    Repaid = 1,
    Defaulted = 2,
}

#[contracttype]
#[derive(Clone)]
pub struct Facility {
    pub startup: Address,
    pub startup_id: u64,
    pub advance: i128,
    pub cap: i128,
    /// Poseidon2(rate_bps, salt): the revenue-share rate is private, only this hash is public.
    pub rate_commitment: BytesN<32>,
    /// Covenant: monthly revenue must be at least this (public, proven in ZK).
    pub min_revenue: u64,
    pub period_secs: u64,
    pub grace_secs: u64,
    pub opened_at: u64,
    pub periods_paid: u32,
    pub last_period: u64,
    pub repaid: i128,
    pub status: Status,
}

#[contracterror]
#[repr(u32)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Error {
    InvalidTerms = 1,
    UnknownFacility = 2,
    NotActive = 3,
    /// `period` must be strictly greater than the last repaid period.
    StalePeriod = 4,
    NothingToPay = 5,
    NotInDefault = 6,
}

#[contractevent]
pub struct FacilityOpened {
    #[topic]
    pub facility_id: u32,
    pub startup_id: u64,
    pub advance: i128,
    pub cap: i128,
}

#[contractevent]
pub struct Repaid {
    #[topic]
    pub facility_id: u32,
    pub period: u64,
    pub amount: i128,
    pub total_repaid: i128,
}

#[contractevent]
pub struct FacilityClosed {
    #[topic]
    pub facility_id: u32,
}

#[contractevent]
pub struct Defaulted {
    #[topic]
    pub facility_id: u32,
    pub junior_loss: i128,
    pub senior_loss: i128,
}

#[contract]
pub struct FacilityContract;

fn load(env: &Env, id: u32) -> Result<Facility, Error> {
    env.storage()
        .persistent()
        .get(&DataKey::Facility(id))
        .ok_or(Error::UnknownFacility)
}

fn addr(env: &Env, k: DataKey) -> Address {
    env.storage().instance().get(&k).expect("not initialized")
}

#[contractimpl]
impl FacilityContract {
    pub fn __constructor(env: Env, admin: Address, pool: Address, verifier: Address) {
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Pool, &pool);
        s.set(&DataKey::Verifier, &verifier);
        s.set(&DataKey::NextId, &1u32);
    }

    /// Underwriter opens and funds a facility. Returns its id.
    #[allow(clippy::too_many_arguments)]
    pub fn open_facility(
        env: Env,
        startup: Address,
        startup_id: u64,
        advance: i128,
        cap_bps: u32,
        rate_commitment: BytesN<32>,
        min_revenue: u64,
        period_secs: u64,
        grace_secs: u64,
    ) -> Result<u32, Error> {
        addr(&env, DataKey::Admin).require_auth();
        if advance <= 0 || !(MIN_CAP_BPS..=MAX_CAP_BPS).contains(&cap_bps) || period_secs == 0 {
            return Err(Error::InvalidTerms);
        }
        let cap = advance
            .checked_mul(cap_bps as i128)
            .ok_or(Error::InvalidTerms)?
            / BPS;
        let id: u32 = env.storage().instance().get(&DataKey::NextId).unwrap_or(1);
        env.storage().instance().set(&DataKey::NextId, &(id + 1));
        let f = Facility {
            startup: startup.clone(),
            startup_id,
            advance,
            cap,
            rate_commitment,
            min_revenue,
            period_secs,
            grace_secs,
            opened_at: env.ledger().timestamp(),
            periods_paid: 0,
            last_period: 0,
            repaid: 0,
            status: Status::Active,
        };
        env.storage().persistent().set(&DataKey::Facility(id), &f);
        PoolClient::new(&env, &addr(&env, DataKey::Pool)).fund(&id, &startup, &advance, &cap);
        FacilityOpened {
            facility_id: id,
            startup_id,
            advance,
            cap,
        }
        .publish(&env);
        Ok(id)
    }

    /// Startup repays one period. The proof shows `amount_due` is the agreed share of an
    /// oracle-attested revenue that meets the covenant, without revealing revenue or rate.
    pub fn repay(
        env: Env,
        facility_id: u32,
        period: u64,
        amount_due: u64,
        proof: Bytes,
    ) -> Result<i128, Error> {
        let mut f = load(&env, facility_id)?;
        f.startup.require_auth();
        if f.status != Status::Active {
            return Err(Error::NotActive);
        }
        if period <= f.last_period {
            return Err(Error::StalePeriod);
        }
        RevenueVerifierClient::new(&env, &addr(&env, DataKey::Verifier)).verify_repayment(
            &f.startup_id,
            &period,
            &f.rate_commitment,
            &f.min_revenue,
            &(amount_due),
            &proof,
        );
        // Never collect more than what remains of the cap.
        let pay = (amount_due as i128).min(f.cap - f.repaid);
        if pay <= 0 {
            return Err(Error::NothingToPay);
        }
        PoolClient::new(&env, &addr(&env, DataKey::Pool)).repay(&facility_id, &f.startup, &pay);
        f.repaid += pay;
        f.periods_paid += 1;
        f.last_period = period;
        let done = f.repaid == f.cap;
        if done {
            f.status = Status::Repaid;
        }
        env.storage()
            .persistent()
            .set(&DataKey::Facility(facility_id), &f);
        Repaid {
            facility_id,
            period,
            amount: pay,
            total_repaid: f.repaid,
        }
        .publish(&env);
        if done {
            FacilityClosed { facility_id }.publish(&env);
        }
        Ok(pay)
    }

    /// Timestamp after which the next repayment is late.
    pub fn due_at(env: Env, facility_id: u32) -> Result<u64, Error> {
        let f = load(&env, facility_id)?;
        Ok(f.opened_at + f.period_secs * (f.periods_paid as u64 + 1))
    }

    pub fn is_defaultable(env: Env, facility_id: u32) -> Result<bool, Error> {
        let f = load(&env, facility_id)?;
        let limit = f.opened_at + f.period_secs * (f.periods_paid as u64 + 1) + f.grace_secs;
        Ok(f.status == Status::Active && env.ledger().timestamp() > limit)
    }

    /// Underwriter declares the loss once the grace period has elapsed.
    pub fn declare_default(env: Env, facility_id: u32) -> Result<(i128, i128), Error> {
        addr(&env, DataKey::Admin).require_auth();
        let mut f = load(&env, facility_id)?;
        if f.status != Status::Active {
            return Err(Error::NotActive);
        }
        if !Self::is_defaultable(env.clone(), facility_id)? {
            return Err(Error::NotInDefault);
        }
        let (junior_loss, senior_loss) =
            PoolClient::new(&env, &addr(&env, DataKey::Pool)).write_off(&facility_id);
        f.status = Status::Defaulted;
        env.storage()
            .persistent()
            .set(&DataKey::Facility(facility_id), &f);
        Defaulted {
            facility_id,
            junior_loss,
            senior_loss,
        }
        .publish(&env);
        Ok((junior_loss, senior_loss))
    }

    /// What can still be collected before the repayment cap is reached.
    pub fn remaining(env: Env, facility_id: u32) -> Result<i128, Error> {
        let f = load(&env, facility_id)?;
        Ok(if f.status == Status::Active {
            f.cap - f.repaid
        } else {
            0
        })
    }

    pub fn advance_of(env: Env, facility_id: u32) -> Result<i128, Error> {
        Ok(load(&env, facility_id)?.advance)
    }

    pub fn get_facility(env: Env, facility_id: u32) -> Result<Facility, Error> {
        load(&env, facility_id)
    }
}

#[cfg(test)]
mod test;
