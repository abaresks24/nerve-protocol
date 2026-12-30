//! Cross-contract interfaces and shared types for Flowline.
#![no_std]

use soroban_sdk::{contractclient, contracttype, Address, Bytes, BytesN, Env};

/// Pool tranche. Junior absorbs losses first and earns the residual; Senior is
/// paid first (capital + fixed coupon) and is protected by the Junior.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Tranche {
    Senior = 0,
    Junior = 1,
}

/// The monthly revenue-proof verifier. Implemented by `revenue_verifier` (ZK) and
/// can be swapped for a signed-attestation fallback behind the same interface.
///
/// Public statement: the oracle attested a revenue for `(startup_id, period)`,
/// `amount_due == floor(revenue * rate / 10000)` for the private rate committed in
/// `rate_commitment`, and `revenue >= min_revenue`. Each `(startup_id, period)` can
/// be verified once (nullifier). Only the registered facility contract may call it.
#[contractclient(name = "RevenueVerifierClient")]
pub trait RevenueVerifier {
    fn verify_repayment(
        env: Env,
        startup_id: u64,
        period: u64,
        rate_commitment: BytesN<32>,
        min_revenue: u64,
        amount_due: u64,
        proof: Bytes,
    );
}

/// The subset of the pool the facility contract drives. Only the facility
/// contract registered in the pool may call these.
#[contractclient(name = "PoolClient")]
pub trait PoolInterface {
    /// Move `advance` out of pool cash to `to` and register the waterfall position.
    fn fund(env: Env, facility_id: u32, to: Address, advance: i128, cap: i128);
    /// Pull `amount` from `from`, run the waterfall; returns (to_senior, to_junior).
    fn repay(env: Env, facility_id: u32, from: Address, amount: i128) -> (i128, i128);
    /// Write off the unrecovered principal; returns (junior_loss, senior_loss).
    fn write_off(env: Env, facility_id: u32) -> (i128, i128);
}

/// The subset of the facility a borrower-side contract (the mailbox) drives.
#[contractclient(name = "FacilityClient")]
pub trait FacilityInterface {
    /// Repay one period with its proof; returns the amount collected (capped at what remains).
    fn repay(env: Env, facility_id: u32, period: u64, amount_due: u64, proof: Bytes) -> i128;
    /// What can still be collected before the cap is reached.
    fn remaining(env: Env, facility_id: u32) -> i128;
    /// The advance paid out when the facility was opened.
    fn advance_of(env: Env, facility_id: u32) -> i128;
}
