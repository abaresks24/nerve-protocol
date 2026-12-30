//! Revenue mailbox: the borrower's receiving address. Repays the pool first, then pays the rest out.
//!
//! The mailbox is the `startup` of its facility. The advance lands here and is released to a payout
//! destination (a Stellar anchor deposit account that turns it into a USD bank transfer). Revenue
//! lands here too. `settle` repays the facility with a zero-knowledge proof, then sweeps what is left.
//! The borrower can never withdraw before the pool is paid for the period.
#![no_std]

use flowline_interfaces::FacilityClient;
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contracterror, contractevent, contractimpl, contracttype, token, vec, Address, Bytes,
    BytesN, Env, IntoVal, Symbol,
};

#[contracttype]
enum DataKey {
    Servicer,
    Borrower,
    Token,
    Pool,
    Anchor,
    PayoutRef,
    Facility,
    FacilityId,
    Released,
}

#[contracterror]
#[repr(u32)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Error {
    InvalidAmount = 401,
    AlreadyBound = 402,
    NotBound = 403,
    AlreadyReleased = 404,
}

#[contractevent]
pub struct Received {
    #[topic]
    pub from: Address,
    pub amount: i128,
}

/// A payout to the anchor. `payout_ref` is the hash of the off-chain bank destination.
#[contractevent]
pub struct PayoutRequested {
    pub amount: i128,
    pub payout_ref: BytesN<32>,
}

#[contract]
pub struct Mailbox;

fn get<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(env: &Env, k: DataKey) -> T {
    env.storage().instance().get(&k).expect("not initialized")
}

fn bound(env: &Env) -> Result<(Address, u32), Error> {
    let a: Option<Address> = env.storage().instance().get(&DataKey::Facility);
    let id: Option<u32> = env.storage().instance().get(&DataKey::FacilityId);
    match (a, id) {
        (Some(a), Some(id)) => Ok((a, id)),
        _ => Err(Error::NotBound),
    }
}

fn payout(env: &Env, amount: i128) {
    let token = token::Client::new(env, &get::<Address>(env, DataKey::Token));
    token.transfer(
        &env.current_contract_address(),
        get::<Address>(env, DataKey::Anchor),
        &amount,
    );
    PayoutRequested {
        amount,
        payout_ref: get(env, DataKey::PayoutRef),
    }
    .publish(env);
}

#[contractimpl]
impl Mailbox {
    pub fn __constructor(
        env: Env,
        servicer: Address,
        borrower: Address,
        token: Address,
        pool: Address,
        anchor: Address,
        payout_ref: BytesN<32>,
    ) {
        let s = env.storage().instance();
        s.set(&DataKey::Servicer, &servicer);
        s.set(&DataKey::Borrower, &borrower);
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::Pool, &pool);
        s.set(&DataKey::Anchor, &anchor);
        s.set(&DataKey::PayoutRef, &payout_ref);
    }

    /// Servicer links the mailbox to the facility opened with this contract as the borrower. Once.
    pub fn bind(env: Env, facility: Address, facility_id: u32) -> Result<(), Error> {
        get::<Address>(&env, DataKey::Servicer).require_auth();
        if bound(&env).is_ok() {
            return Err(Error::AlreadyBound);
        }
        let s = env.storage().instance();
        s.set(&DataKey::Facility, &facility);
        s.set(&DataKey::FacilityId, &facility_id);
        Ok(())
    }

    /// Revenue arrives: customers, a payment processor, or the borrower's own treasury.
    pub fn receive(env: Env, from: Address, amount: i128) -> Result<(), Error> {
        from.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        token::Client::new(&env, &get::<Address>(&env, DataKey::Token)).transfer(
            &from,
            env.current_contract_address(),
            &amount,
        );
        Received { from, amount }.publish(&env);
        Ok(())
    }

    /// Pays the advance out to the anchor. Exactly the facility's advance, once.
    pub fn release_advance(env: Env) -> Result<i128, Error> {
        get::<Address>(&env, DataKey::Servicer).require_auth();
        let (facility, id) = bound(&env)?;
        if env.storage().instance().has(&DataKey::Released) {
            return Err(Error::AlreadyReleased);
        }
        let amount = FacilityClient::new(&env, &facility).advance_of(&id);
        env.storage().instance().set(&DataKey::Released, &true);
        payout(&env, amount);
        Ok(amount)
    }

    /// Repay one period with its proof, then sweep whatever is left to the anchor.
    /// Returns (repaid, paid_out).
    pub fn settle(
        env: Env,
        period: u64,
        amount_due: u64,
        proof: Bytes,
    ) -> Result<(i128, i128), Error> {
        get::<Address>(&env, DataKey::Borrower).require_auth();
        let (facility, id) = bound(&env)?;
        let client = FacilityClient::new(&env, &facility);
        let pay = (amount_due as i128).min(client.remaining(&id));
        let token_addr: Address = get(&env, DataKey::Token);
        let me = env.current_contract_address();
        if pay > 0 {
            // The pool pulls the repayment from this contract. That call is two levels down,
            // so it has to be authorised here, for exactly this amount.
            env.authorize_as_current_contract(vec![
                &env,
                InvokerContractAuthEntry::Contract(SubContractInvocation {
                    context: ContractContext {
                        contract: token_addr.clone(),
                        fn_name: Symbol::new(&env, "transfer"),
                        args: (me.clone(), get::<Address>(&env, DataKey::Pool), pay).into_val(&env),
                    },
                    sub_invocations: vec![&env],
                }),
            ]);
        }
        let repaid = client.repay(&id, &period, &amount_due, &proof);
        let left = token::Client::new(&env, &token_addr).balance(&me);
        if left > 0 {
            payout(&env, left);
        }
        Ok((repaid, left))
    }

    pub fn facility(env: Env) -> Result<(Address, u32), Error> {
        bound(&env)
    }
}

#[cfg(test)]
mod test;
