/**
 * Holding pen for outbound Yjs updates that could not be sent (offline,
 * or rate-limited past the transport's retries). Updates are merged via
 * Y.mergeUpdates - lossless for Yjs binary updates - instead of dropped,
 * and persisted so a closed tab mid-outage keeps the edits. The store
 * is localStorage, keyed by room and user, because sessionStorage dies
 * with the tab and losing an offline edit is silent.
 */

import * as Y from 'yjs';
import { STORAGE_KEYS } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { pendingStorage, pendingKey } from './pending-storage.js';

function uint8ToBase64(arr) {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < arr.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, arr.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function base64ToUint8(str) {
  const binary = atob(str);
  const arr = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
  return arr;
}

export class YjsPendingBuffer {
  /**
   * @param {string} roomId
   * @param {{storage?: {getItem: Function, setItem: Function, removeItem: Function} | null,
   *          userId?: string | null}} [opts]
   */
  constructor(roomId, { storage, userId } = {}) {
    this.storageKey = pendingKey(STORAGE_KEYS.YJS_PENDING, { userId, roomId });
    this._storage = storage !== undefined ? storage : pendingStorage();
    this._updates = [];
    this._count = 0;
    this._storageWarned = false;
  }

  get count() { return this._count; }
  get isEmpty() { return this._updates.length === 0; }

  // Merging on every add made a long outage quadratic; merge on read.
  add(update) {
    this._updates.push(update);
    this._count += 1;
  }

  _mergedUpdate() {
    if (this._updates.length > 1) this._updates = [Y.mergeUpdates(this._updates)];
    return this._updates[0] ?? null;
  }

  takeAll() {
    const merged = this._mergedUpdate();
    this._updates = [];
    this._count = 0;
    return merged;
  }

  persist() {
    if (!this._storage) return;
    try {
      const merged = this._mergedUpdate();
      if (merged) {
        this._storage.setItem(this.storageKey, uint8ToBase64(merged));
      } else {
        this._storage.removeItem(this.storageKey);
      }
    } catch (err) {
      if (!this._storageWarned) {
        this._storageWarned = true;
        logger.warn('YjsPendingBuffer', `could not persist pending updates: ${err?.message || err}`);
      }
    }
  }

  restore() {
    if (!this._storage) return null;
    try {
      const raw = this._storage.getItem(this.storageKey);
      this._storage.removeItem(this.storageKey);
      return raw ? base64ToUint8(raw) : null;
    } catch {
      return null;
    }
  }
}
