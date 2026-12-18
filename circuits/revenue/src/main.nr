// Flowline revenue circuit.
//
// Proves, in zero knowledge, that a startup's monthly repayment is correct:
//   1. `revenue` was attested by the revenue oracle (ECDSA secp256k1 signature
//      over sha256(startup_id || period || revenue), all u64 big-endian);
//   2. amount_due == floor(revenue * rate_bps / 10000), where `rate_bps` is
//      PRIVATE and bound to the public `rate_commitment`;
//   3. covenant: revenue >= min_revenue.
//
// Public: startup_id, period, oracle_key_hash, rate_commitment, min_revenue, amount_due.
// Private: revenue, rate_bps, rate_salt, oracle public key (x, y), signature.

use std::ecdsa_secp256k1::verify_signature;
use poseidon::poseidon2::Poseidon2;

global MAX_REVENUE_BITS: u32 = 48;
global BPS_DENOM: u64 = 10000;

// Split a 32-byte big-endian value into two 128-bit field limbs.
fn limbs(b: [u8; 32]) -> [Field; 2] {
    let mut hi: Field = 0;
    let mut lo: Field = 0;
    for i in 0..16 {
        hi = hi * 256 + b[i] as Field;
        lo = lo * 256 + b[16 + i] as Field;
    }
    [hi, lo]
}

pub fn oracle_key_hash(x: [u8; 32], y: [u8; 32]) -> Field {
    let xl = limbs(x);
    let yl = limbs(y);
    Poseidon2::hash([xl[0], xl[1], yl[0], yl[1]], 4)
}

pub fn rate_commitment(rate_bps: u64, salt: Field) -> Field {
    Poseidon2::hash([rate_bps as Field, salt], 2)
}

fn message_bytes(startup_id: u64, period: u64, revenue: u64) -> [u8; 24] {
    let mut m = [0 as u8; 24];
    let a = (startup_id as Field).to_be_bytes::<8>();
    let b = (period as Field).to_be_bytes::<8>();
    let c = (revenue as Field).to_be_bytes::<8>();
    for i in 0..8 {
        m[i] = a[i];
        m[8 + i] = b[i];
        m[16 + i] = c[i];
    }
    m
}

fn main(
    startup_id: pub u64,
    period: pub u64,
    oracle_key_hash_pub: pub Field,
    rate_commitment_pub: pub Field,
    min_revenue: pub u64,
    amount_due: pub u64,
    revenue: u64,
    rate_bps: u64,
    rate_salt: Field,
    oracle_x: [u8; 32],
    oracle_y: [u8; 32],
    signature: [u8; 64],
) {
    // 1. oracle attestation
    assert(oracle_key_hash(oracle_x, oracle_y) == oracle_key_hash_pub);
    let digest = sha256::digest(message_bytes(startup_id, period, revenue));
    assert(verify_signature(oracle_x, oracle_y, signature, digest));

    // 2. private rate bound to public commitment; amount_due = floor(revenue * rate / 10000)
    assert(rate_commitment(rate_bps, rate_salt) == rate_commitment_pub);
    (revenue as Field).assert_max_bit_size::<MAX_REVENUE_BITS>();
    assert(rate_bps <= BPS_DENOM);
    let product = revenue * rate_bps; // < 2^48 * 2^14 = 2^62, no overflow
    let expected = product / BPS_DENOM;
    assert(amount_due == expected);

    // 3. covenant
    assert(revenue >= min_revenue);
}
