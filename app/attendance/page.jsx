'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Save, Search, ChevronLeft, ChevronRight, Users, FileUp } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import Select from '@/components/ui/Select';
import { api } from '@/lib/api';
import { COMPANIES, getDepts } from '@/lib/utils/constants';

const STATUS = [
  { key: 'present',   label: 'P',  title: 'Present',    color: '#15803d', bg: '#dcfce7', dot: '#22c55e' },
  { key: 'absent',    label: 'A',  title: 'Absent',     color: '#dc2626', bg: '#fee2e2', dot: '#ef4444' },
  { key: 'leave',     label: 'L',  title: 'Leave',      color: '#d97706', bg: '#fef3c7', dot: '#f59e0b' },
  { key: 'halfday',   label: 'H',  title: 'Half Day',   color: '#7c3aed', bg: '#ede9fe', dot: '#8b5cf6' },
  { key: 'holiday',   label: 'HO', title: 'Holiday',    color: '#0369a1', bg: '#e0f2fe', dot: '#0ea5e9' },
  { key: 'extrawork', label: 'EW', title: 'Extra Work', color: '#b45309', bg: '#fef9c3', dot: '#eab308' },
];

const today = () => new Date().toISOString().slice(0, 10);

function avatarColor(name = '') {
  const colors = ['#2563eb','#7c3aed','#0369a1','#15803d','#b45309','#be185d','#0f766e','#1d4ed8'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % colors.length;
  return colors[h];
}

function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

function StatusChip({ statusKey }) {
  if (!statusKey) return <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 500 }}>—</span>;
  const s = STATUS.find((x) => x.key === statusKey);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: s.bg, color: s.color, borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700 }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.dot, flexShrink: 0 }} />
      {s.title}
    </span>
  );
}

