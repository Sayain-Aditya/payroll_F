import { calcRow } from '../utils/calc';
import { httpApi } from './http';
import { mockApi } from './mock';
import * as cache from '../cache';

export const IS_MOCK = !process.env.NEXT_PUBLIC_API_URL;
const raw = IS_MOCK ? mockApi : httpApi;

// In mock mode, calcRow runs on frontend. In real mode, server already returns computed fields.
const calc = IS_MOCK ? calcRow : (r) => r;

export const api = {
  ...raw,

  // ── employees ──────────────────────────────────────────────────────────────
  listEmployees: async () => {
    const key = 'employees';
    const hit = cache.get(key);
    if (hit) return hit;
    const data = await raw.listEmployees();
    cache.set(key, data, cache.TTL.employees);
    return data;
  },
  createEmployee: async (d) => {
    const e = await raw.createEmployee(d);
    cache.invalidate('employees');
    return e;
  },
  updateEmployee: async (id, d) => {
    const e = await raw.updateEmployee(id, d);
    cache.invalidate('employees');
    return e;
  },
  deleteEmployee: async (id) => {
    const r = await raw.deleteEmployee(id);
    cache.invalidate('employees');
    return r;
  },

  // ── sheet ───────────────────────────────────────────────────────────────────
  getSheet: async (m) => {
    const key = `sheet:${m}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const rows = (await raw.getSheet(m)).map(calc);
    cache.set(key, rows, cache.TTL.sheet);
    return rows;
  },
  addToSheet: async (m, ids) => {
    const rows = (await raw.addToSheet(m, ids)).map(calc);
    cache.invalidate(`sheet:${m}`);
    return rows;
  },
  updateRow: async (id, p, m) => {
    const row = calc(await raw.updateRow(id, p, m));
    cache.invalidate(`sheet:${m}`);
    return row;
  },
  deleteRow: async (id, m) => {
    const r = await raw.deleteRow(id, m);
    cache.invalidate(`sheet:${m}`);
    return r;
  },
  syncMonth: async (month, company) => {
    const r = await raw.syncMonth(month, company);
    cache.invalidate(`sheet:${month}`);
    return r;
  },
  resetOverride: async (id, m) => {
    const row = calc(await raw.resetOverride(id, m));
    cache.invalidate(`sheet:${m}`);
    return row;
  },
  setOverride: async (id, m) => {
    const row = calc(await raw.setOverride(id, m));
    cache.invalidate(`sheet:${m}`);
    return row;
  },
  bulkLock: async (ids, lock, m) => {
    const r = await (raw.bulkLock?.(ids, lock, m) ?? Promise.resolve({ ok: true }));
    cache.invalidate(`sheet:${m}`);
    return r;
  },
  importAttendance: async (file, month) => {
    const r = await raw.importAttendance(file, month);
    cache.invalidate(`sheet:${month}`);
    cache.invalidate(`daily:${month}`);
    return r;
  },

  // ── daily ───────────────────────────────────────────────────────────────────
  getDaily: async (date, dept = '', company = '') => {
    const key = `daily:${date}:${dept}:${company}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const data = await raw.getDaily(date, dept, company);
    cache.set(key, data, cache.TTL.daily);
    return data;
  },
  saveDaily: async (date, records) => {
    const r = await raw.saveDaily(date, records);
    cache.invalidate(`daily:${date}`);
    cache.invalidate(`sheet:${date.slice(0, 7)}`);
    return r;
  },

  // ── calendar ────────────────────────────────────────────────────────────────
  getEmployeeCalendar: async (id, month) => {
    const key = `cal:${id}:${month}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const data = await raw.getEmployeeCalendar(id, month);
    cache.set(key, data, cache.TTL.daily);
    return data;
  },

  // ── alerts ──────────────────────────────────────────────────────────────────
  getAlerts: async (m) => {
    const key = `alerts:${m}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const data = await raw.getAlerts(m);
    cache.set(key, data, cache.TTL.alerts);
    return data;
  },

  // ── history ─────────────────────────────────────────────────────────────────
  getHistory: async (id) => {
    const key = `history:${id}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const rows = (await raw.getHistory(id)).map(calc);
    cache.set(key, rows, cache.TTL.sheet);
    return rows;
  },

  // ── holidays ─────────────────────────────────────────────────────────────────
  listHolidays: async (m) => {
    const key = `holidays:${m}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const data = await raw.listHolidays(m);
    cache.set(key, data, cache.TTL.employees);
    return data;
  },
  createHoliday: async (date, name) => {
    const r = await raw.createHoliday(date, name);
    cache.invalidate('holidays:');
    return r;
  },
  deleteHoliday: async (id) => {
    const r = await raw.deleteHoliday(id);
    cache.invalidate('holidays:');
    return r;
  },
  applyHolidays: async (m) => {
    const r = await raw.applyHolidays(m);
    cache.invalidate(`sheet:${m}`);
    cache.invalidate('holidays:');
    return r;
  },

  // ── settings ─────────────────────────────────────────────────────────────────
  getSettings: async () => {
    const key = 'settings';
    const hit = cache.get(key);
    if (hit) return hit;
    const data = await raw.getSettings?.();
    if (data) cache.set(key, data, cache.TTL.employees);
    return data;
  },
  saveSettings: async (s) => {
    const r = await raw.saveSettings?.(s);
    cache.invalidate('settings');
    return r;
  },

  // ── payslips ─────────────────────────────────────────────────────────────────
  listPayslips: (month) => raw.listPayslips?.(month) ?? Promise.resolve([]),
  createPayslip: (data) => raw.createPayslip?.(data),
  updatePayslip: (id, data) => raw.updatePayslip?.(id, data),
  deletePayslip: (id) => raw.deletePayslip?.(id),

  resetDemo: () => { raw.reset?.(); cache.clear(); },
};
