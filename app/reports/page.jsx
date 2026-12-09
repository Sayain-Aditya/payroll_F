'use client';
import { useState } from 'react';
import { Download, FileSpreadsheet, Users, BarChart3, CheckCircle2 } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import { api } from '@/lib/api';
import { exportSheet, exportAttendanceSummary, exportDeptSummary } from '@/lib/utils/exportSheet';
import { monthLabel } from '@/lib/utils/format';

const REPORTS = [
  {
    id: 'sheet',
    icon: FileSpreadsheet,
    title: 'Payroll Sheet',
    desc: 'Full salary sheet with CTC, present, leave, absent, deductions and net salary for all employees.',
    fn: exportSheet,
  },
  {
    id: 'attendance',
    icon: Users,
    title: 'Attendance Summary',
    desc: 'Employee-wise attendance counts — present, absent, leave, CL, EW and total attendance days.',
    fn: exportAttendanceSummary,
  },
  {
    id: 'dept',
    icon: BarChart3,
    title: 'Department Salary Summary',
    desc: 'Department-wise totals — headcount, gross CTC, total deductions and net payable.',
    fn: exportDeptSummary,
  },
];

export default function ReportsPage() {
  const { month, toast } = useApp();
  const [loading, setLoading] = useState({});
  const [done, setDone] = useState({});

  async function download(report) {
    setLoading((p) => ({ ...p, [report.id]: true }));
    setDone((p) => ({ ...p, [report.id]: false }));
    try {
      const rows = await api.getSheet(month);
      if (!rows.length) { toast(`No data for ${monthLabel(month)}`, 'warn'); return; }
      await report.fn(rows, month);
      setDone((p) => ({ ...p, [report.id]: true }));
      setTimeout(() => setDone((p) => ({ ...p, [report.id]: false })), 2500);
    } catch (e) { toast(e.message, 'error'); }
    finally { setLoading((p) => ({ ...p, [report.id]: false })); }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Export</div>
          <h1 className="h1">Reports</h1>
          <p className="sub">Download Excel reports for {monthLabel(month)}</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, maxWidth: 960 }}>
        {REPORTS.map((r) => {
          const Icon = r.icon;
          const busy = loading[r.id];
          const finished = done[r.id];
          return (
            <div key={r.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ width: 42, height: 42, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={20} color="#2563eb" />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15, color: '#1e293b', marginBottom: 6 }}>{r.title}</div>
                <div style={{ fontSize: 13, color: '#64748b', lineHeight: '1.5' }}>{r.desc}</div>
              </div>
              <button
                className="btn primary"
                style={{ marginTop: 'auto', gap: 7, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                onClick={() => download(r)}
                disabled={busy}
              >
                {finished
                  ? <><CheckCircle2 size={14} /> Downloaded</>
                  : busy
                    ? 'Preparing…'
                    : <><Download size={14} /> Download .xlsx</>
                }
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
