import { calcRow } from '../utils/calc';
import { httpApi } from './http';
import { mockApi } from './mock';

export const IS_MOCK = !process.env.NEXT_PUBLIC_API_URL;
const raw = IS_MOCK ? mockApi : httpApi;

// In mock mode, calcRow runs on frontend. In real mode, server already returns computed fields.
const calc = IS_MOCK ? calcRow : (r) => r;

export const api = {
  ...raw,
  getSheet: async (m) => (await raw.getSheet(m)).map(calc),
  addToSheet: async (m, ids) => (await raw.addToSheet(m, ids)).map(calc),
  updateRow: async (id, p, m) => calc(await raw.updateRow(id, p, m)),
  deleteRow: (id, m) => raw.deleteRow(id, m),
  getHistory: async (id) => (await raw.getHistory(id)).map(calc),
  getAlerts: async (m) => raw.getAlerts(m),
  listHolidays: (m) => raw.listHolidays(m),
  createHoliday: (date, name) => raw.createHoliday(date, name),
  deleteHoliday: (id) => raw.deleteHoliday(id),
  applyHolidays: (m) => raw.applyHolidays(m),
  getDaily: (date, dept, company) => raw.getDaily(date, dept, company),
  saveDaily: (date, records) => raw.saveDaily(date, records),
  getEmployeeCalendar: (id, month) => raw.getEmployeeCalendar(id, month),
  syncMonth: (month, company) => raw.syncMonth(month, company),
  importAttendance: (file, month) => raw.importAttendance(file, month),
  resetOverride: async (id, m) => calc(await raw.resetOverride(id, m)),
  setOverride: async (id, m) => calc(await raw.setOverride(id, m)),
  resetDemo: () => raw.reset?.(),
  getSettings: () => raw.getSettings?.(),
  saveSettings: (s) => raw.saveSettings?.(s),
  listPayslips: (month) => raw.listPayslips?.(month) ?? Promise.resolve([]),
  createPayslip: (data) => raw.createPayslip?.(data),
  updatePayslip: (id, data) => raw.updatePayslip?.(id, data),
  deletePayslip: (id) => raw.deletePayslip?.(id),
};
