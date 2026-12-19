extern crate std;

use super::*;
use soroban_sdk::{
    symbol_short,
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    IntoVal,
};

struct Ctx<'a> {
    env: Env,
    reg: RegistryClient<'a>,
    servicer: Address,
    borrower: Address,
    auditor: Address,
}

fn setup<'a>() -> Ctx<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let servicer = Address::generate(&env);
    let id = env.register(Registry, (servicer.clone(),));
    let reg = RegistryClient::new(&env, &id);
    let (borrower, auditor) = (Address::generate(&env), Address::generate(&env));
    reg.set_auditor(&auditor, &true);
    Ctx {
        env,
        reg,
        servicer,
        borrower,
        auditor,
    }
}

fn hash(env: &Env, b: u8) -> BytesN<32> {
    BytesN::from_array(env, &[b; 32])
}

#[test]
fn register_attest_and_validate() {
    let c = setup();
    let id = c
        .reg
        .register_document(&c.borrower, &DocKind::Agreement, &hash(&c.env, 1));
    assert_eq!(id, 1);
    assert!(!c.reg.is_validated(&id, &1));
    c.reg.attest(&id, &c.auditor, &Verdict::Validated);
    assert!(c.reg.is_validated(&id, &1));
    assert!(!c.reg.is_validated(&id, &2));
    assert_eq!(c.reg.attestation(&id, &c.auditor), Some(Verdict::Validated));
    let d = c.reg.document(&id);
    assert_eq!(d.hash, hash(&c.env, 1));
    assert_eq!(d.validated, 1);
}

#[test]
fn ids_increment() {
    let c = setup();
    let a = c
        .reg
        .register_document(&c.borrower, &DocKind::Agreement, &hash(&c.env, 1));
    let b = c
        .reg
        .register_document(&c.borrower, &DocKind::RevenueReport, &hash(&c.env, 2));
    assert_eq!((a, b), (1, 2));
}

#[test]
fn only_approved_auditors_attest() {
    let c = setup();
    let id = c
        .reg
        .register_document(&c.borrower, &DocKind::Agreement, &hash(&c.env, 1));
    let stranger = Address::generate(&c.env);
    assert_eq!(
        c.reg.try_attest(&id, &stranger, &Verdict::Validated),
        Err(Ok(Error::NotAnAuditor))
    );
    c.reg.set_auditor(&c.auditor, &false);
    assert_eq!(
        c.reg.try_attest(&id, &c.auditor, &Verdict::Validated),
        Err(Ok(Error::NotAnAuditor))
    );
}

#[test]
fn one_verdict_per_auditor() {
    let c = setup();
    let id = c
        .reg
        .register_document(&c.borrower, &DocKind::Agreement, &hash(&c.env, 1));
    c.reg.attest(&id, &c.auditor, &Verdict::Validated);
    assert_eq!(
        c.reg.try_attest(&id, &c.auditor, &Verdict::Rejected),
        Err(Ok(Error::AlreadyAttested))
    );
}

#[test]
fn a_rejection_blocks_validation() {
    let c = setup();
    let second = Address::generate(&c.env);
    c.reg.set_auditor(&second, &true);
    let id = c
        .reg
        .register_document(&c.borrower, &DocKind::RevenueReport, &hash(&c.env, 3));
    c.reg.attest(&id, &c.auditor, &Verdict::Validated);
    c.reg.attest(&id, &second, &Verdict::Rejected);
    assert!(!c.reg.is_validated(&id, &1));
}

#[test]
fn unknown_document() {
    let c = setup();
    assert_eq!(c.reg.try_document(&9), Err(Ok(Error::UnknownDocument)));
    assert_eq!(
        c.reg.try_attest(&9, &c.auditor, &Verdict::Validated),
        Err(Ok(Error::UnknownDocument))
    );
}

#[test]
fn figure_needs_both_signatures() {
    let c = setup();
    let key = symbol_short!("rev_ttm");
    c.reg.publish_figure(&c.borrower, &key, &1_200_000, &202612);
    assert_eq!(c.reg.figure(&c.borrower, &key).unwrap().value, 1_200_000);

    // Servicer alone is not enough.
    c.env.set_auths(&[]);
    let only_servicer = MockAuth {
        address: &c.servicer,
        invoke: &MockAuthInvoke {
            contract: &c.reg.address,
            fn_name: "publish_figure",
            args: (c.borrower.clone(), key.clone(), 5i128, 202701u32).into_val(&c.env),
            sub_invokes: &[],
        },
    };
    assert!(c
        .reg
        .mock_auths(&[only_servicer])
        .try_publish_figure(&c.borrower, &key, &5, &202701)
        .is_err());
    assert_eq!(c.reg.figure(&c.borrower, &key).unwrap().value, 1_200_000);

    // Borrower alone is not enough either.
    let only_borrower = MockAuth {
        address: &c.borrower,
        invoke: &MockAuthInvoke {
            contract: &c.reg.address,
            fn_name: "publish_figure",
            args: (c.borrower.clone(), key.clone(), 5i128, 202701u32).into_val(&c.env),
            sub_invokes: &[],
        },
    };
    assert!(c
        .reg
        .mock_auths(&[only_borrower])
        .try_publish_figure(&c.borrower, &key, &5, &202701)
        .is_err());
}

#[test]
fn borrower_withdraws_a_figure() {
    let c = setup();
    let key = symbol_short!("rev_ttm");
    assert_eq!(
        c.reg.try_withdraw_figure(&c.borrower, &key),
        Err(Ok(Error::NoFigure))
    );
    c.reg.publish_figure(&c.borrower, &key, &10, &1);
    c.reg.withdraw_figure(&c.borrower, &key);
    assert!(c.reg.figure(&c.borrower, &key).is_none());
}
