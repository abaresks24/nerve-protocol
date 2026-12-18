// Helper used by scripts to compute the two commitments with exactly the same
// Poseidon2 implementation as circuits/revenue (output is read from `nargo execute`).
use poseidon::poseidon2::Poseidon2;

fn limbs(b: [u8; 32]) -> [Field; 2] {
    let mut hi: Field = 0;
    let mut lo: Field = 0;
    for i in 0..16 {
        hi = hi * 256 + b[i] as Field;
        lo = lo * 256 + b[16 + i] as Field;
    }
    [hi, lo]
}

fn main(rate_bps: u64, salt: Field, x: [u8; 32], y: [u8; 32]) -> pub (Field, Field) {
    let xl = limbs(x);
    let yl = limbs(y);
    (
        Poseidon2::hash([xl[0], xl[1], yl[0], yl[1]], 4),
        Poseidon2::hash([rate_bps as Field, salt], 2),
    )
}
