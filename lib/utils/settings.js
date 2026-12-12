const KEY = 'payrolldesk.settings.v1';

export const DEFAULTS = {
  companyName: 'PayrollDesk',
  deductionPerAbsent: 1.5,
  clAfterMonths: 6,
  clPerMonth: 1,
  workingDaysMode: 'actual',
  fixedWorkingDays: 26,
  defaultDays: 30,
  depts: ['Sales', 'Service', 'Admin', 'HR', 'Account'],
};

// In-memory cache for real backend (avoids re-fetching on every calcRow call)
let _cache = null;

export function getSettings() {
  // Always use localStorage in mock/SSR mode
  if (typeof window === 'undefined' || !process.env.NEXT_PUBLIC_API_URL) {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
    } catch {}
    return { ...DEFAULTS };
  }
  // Real backend — return cache (populated by loadSettings)
  return _cache || { ...DEFAULTS };
}

// Call this once on app load (and after saving) to populate the cache from the server
export async function loadSettings() {
  if (!process.env.NEXT_PUBLIC_API_URL) return getSettings();
  try {
    const { getToken } = await import('@/lib/utils/auth');
    if (!getToken()) return getSettings();
    const { api } = await import('@/lib/api');
    const s = await api.getSettings();
    _cache = { ...DEFAULTS, ...s };
    return _cache;
  } catch {
    return getSettings();
  }
}

export function saveSettings(s) {
  // Always save to localStorage (mock mode + fallback)
  localStorage.setItem(KEY, JSON.stringify(s));
  // Also update in-memory cache
  _cache = { ...DEFAULTS, ...s };
}

export function bustSettingsCache() {
  _cache = null;
}
