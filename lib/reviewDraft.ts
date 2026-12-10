"use client";

import type { ProofType } from "@/lib/reviewValidation";

/**
 * A signed-out visitor's unfinished review. Stars, comment and choices go to
 * localStorage; chosen proof files (already compressed) go to IndexedDB,
 * which can hold files. Google sign-in leaves the page, so this is what lets
 * the form come back exactly as it was. Drafts expire after 7 days and are
 * deleted once the review is posted. Nothing here leaves the device.
 */

export interface ReviewDraft {
  overall: number;
  comment: string;
  isAnonymous: boolean;
  savedAt: number;
}

export interface DraftProof {
  file: File;
  proofType: ProofType;
  consented: boolean;
}

const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const key = (propertyId: string) => `ks_review_draft:${propertyId}`;

export function loadDraft(propertyId: string): ReviewDraft | null {
  try {
    const raw = localStorage.getItem(key(propertyId));
    if (!raw) return null;
    const d = JSON.parse(raw) as ReviewDraft;
    if (Date.now() - d.savedAt > TTL_MS) {
      clearDraft(propertyId);
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

export function saveDraft(propertyId: string, draft: Omit<ReviewDraft, "savedAt">) {
  try {
    if (!draft.overall && !draft.comment.trim()) localStorage.removeItem(key(propertyId));
    else localStorage.setItem(key(propertyId), JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch {
    // Private mode or storage full: the draft just isn't kept.
  }
}

export function clearDraft(propertyId: string) {
  try {
    localStorage.removeItem(key(propertyId));
  } catch {
    /* ignore */
  }
  void withStore("readwrite", (s) => s.delete(propertyId)).catch(() => undefined);
}

const DB = "ks_review_drafts";
const STORE = "proofs";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

export async function saveDraftProofs(propertyId: string, proofs: DraftProof[]): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  if (proofs.length) await withStore<IDBValidKey>("readwrite", (s) => s.put({ proofs, savedAt: Date.now() }, propertyId));
  else await withStore<undefined>("readwrite", (s) => s.delete(propertyId));
}

export async function loadDraftProofs(propertyId: string): Promise<DraftProof[]> {
  if (typeof indexedDB === "undefined") return [];
  try {
    const row = (await withStore("readonly", (s) => s.get(propertyId))) as { proofs: DraftProof[]; savedAt: number } | undefined;
    if (!row || Date.now() - row.savedAt > TTL_MS) return [];
    return row.proofs;
  } catch {
    return [];
  }
}