export default function AttendancePage() {
  const { toast } = useApp();
  const fileRef = useRef(null);
  const [importModal, setImportModal] = useState(null); // null | { month, state:'idle'|'loading'|'done'|'error', result, error }
  const [date, setDate]       = useState(today());
  const [dept, setDept]       = useState('');
  const [company, setCompany] = useState('');
  const [q, setQ]             = useState('');
  const [rows, setRows]       = useState(null);
  const [saved, setSaved]     = useState({});
  const [dirty, setDirty]     = useState({});
  const [saving, setSaving]   = useState(false);

  const load = useCallback(async (d, dp, co) => {
    setRows(null);
    try {
      const res = await api.getDaily(d, dp, co);
      setRows(res.data);
      setSaved(Object.fromEntries(res.data.map((r) => [r.employeeId, r.status ?? null])));
      setDirty({});
    } catch (e) { toast(e.message, 'error'); setRows([]); }
  }, [toast]);

  useEffect(() => { load(date, dept, company); }, [date, dept, company]); // eslint-disable-line

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows || []).filter((r) => !s || r.name.toLowerCase().includes(s) || (r.dept || '').toLowerCase().includes(s));
  }, [rows, q]);

  function setStatus(empId, status) {
    setDirty((prev) => {
      const next = { ...prev };
      if (status === (saved[empId] ?? null)) delete next[empId];
      else next[empId] = status;
      return next;
    });
    setRows((prev) => prev.map((r) => r.employeeId === empId ? { ...r, status } : r));
  }

  async function save() {
    const records = Object.entries(dirty).map(([employeeId, status]) => ({ employeeId, status }));
    if (!records.length) { toast('No changes to save', 'warn'); return; }
    setSaving(true);
    try {
      await api.saveDaily(date, records);
      const changed = records.length;
      const unmarked = records.filter((r) => r.status === null).length;
      toast(`Saved${unmarked ? ` (${unmarked} unmarked)` : ''} for ${changed} employee${changed > 1 ? 's' : ''}`);
      const res = await api.getDaily(date, dept, company);
      setRows(res.data);
      setSaved(Object.fromEntries(res.data.map((r) => [r.employeeId, r.status ?? null])));
      setDirty({});
    } catch (e) { toast(e.message, 'error'); }
    finally { setSaving(false); }
  }

  function markAll(status) {
    setDirty((prev) => {
      const next = { ...prev };
      shown.forEach((r) => {
        if (status === (saved[r.employeeId] ?? null)) delete next[r.employeeId];
        else next[r.employeeId] = status;
      });
      return next;
    });
    setRows((prev) => prev.map((r) => shown.find((s) => s.employeeId === r.employeeId) ? { ...r, status } : r));
  }

  function shiftDate(days) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    setDate(d.toISOString().slice(0, 10));
  }

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, leave: 0, halfday: 0, holiday: 0, extrawork: 0, unmarked: 0 };
    (rows || []).forEach((r) => r.status ? c[r.status]++ : c.unmarked++);
    return c;
  }, [rows]);

  const dirtyCount = Object.keys(dirty).length;
  const total = rows?.length ?? 0;

  async function onImportFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const month = importModal?.month;
    if (!month) return;
    setImportModal((m) => ({ ...m, state: 'loading' }));
    try {
      const r = await api.importAttendance(file, month);
      setImportModal((m) => ({ ...m, state: 'done', result: r }));
      await load(date, dept, company);
      setDirty({});
    } catch (err) {
      setImportModal((m) => ({ ...m, state: 'error', error: err.message }));
    }
  }

  // formatted date display
  const dateObj = new Date(date + 'T00:00:00');
  const isToday = date === today();
  const dayName = dateObj.toLocaleDateString('en-IN', { weekday: 'long' });
  const dateLabel = dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      {/* ── Header ── */}
      <div className="page-head">
        <div>
          <div className="eyebrow">Daily tracking</div>
          <h1 className="h1">Attendance</h1>
          <p className="sub">{rows ? `${total} employees` : 'Loading…'}</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => shiftDate(-1)} style={{ padding: '8px 10px' }}><ChevronLeft size={16} /></button>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)}
              className="month-input" style={{ fontFamily: 'var(--mono)', paddingRight: 12 }} />
          </div>
          <button className="btn" onClick={() => shiftDate(1)} style={{ padding: '8px 10px' }}><ChevronRight size={16} /></button>
          {!isToday && (
            <button className="btn" onClick={() => setDate(today())} style={{ fontSize: 12 }}>Today</button>
          )}
          <button className="btn primary" onClick={save} disabled={saving || !dirtyCount} title={!dirtyCount ? 'No manual changes to save' : ''}>
            <Save size={15} /> {saving ? 'Saving…' : dirtyCount ? `Save (${dirtyCount})` : 'No changes'}
          </button>
          <button className="btn" onClick={() => setImportModal({ month: date.slice(0, 7), state: 'idle' })}>
            <FileUp size={15} /> Import Month
          </button>
        </div>
      </div>

      {/* ── Date banner ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: '#fff', border: '1px solid var(--line)', borderRadius: 14, padding: '14px 20px', marginBottom: 20 }}>
        <div style={{ width: 48, height: 48, borderRadius: 12, background: isToday ? 'var(--blue)' : '#1e293b', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <span style={{ fontSize: 9, fontWeight: 700, color: isToday ? '#bfdbfe' : '#64748b', letterSpacing: 1, textTransform: 'uppercase' }}>{dateObj.toLocaleDateString('en-IN', { month: 'short' })}</span>
          <span style={{ fontSize: 20, fontWeight: 800, color: '#fff', lineHeight: 1 }}>{dateObj.getDate()}</span>
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 16, color: '#1e293b' }}>{dayName}{isToday && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, background: '#dbeafe', color: '#1d4ed8', borderRadius: 999, padding: '2px 8px' }}>Today</span>}</div>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>{dateLabel}</div>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {STATUS.map((s) => (
            <button key={s.key} onClick={() => markAll(s.key)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: s.bg, color: s.color, border: `1.5px solid ${s.dot}33`, borderRadius: 8, padding: '5px 11px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
              {s.label} All
            </button>
          ))}
        </div>
      </div>

      {/* ── Summary pills ── */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
        {STATUS.map((s) => (
          <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff', border: '1px solid var(--line)', borderRadius: 10, padding: '8px 14px' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.dot, flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>{s.title}</span>
            <span style={{ fontSize: 15, fontWeight: 800, color: s.color }}>{counts[s.key]}</span>
          </div>
        ))}
        {counts.unmarked > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#f8fafc', border: '1px solid var(--line)', borderRadius: 10, padding: '8px 14px' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#94a3b8', flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>Unmarked</span>
            <span style={{ fontSize: 15, fontWeight: 800, color: '#64748b' }}>{counts.unmarked}</span>
          </div>
        )}
      </div>

      {/* ── Filters ── */}
      <div className="filters">
        <label className="search"><Search size={16} /><input placeholder="Search employees…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <Select value={dept} onChange={setDept} className="w-dept">
          <option value="">All departments</option>
          {getDepts().map((d) => <option key={d}>{d}</option>)}
        </Select>
        <Select value={company} onChange={setCompany} className="w-dept">
          <option value="">All companies</option>
          {COMPANIES.map((c) => <option key={c}>{c}</option>)}
        </Select>
        {rows && (
          <span style={{ marginLeft: 'auto', fontSize: 13, color: '#94a3b8', fontWeight: 500 }}>
            {shown.length}{shown.length !== total ? `/${total}` : ''} employees
          </span>
        )}
      </div>

      {/* ── Employee cards ── */}
      {!rows && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
          {[1,2,3,4,5,6].map((i) => <div key={i} className="skel" style={{ height: 88, borderRadius: 14, width: '100%' }} />)}
        </div>
      )}

      {rows && shown.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8', background: '#fff', border: '1px solid var(--line)', borderRadius: 16 }}>
          <Users size={32} color="#cbd5e1" style={{ marginBottom: 10, display: 'block', margin: '0 auto 10px' }} />
          <div style={{ fontWeight: 600, fontSize: 14 }}>No employees found</div>
        </div>
      )}

      {rows && shown.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 12 }}>
          {shown.map((r, i) => {
            const isDirty = dirty[r.employeeId] !== undefined;
            const s = r.status ? STATUS.find((x) => x.key === r.status) : null;
            return (
              <div key={r.employeeId} style={{
                background: '#fff',
                border: `1.5px solid ${isDirty ? '#fbbf24' : s ? s.dot + '44' : 'var(--line)'}`,
                borderRadius: 14,
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                transition: 'border-color .15s, box-shadow .15s',
                boxShadow: isDirty ? '0 0 0 3px #fbbf2422' : 'none',
              }}>
                {/* top row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: avatarColor(r.name), color: '#fff', fontSize: 14, fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                    {initials(r.name)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</div>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 1 }}>{r.dept || '—'}{r.company ? ` · ${r.company}` : ''}</div>
                  </div>
                  <div style={{ flexShrink: 0 }}>
                    <StatusChip statusKey={r.status} />
                  </div>
                </div>

                {/* status buttons */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {STATUS.map((st) => {
                    const active = r.status === st.key;
                    return (
                      <button key={st.key} onClick={() => setStatus(r.employeeId, active ? null : st.key)}
                        title={st.title}
                        style={{
                          flex: 1, minWidth: 36,
                          height: 34,
                          border: `1.5px solid ${active ? st.dot : '#e2e8f0'}`,
                          borderRadius: 8,
                          background: active ? st.bg : '#f8fafc',
                          color: active ? st.color : '#94a3b8',
                          fontWeight: active ? 800 : 600,
                          fontSize: 12,
                          cursor: 'pointer',
                          transition: 'all .12s',
                        }}>
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* hidden file input */}
      <input ref={fileRef} type="file" accept=".xlsx,.xls" hidden onChange={onImportFile} />

      {/* Import modal — portal so fixed overlay works */}
      {importModal && typeof document !== 'undefined' && createPortal(
        <div className="overlay" onMouseDown={(e) => {
          if (e.target === e.currentTarget && importModal.state !== 'loading') setImportModal(null);
        }}>
          <div className="modal" style={{ maxWidth: 420 }}>

            {/* ── idle: pick month + upload ── */}
            {importModal.state === 'idle' && (<>
              <div className="modal-head"><h3>Import Monthly Attendance</h3></div>
              <p style={{ margin: '0 0 14px', color: 'var(--muted)', lineHeight: 1.6, fontSize: 13 }}>
                Excel format: <b>Name column</b> + day columns <b>1–31</b>.<br />
                Values: <b>P</b> Present · <b>A</b> Absent · <b>L</b> Leave · <b>H / HD</b> Half Day · <b>HO</b> Holiday · <b>EW</b> Extra Work
              </p>
              <label style={{ display: 'grid', gap: 6, fontWeight: 500, color: '#334155', marginBottom: 4 }}>
                Month
                <input type="month" value={importModal.month}
                  onChange={(e) => e.target.value && setImportModal((m) => ({ ...m, month: e.target.value }))}
                  style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '9px 12px', fontSize: 14 }} />
              </label>
              <div className="modal-foot">
                <button className="btn" onClick={() => setImportModal(null)}>Cancel</button>
                <button className="btn primary" onClick={() => fileRef.current?.click()}>
                  <FileUp size={15} /> Choose File
                </button>
              </div>
            </>)}

            {/* ── loading ── */}
            {importModal.state === 'loading' && (
              <div style={{ textAlign: 'center', padding: '32px 20px' }}>
                <div className="import-excel" style={{ margin: '0 auto 20px' }}>
                  <div className="doc">
                    <div className="doc-row h" />
                    {[...Array(6)].map((_, i) => <div key={i} className="doc-row" style={{ width: `${60 + (i % 3) * 15}%` }} />)}
                  </div>
                  <div className="scan-line" />
                  <div className="corner" />
                </div>
                <div className="import-title">Importing attendance…</div>
                <div className="import-sub">Reading records and syncing sheet</div>
                <div className="import-dots"><span /><span /><span /></div>
              </div>
            )}

            {/* ── done ── */}
            {importModal.state === 'done' && (<>
              <div className="modal-head">
                <h3 style={{ color: 'var(--green)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 20 }}>✓</span> Import Complete
                </h3>
              </div>
              <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                Attendance has been <b style={{ color: 'var(--green)' }}>saved automatically</b>. No manual save needed.
              </p>
              <div style={{ display: 'grid', gap: 10, marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: '#f0fdf4', borderRadius: 10, border: '1px solid #bbf7d0' }}>
                  <span style={{ color: '#166534', fontWeight: 500 }}>Records imported</span>
                  <b style={{ color: '#15803d' }}>{importModal.result.total}</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: '#f0fdf4', borderRadius: 10, border: '1px solid #bbf7d0' }}>
                  <span style={{ color: '#166534', fontWeight: 500 }}>Employees synced</span>
                  <b style={{ color: '#15803d' }}>{importModal.result.employees}</b>
                </div>
              </div>
              {importModal.result.warnings?.length > 0 && (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 14px', marginBottom: 16 }}>
                  <div style={{ fontWeight: 600, color: '#92400e', marginBottom: 6, fontSize: 13 }}>⚠ {importModal.result.warnings.length} warning(s)</div>
                  <div style={{ display: 'grid', gap: 4, maxHeight: 120, overflowY: 'auto' }}>
                    {importModal.result.warnings.map((w, i) => (
                      <div key={i} style={{ fontSize: 12, color: '#78350f' }}>{w}</div>
                    ))}
                  </div>
                </div>
              )}
              <div className="modal-foot">
                <button className="btn primary" onClick={() => setImportModal(null)}>Done</button>
              </div>
            </>)}

            {/* ── error ── */}
            {importModal.state === 'error' && (<>
              <div className="modal-head">
                <h3 style={{ color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 20 }}>✕</span> Import Failed
                </h3>
              </div>
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '12px 14px', marginBottom: 16, color: '#991b1b', fontSize: 13, lineHeight: 1.5 }}>
                {importModal.error}
              </div>
              <div className="modal-foot">
                <button className="btn" onClick={() => setImportModal(null)}>Close</button>
                <button className="btn primary" onClick={() => {
                  setImportModal((m) => ({ ...m, state: 'idle' }));
                }}>Try Again</button>
              </div>
            </>)}

          </div>
        </div>
      , document.body)}
    </>
  );
}
