/**
 * Tiny in-memory cache for API responses.
 * - get(key)           → cached value or undefined
 * - set(key, value)    → stores with TTL
 * - invalidate(prefix) → removes all keys that start with prefix
 * - clear()            → wipes everything
 *
 * TTLs (ms):
 *   employees  — 5 min  (rarely changes mid-session)
 *   sheet      — 30 s   (changes after sync/edit)
 *   daily      — 20 s   (changes after save)
 *   alerts     — 60 s
 */

const store = new Map(); // key → { value, expiresAt }

export const TTL = {
  employees: 5 * 60_000,
  sheet:     30_000,
  daily:     20_000,
  alerts:    60_000,
};

export function get(key) {
  const entry = store.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) { store.delete(key); return undefined; }
  return entry.value;
}

export function set(key, value, ttl) {
  store.set(key, { value, expiresAt: Date.now() + ttl });
}

export function invalidate(prefix) {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

export function clear() { store.clear(); }
