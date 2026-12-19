//! Document registry: what lenders can check about a borrower without seeing the documents.
//!
//! * The servicer (the protocol team) registers the SHA-256 of a document: a loan agreement or
//!   a revenue report. The document itself stays off-chain and encrypted. Only the hash, the
//!   kind, the borrower and the time are public.
//! * Auditors approved by the servicer attest a document: validated or rejected. One verdict per
//!   auditor. Anyone can read the tally.
//! * A figure about a borrower is published only with two signatures: the servicer and the
//!   borrower. The borrower's signature is its consent. The borrower can withdraw the figure.
//!   Events keep the history, so a withdrawal hides the value from the current state, not from
//!   the past.
//!
//! This contract does not decide who is a good borrower. It makes the servicer's claims
//! checkable and gives the borrower control over what is published.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, BytesN, Env,
    Symbol,
};

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum DocKind {
    Agreement = 0,
    RevenueReport = 1,
    Other = 2,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Verdict {
    Validated = 0,
    Rejected = 1,
}

#[contracttype]
enum DataKey {
    Admin,
    NextDoc,
    Auditor(Address),
    Doc(u32),
    Attestation(u32, Address),
    Figure(Address, Symbol),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Document {
    pub borrower: Address,
    pub kind: DocKind,
    pub hash: BytesN<32>,
    pub registered_at: u64,
    pub validated: u32,
    pub rejected: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Figure {
    pub value: i128,
    /// Period the figure covers, for example 202601. Free format, set by the servicer.
    pub period: u32,
    pub published_at: u64,
}

#[contracterror]
#[repr(u32)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Error {
    UnknownDocument = 301,
    NotAnAuditor = 302,
    AlreadyAttested = 303,
    NoFigure = 304,
}

#[contractevent]
pub struct DocumentRegistered {
    #[topic]
    pub borrower: Address,
    pub doc_id: u32,
    pub kind: u32,
    pub hash: BytesN<32>,
}

#[contractevent]
pub struct Attested {
    #[topic]
    pub doc_id: u32,
    pub auditor: Address,
    pub verdict: u32,
}

#[contractevent]
pub struct FigurePublished {
    #[topic]
    pub borrower: Address,
    pub key: Symbol,
    pub value: i128,
    pub period: u32,
}

#[contractevent]
pub struct FigureWithdrawn {
    #[topic]
    pub borrower: Address,
    pub key: Symbol,
}

#[contract]
pub struct Registry;

fn admin(env: &Env) -> Address {
    env.storage()
        .instance()
        .get(&DataKey::Admin)
        .expect("admin")
}

fn load_doc(env: &Env, id: u32) -> Result<Document, Error> {
    env.storage()
        .persistent()
        .get(&DataKey::Doc(id))
        .ok_or(Error::UnknownDocument)
}

#[contractimpl]
impl Registry {
    /// `servicer` registers documents, approves auditors and co-signs published figures.
    pub fn __constructor(env: Env, servicer: Address) {
        env.storage().instance().set(&DataKey::Admin, &servicer);
    }

    pub fn set_auditor(env: Env, auditor: Address, allowed: bool) {
        admin(&env).require_auth();
        let k = DataKey::Auditor(auditor);
        if allowed {
            env.storage().persistent().set(&k, &true);
        } else {
            env.storage().persistent().remove(&k);
        }
    }

    /// Register the hash of an off-chain document. Returns its id.
    pub fn register_document(env: Env, borrower: Address, kind: DocKind, hash: BytesN<32>) -> u32 {
        admin(&env).require_auth();
        let id: u32 = env.storage().instance().get(&DataKey::NextDoc).unwrap_or(1);
        env.storage().instance().set(&DataKey::NextDoc, &(id + 1));
        let doc = Document {
            borrower: borrower.clone(),
            kind,
            hash: hash.clone(),
            registered_at: env.ledger().timestamp(),
            validated: 0,
            rejected: 0,
        };
        env.storage().persistent().set(&DataKey::Doc(id), &doc);
        DocumentRegistered {
            borrower,
            doc_id: id,
            kind: kind as u32,
            hash,
        }
        .publish(&env);
        id
    }

    /// An approved auditor records a verdict. One verdict per auditor and document.
    pub fn attest(env: Env, doc_id: u32, auditor: Address, verdict: Verdict) -> Result<(), Error> {
        auditor.require_auth();
        if !env
            .storage()
            .persistent()
            .has(&DataKey::Auditor(auditor.clone()))
        {
            return Err(Error::NotAnAuditor);
        }
        let mut doc = load_doc(&env, doc_id)?;
        let k = DataKey::Attestation(doc_id, auditor.clone());
        if env.storage().persistent().has(&k) {
            return Err(Error::AlreadyAttested);
        }
        env.storage().persistent().set(&k, &verdict);
        match verdict {
            Verdict::Validated => doc.validated += 1,
            Verdict::Rejected => doc.rejected += 1,
        }
        env.storage().persistent().set(&DataKey::Doc(doc_id), &doc);
        Attested {
            doc_id,
            auditor,
            verdict: verdict as u32,
        }
        .publish(&env);
        Ok(())
    }

    /// Publish a figure about a borrower. Needs the servicer and the borrower: consent is a signature.
    pub fn publish_figure(env: Env, borrower: Address, key: Symbol, value: i128, period: u32) {
        admin(&env).require_auth();
        borrower.require_auth();
        let f = Figure {
            value,
            period,
            published_at: env.ledger().timestamp(),
        };
        env.storage()
            .persistent()
            .set(&DataKey::Figure(borrower.clone(), key.clone()), &f);
        FigurePublished {
            borrower,
            key,
            value,
            period,
        }
        .publish(&env);
    }

    /// The borrower alone can take a figure off the current state.
    pub fn withdraw_figure(env: Env, borrower: Address, key: Symbol) -> Result<(), Error> {
        borrower.require_auth();
        let k = DataKey::Figure(borrower.clone(), key.clone());
        if !env.storage().persistent().has(&k) {
            return Err(Error::NoFigure);
        }
        env.storage().persistent().remove(&k);
        FigureWithdrawn { borrower, key }.publish(&env);
        Ok(())
    }

    pub fn document(env: Env, doc_id: u32) -> Result<Document, Error> {
        load_doc(&env, doc_id)
    }

    pub fn attestation(env: Env, doc_id: u32, auditor: Address) -> Option<Verdict> {
        env.storage()
            .persistent()
            .get(&DataKey::Attestation(doc_id, auditor))
    }

    pub fn figure(env: Env, borrower: Address, key: Symbol) -> Option<Figure> {
        env.storage()
            .persistent()
            .get(&DataKey::Figure(borrower, key))
    }

    pub fn is_auditor(env: Env, auditor: Address) -> bool {
        env.storage().persistent().has(&DataKey::Auditor(auditor))
    }

    /// True when at least `min` auditors validated the document and none rejected it.
    pub fn is_validated(env: Env, doc_id: u32, min: u32) -> Result<bool, Error> {
        let d = load_doc(&env, doc_id)?;
        Ok(d.rejected == 0 && d.validated >= min && min > 0)
    }
}

#[cfg(test)]
mod test;
