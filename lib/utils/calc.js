import { getSettings } from '@/lib/utils/settings';

export const daysInMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

export const getDefaultDays = () => getSettings().defaultDays ?? 30;

export function clEligible(doj, month) {
  const { clAfterMonths } = getSettings();
  const [dy, dm, dd] = String(doj || '').slice(0, 10).split('-').map(Number);
  if (!dy) return false;
  const [y, m] = month.split('-').map(Number);
  let months = (y - dy) * 12 + (m - dm);
  if (new Date(y, m, 0).getDate() < dd) months -= 1;
  return months >= clAfterMonths;
}

export const autoCl = (doj, month) => {
  const { clPerMonth } = getSettings();
  return clEligible(doj, month) ? clPerMonth : 0;
};

export function calcRow(r) {
  const { deductionPerAbsent, workingDaysMode, fixedWorkingDays } = getSettings();
  const n = (v) => Number(v) || 0;
  const day = workingDaysMode === 'fixed' ? fixedWorkingDays : n(r.day);

  const eligible = clEligible(r.doj, r.month);
  const cl = eligible ? n(r.cl) : 0;
  const holiday = n(r.holiday);

  const absent = r.absentOverride != null
    ? n(r.absentOverride)
    : n(r.absent);

  const totalWorking = n(r.present) + n(r.ew) + cl + holiday;
  const dayDeduction = n(r.leave) + absent * deductionPerAbsent;
  const totalAttendance = Math.max(0, day - dayDeduction + n(r.ew));

  const perDay = day > 0 ? n(r.ctc) / 30 : 0;
  const hasData = n(r.present) + n(r.leave) + n(r.ew) + n(r.cl) + n(r.absent) > 0;
  const netSalary = hasData ? Math.max(0, Math.round(perDay * totalAttendance)) : 0;
  return { ...r, cl, absent, holiday, totalWorking, dayDeduction, totalAttendance, netSalary, clEligible: eligible };
}
