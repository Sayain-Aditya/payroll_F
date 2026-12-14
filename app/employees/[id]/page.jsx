'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, Building2, MapPin } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import DeptBadge from '@/components/ui/DeptBadge';
import { LineChart } from '@/components/features/charts';
import { api } from '@/lib/api';
import { fmtDate, inr, monthLabel, num, shortMonth } from '@/lib/utils/format';

export default function EmployeeDetail() {
  const { id } = useParams();
  const { version, toast } = useApp();
  const [emp, setEmp] = useState(undefined);
  const [hist, setHist] = useState([]);

  useEffect(() => {
    let off = false;
    Promise.all([api.listEmployees(), api.getHistory(id)])
      .then(([list, h]) => { if (!off) { setEmp(list.find((e) => e.id === id) || null); setHist(h); } })
      .catch((e) => { if (!off) { setEmp(null); toast(e.message, 'error'); } });
    return () => { off = true; };
  }, [id, version, toast]);

  if (emp === undefined) return <p className="sub" style={{ padding: 32 }}>Loading\u2026</p>;
  if (emp === null) return (
    <>
      <Link href="/employees" className="back"><ArrowLeft size={16} /> All employees</Link>
      <div className="empty-card">Employee not found.</div>
    </>
  );

  const initials = emp.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const points = hist.slice().reverse().map((r) => ({ label: shortMonth(r.month), a: Number(r.ctc) || 0, b: r.netSalary }));
  const lastNet = hist[0]?.netSalary;

  return (
    <>
      <Link href="/employees" className="back"><ArrowLeft size={16} /> All employees</Link>

      {/* Hero */}
      <div className="emp-hero">
        <div className="emp-hero-avatar">{initials}</div>
        <div className="emp-hero-info">
          <div className="eyebrow">Employee profile</div>
          <h1 className="h1" style={{ marginBottom: 6 }}>{emp.name}</h1>
          <div className="emp-hero-meta">
            {emp.designation && <span>{emp.designation}</span>}
            <DeptBadge dept={emp.dept} />
            {emp.place && <span className="emp-hero-chip"><MapPin size={12} />{emp.place}</span>}
            {emp.company && <span className="emp-hero-chip"><Building2 size={12} />{emp.company}</span>}
          </div>
        </div>
        <div className="emp-hero-stats">
          <div className="emp-hero-stat">
            <span className="emp-hero-stat-lbl">CTC / Month</span>
            <span className="emp-hero-stat-val mono">{inr(emp.ctc)}</span>
          </div>
          {lastNet != null && (
            <div className="emp-hero-stat">
              <span className="emp-hero-stat-lbl">Last net salary</span>
              <span className="emp-hero-stat-val mono blue">{inr(lastNet)}</span>
            </div>
          )}
          <div className="emp-hero-stat">
            <span className="emp-hero-stat-lbl">Date of joining</span>
            <span className="emp-hero-stat-val">{fmtDate(emp.doj) || '\u2014'}</span>
          </div>
          {emp.bankName && (
            <div className="emp-hero-stat">
              <span className="emp-hero-stat-lbl">Bank</span>
              <span className="emp-hero-stat-val">{emp.bankName}</span>
            </div>
          )}
          {emp.accountNo && (
            <div className="emp-hero-stat">
              <span className="emp-hero-stat-lbl">Account No.</span>
              <span className="emp-hero-stat-val mono">{emp.accountNo}</span>
            </div>
          )}
          {emp.ifsc && (
            <div className="emp-hero-stat">
              <span className="emp-hero-stat-lbl">IFSC</span>
              <span className="emp-hero-stat-val mono">{emp.ifsc}</span>
            </div>
          )}
        </div>
      </div>

      {/* Chart */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-head">
          <h3>Net salary trend</h3>
          <div className="legend">
            <span><i style={{ background: '#93c5fd' }} />CTC</span>
            <span><i style={{ background: '#1d4ed8' }} />Net salary</span>
          </div>
        </div>
        {points.length
          ? <LineChart points={points} />
          : <div className="empty-card" style={{ margin: 0 }}>No attendance recorded yet.</div>}
      </div>

      {/* History table */}
      <div className="table-card">
        <div className="card-head" style={{ padding: '16px 20px 0' }}>
          <h3>Salary history</h3>
          <span className="muted small">{hist.length} month{hist.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="table-scroll">
          <table className="sheet">
            <thead>
              <tr>
                <th className="l">Month</th>
                <th>CTC</th><th>Days</th><th>Present</th><th>Leave</th>
                <th>EW</th><th>CL</th><th>Absent</th>
                <th>Working</th><th>Deduction</th><th>Attendance</th>
                <th>Net Salary</th>
              </tr>
            </thead>
            <tbody>
              {hist.map((r) => (
                <tr key={r.id}>
                  <td className="l" style={{ fontWeight: 500 }}>{monthLabel(r.month)}</td>
                  <td className="num mono">{inr(r.ctc)}</td>
                  {['day', 'present', 'leave', 'ew', 'cl', 'absent', 'totalWorking', 'dayDeduction', 'totalAttendance'].map((k) => (
                    <td key={k} className="num mono">{num(r[k])}</td>
                  ))}
                  <td className="num mono blue bold">{inr(r.netSalary)}</td>
                </tr>
              ))}
              {!hist.length && <tr><td colSpan={12} className="empty">No attendance recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
