//! On-chain verifier of Flowline's monthly revenue proof (Noir / UltraHonk ZK).
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Bytes, BytesN, Env,
};
use ultrahonk_soroban_verifier::{Flavour, UltraHonkVerifier, VerifyError, VkLoadError};

#[contracttype]
enum DataKey {
    Admin,
    Facility,
    Vk,
    OracleKeyHash,
    /// Replay guard: one verified proof per (startup_id, period).
    Nullifier(u64, u64),
}

#[contracterror]
#[repr(u32)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Error {
    InvalidVk = 101,
    FacilityAlreadySet = 102,
    FacilityNotSet = 103,
    /// This (startup_id, period) already has a verified proof.
    AlreadyUsed = 104,
    /// Proof has the wrong length / encoding.
    MalformedProof = 105,
    /// The proof does not verify against the public statement.
    InvalidProof = 106,
}

impl From<VkLoadError> for Error {
    fn from(_: VkLoadError) -> Self {
        Error::InvalidVk
    }
}

impl From<VerifyError> for Error {
    fn from(e: VerifyError) -> Self {
        match e {
            VerifyError::ProofLength => Error::MalformedProof,
            _ => Error::InvalidProof,
        }
    }
}

#[contractevent]
pub struct RepaymentVerified {
    #[topic]
    pub startup_id: u64,
    pub period: u64,
    pub amount_due: u64,
}

#[contract]
pub struct RevenueVerifier;

fn u64_word(out: &mut Bytes, v: u64) {
    out.extend_from_array(&[0u8; 24]);
    out.extend_from_array(&v.to_be_bytes());
}

#[contractimpl]
impl RevenueVerifier {
    /// `vk` and `oracle_key_hash` are immutable. `oracle_key_hash` is the Poseidon2
    /// commitment to the oracle's secp256k1 public key (see circuits/revenue).
    pub fn __constructor(
        env: Env,
        admin: Address,
        vk: Bytes,
        oracle_key_hash: BytesN<32>,
    ) -> Result<(), Error> {
        // Reject a malformed VK at deployment time.
        UltraHonkVerifier::new(&env, Flavour::Zk, &vk)?;
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Vk, &vk);
        s.set(&DataKey::OracleKeyHash, &oracle_key_hash);
        Ok(())
    }

    /// Register the facility contract allowed to submit proofs. One-shot, admin only.
    pub fn set_facility(env: Env, facility: Address) -> Result<(), Error> {
        let s = env.storage().instance();
        let admin: Address = s.get(&DataKey::Admin).ok_or(Error::FacilityNotSet)?;
        admin.require_auth();
        if s.has(&DataKey::Facility) {
            return Err(Error::FacilityAlreadySet);
        }
        s.set(&DataKey::Facility, &facility);
        Ok(())
    }

    /// Verify a monthly revenue proof and burn its nullifier.
    ///
    /// Public inputs, in circuit order, each a 32-byte big-endian field element:
    /// startup_id, period, oracle_key_hash, rate_commitment, min_revenue, amount_due.
    /// The oracle key hash is NOT caller-supplied; it is the one fixed at deployment.
    pub fn verify_repayment(
        env: Env,
        startup_id: u64,
        period: u64,
        rate_commitment: BytesN<32>,
        min_revenue: u64,
        amount_due: u64,
        proof: Bytes,
    ) -> Result<(), Error> {
        let s = env.storage().instance();
        let facility: Address = s.get(&DataKey::Facility).ok_or(Error::FacilityNotSet)?;
        facility.require_auth();

        let nullifier = DataKey::Nullifier(startup_id, period);
        if env.storage().persistent().has(&nullifier) {
            return Err(Error::AlreadyUsed);
        }

        let vk: Bytes = s.get(&DataKey::Vk).ok_or(Error::InvalidVk)?;
        let oracle_key_hash: BytesN<32> = s.get(&DataKey::OracleKeyHash).ok_or(Error::InvalidVk)?;

        let mut public_inputs = Bytes::new(&env);
        u64_word(&mut public_inputs, startup_id);
        u64_word(&mut public_inputs, period);
        public_inputs.extend_from_array(&oracle_key_hash.to_array());
        public_inputs.extend_from_array(&rate_commitment.to_array());
        u64_word(&mut public_inputs, min_revenue);
        u64_word(&mut public_inputs, amount_due);

        UltraHonkVerifier::new(&env, Flavour::Zk, &vk)?.verify(&proof, &public_inputs)?;

        env.storage().persistent().set(&nullifier, &true);
        RepaymentVerified {
            startup_id,
            period,
            amount_due,
        }
        .publish(&env);
        Ok(())
    }

    pub fn is_used(env: Env, startup_id: u64, period: u64) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::Nullifier(startup_id, period))
    }

    pub fn oracle_key_hash(env: Env) -> Option<BytesN<32>> {
        env.storage().instance().get(&DataKey::OracleKeyHash)
    }

    pub fn vk_bytes(env: Env) -> Option<Bytes> {
        env.storage().instance().get(&DataKey::Vk)
    }
}

#[cfg(test)]
mod test;
