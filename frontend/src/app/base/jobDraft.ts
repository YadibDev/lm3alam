import { Injectable, signal } from '@angular/core';

import { newKey } from './api';

// The job the user is preparing. Person 4 (Bouch3ayb) fills the same draft,
// then the user checks it on /new/:trade and sends it.
export type JobDraft = {
  tradeId: string | null;
  problemTypeId: string | null;
  description: string;
  photos: File[]; // stay in the browser until the job is sent
  voice: File | null;
  place: { areaName: string; lat: number; lng: number; note: string } | null;
  customerPrice: number | null; // null means “Je ne connais pas le prix”
};

export function emptyDraft(tradeId: string | null = null): JobDraft {
  return {
    tradeId,
    problemTypeId: null,
    description: '',
    photos: [],
    voice: null,
    place: null,
    customerPrice: null,
  };
}

interface SavedDraft {
  draft: JobDraft;
  priceTouched: boolean;
  sendKey: string;
  sendAfterLogin: boolean;
  savedAt: number;
}

const DB_NAME = 'maalem';
const STORE = 'drafts';
const KEY = 'current';
const KEEP_MS = 24 * 60 * 60 * 1000;

/**
 * The draft lives in memory and in IndexedDB (files included), so it survives
 * the trip to the login page and a reload. Nothing is uploaded before "Envoyer".
 */
@Injectable({ providedIn: 'root' })
export class JobDrafts {
  readonly draft = signal<JobDraft>(emptyDraft());
  /** false until the user (or Bouch3ayb) sets a price or presses "Je ne connais pas le prix". */
  readonly priceTouched = signal(false);
  /** Same key for every try of the same send, so a second press sends nothing twice. */
  sendKey = newKey();
  sendAfterLogin = false;

  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private restoring: Promise<void> | null = null;

  set(draft: JobDraft, priceTouched = draft.customerPrice !== null): void {
    this.draft.set(draft);
    this.priceTouched.set(priceTouched);
    this.saveSoon();
  }

  update(patch: Partial<JobDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...patch }));
    if ('customerPrice' in patch) this.priceTouched.set(true);
    this.saveSoon();
  }

  /** Loads the saved draft once (after a reload or the login). */
  restore(): Promise<void> {
    this.restoring ??= (async () => {
      const saved = await read();
      if (!saved || Date.now() - saved.savedAt > KEEP_MS) return;
      this.draft.set(saved.draft);
      this.priceTouched.set(saved.priceTouched);
      this.sendKey = saved.sendKey;
      this.sendAfterLogin = saved.sendAfterLogin;
    })().catch(() => undefined);
    return this.restoring;
  }

  /** Signed out at "Envoyer": keep everything, send right after the login. */
  async keepForLogin(): Promise<void> {
    this.sendAfterLogin = true;
    await this.saveNow();
  }

  async clear(): Promise<void> {
    this.draft.set(emptyDraft());
    this.priceTouched.set(false);
    this.sendKey = newKey();
    this.sendAfterLogin = false;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    await remove().catch(() => undefined);
  }

  private saveSoon(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.saveNow(), 300);
  }

  private async saveNow(): Promise<void> {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    await write({
      draft: this.draft(),
      priceTouched: this.priceTouched(),
      sendKey: this.sendKey,
      sendAfterLogin: this.sendAfterLogin,
      savedAt: Date.now(),
    }).catch(() => undefined); // private mode without IndexedDB: the draft stays in memory
  }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no IndexedDB'));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

const read = () => run<SavedDraft | undefined>('readonly', (store) => store.get(KEY));
const write = (value: SavedDraft) => run('readwrite', (store) => store.put(value, KEY));
const remove = () => run('readwrite', (store) => store.delete(KEY));
