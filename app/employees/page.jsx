'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, FileUp, History, MoreVertical, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import DeptBadge from '@/components/ui/DeptBadge';
import EmployeeModal from '@/components/modals/EmployeeModal';
import Select from '@/components/ui/Select';
import { api } from '@/lib/api';
import { parseExcel } from '@/lib/utils/parseExcel';
import { COMPANIES, getDepts } from '@/lib/utils/constants';
import { fmtDate, inr } from '@/lib/utils/format';

function EmpCard({ e, onEdit, onDelete, delay = 0 }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const initials = e.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const color = '#111';

  useEffect(() => {
    if (!open) return;
    const handler = (ev) => { if (ref.current && !ref.current.contains(ev.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div className="emp-card" style={{ animationDelay: `${delay}ms` }}>
      <div className="emp-card-menu" ref={ref}>
        <button className={`emp-card-dots${open ? ' open' : ''}`} onClick={() => setOpen((o) => !o)}>
          <MoreVertical size={16} />
        </button>
        {open && (
          <div className="emp-card-dropdown">
            <Link href={`/employees/${e.id}`} className="emp-dd-item" onClick={() => setOpen(false)}>
              <History size={14} /> Salary history
            </Link>
            <Link href={`/attendance/${e.id}`} className="emp-dd-item" onClick={() => setOpen(false)}>
              <CalendarDays size={14} /> Attendance
            </Link>
            <button className="emp-dd-item" onClick={() => { setOpen(false); onEdit(e); }}>
              <Pencil size={14} /> Edit
            </button>
            <button className="emp-dd-item danger" onClick={() => { setOpen(false); onDelete(e); }}>
              <Trash2 size={14} /> Delete
            </button>
          </div>
        )}
      </div>

      <div className="emp-card-avatar" style={{ background: color }}>{initials}</div>

      <Link href={`/employees/${e.id}`} className="emp-card-name">{e.name}</Link>
      <div className="emp-card-role">{e.designation || <span className="muted">&mdash;</span>}</div>
      <DeptBadge dept={e.dept} />

      <div className="emp-card-stats">
        <div className="emp-card-stat">
          <span className="emp-card-stat-val mono">{inr(e.ctc)}</span>
          <span className="emp-card-stat-lbl">CTC</span>
        </div>
        <div className="emp-card-stat">
          <span className="emp-card-stat-val">{e.place || '—'}</span>
          <span className="emp-card-stat-lbl">Place</span>
        </div>
        <div className="emp-card-stat">
          <span className="emp-card-stat-val">{fmtDate(e.doj) || '—'}</span>
          <span className="emp-card-stat-lbl">DOJ</span>
        </div>
      </div>
    </div>
  );
}

export default function EmployeesPage() {
  const { version, refresh, toast, confirm } = useApp();
  const [emps, setEmps] = useState(null);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [company, setCompany] = useState('');
  const [modal, setModal] = useState(null);
  const fileRef = useRef(null);
  const [importing, setImporting] = useState(false);
  const [importErrors, setImportErrors] = useState(null);

  async function importExcel(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const { rows, warnings } = await parseExcel(file);
      if (!rows.length) { toast('No employee rows found in the file', 'error'); return; }
      let created = 0, updated = 0;
      const errors = [];
      const current = await api.listEmployees();
      for (const p of rows) {
        try {
          const existing = current.find((x) => x.name.trim().toLowerCase() === p.name.toLowerCase());
          const data = { name: p.name, designation: p.designation, dept: p.dept, place: p.place, ctc: p.ctc ?? 0, doj: p.doj, bankName: p.bankName, accountNo: p.accountNo, ifsc: p.ifsc, remark: p.remark ?? '' };
          if (existing) { await api.updateEmployee(existing.id, data); updated++; }
          else { await api.createEmployee(data); created++; }
        } catch (rowErr) { errors.push({ name: p.name, message: rowErr.message }); }
      }
      load();
      setImportErrors({ errors, warnings, created, updated, total: rows.length });
    } catch (ex) {
      setImportErrors({ errors: [{ name: 'File', message: ex.message }], warnings: [], created: 0, updated: 0, total: 0 });
    } finally { setImporting(false); }
  }

  const load = useCallback(async () => {
    try { setEmps(await api.listEmployees()); } catch (e) { toast(e.message, 'error'); setEmps([]); }
  }, [toast]);
  useEffect(() => { load(); }, [load, version]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (emps || []).filter((e) =>
      (!dept || e.dept === dept) &&
      (!company || e.company === company) &&
      (!s || [e.name, e.designation, e.place, e.company].some((v) => String(v || '').toLowerCase().includes(s))));
  }, [emps, q, dept, company]);

  async function remove(e) {
    const ok = await confirm({ title: 'Delete employee', message: `Delete ${e.name} and all their attendance records? This cannot be undone.`, variant: 'delete', okLabel: 'Delete' });
    if (!ok) return;
    try { await api.deleteEmployee(e.id); toast(`${e.name} deleted`); refresh(); } catch (ex) { toast(ex.message, 'error'); }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Employee master</div>
          <h1 className="h1">Employees</h1>
          <p className="sub">{emps ? `${emps.length} employee${emps.length === 1 ? '' : 's'} on record` : 'Loading\u2026'}</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn" onClick={() => fileRef.current?.click()} disabled={importing}>
            <FileUp size={16} /> {importing ? 'Importing\u2026' : 'Import Excel'}
          </button>
          <button className="btn primary" onClick={() => setModal('new')}><Plus size={16} /> Add employee</button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" hidden onChange={importExcel} />
        </div>
      </div>

      {importing && (
        <div className="overlay">
          <div className="import-modal">
            <div className="import-excel">
              <div className="doc"><div className="doc-row h" />{[...Array(7)].map((_, i) => <div key={i} className="doc-row" style={{ width: `${65 + (i % 3) * 15}%` }} />)}</div>
              <div className="scan-line" /><div className="corner" />
            </div>
            <div className="import-title">Importing employees\u2026</div>
            <div className="import-sub">Reading employee data from Excel</div>
            <div className="import-dots"><span /><span /><span /></div>
          </div>
        </div>
      )}

      {importErrors && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setImportErrors(null)}>
          <div className="modal" style={{ maxWidth: 480 }}>
            <div className="modal-head">
              <h3>{importErrors.errors.length ? <span style={{ color: 'var(--red)' }}>Import completed with errors</span> : <span style={{ color: 'var(--green)' }}>Import successful</span>}</h3>
            </div>
            <div style={{ display: 'flex', gap: 16, marginBottom: 14, fontSize: 13 }}>
              <span style={{ color: 'var(--green)', fontWeight: 600 }}>\u2713 {importErrors.created} created</span>
              <span style={{ color: 'var(--blue)', fontWeight: 600 }}>\u21bb {importErrors.updated} updated</span>
              {importErrors.errors.length > 0 && <span style={{ color: 'var(--red)', fontWeight: 600 }}>\u2717 {importErrors.errors.length} failed</span>}
            </div>
            {importErrors.errors.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, color: 'var(--red)' }}>Errors</div>
                <div style={{ display: 'grid', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
                  {importErrors.errors.map((err, i) => (
                    <div key={i} style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: '7px 12px', fontSize: 13 }}>
                      <span style={{ fontWeight: 600, color: '#dc2626' }}>{err.name}</span>
                      <span style={{ color: '#7f1d1d', marginLeft: 8 }}>{err.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {importErrors.warnings?.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, color: '#d97706' }}>Warnings</div>
                <div style={{ display: 'grid', gap: 6, maxHeight: 140, overflowY: 'auto' }}>
                  {importErrors.warnings.map((w, i) => (
                    <div key={i} style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: '7px 12px', fontSize: 13, color: '#92400e' }}>{w}</div>
                  ))}
                </div>
              </div>
            )}
            <div className="modal-foot"><button className="btn primary" onClick={() => setImportErrors(null)}>Done</button></div>
          </div>
        </div>
      )}

      <div className="filters">
        <label className="search"><Search size={16} /><input placeholder="Search employees" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <Select value={dept} onChange={setDept} className="w-dept">
          <option value="">All departments</option>
          {getDepts().map((d) => <option key={d}>{d}</option>)}
        </Select>
        <Select value={company} onChange={setCompany} className="w-dept">
          <option value="">All companies</option>
          {COMPANIES.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <span className="muted small" style={{ marginLeft: 'auto' }}>{shown.length} employee{shown.length !== 1 ? 's' : ''}</span>
      </div>

      {!emps && <div className="empty-card">Loading\u2026</div>}
      {emps && !shown.length && <div className="empty-card">{emps.length ? 'No employees match your search.' : 'No employees yet. Click \u201cAdd employee\u201d or import an Excel file.'}</div>}

      <div className="emp-grid">
        {shown.map((e, i) => (
          <EmpCard key={e.id} e={e} onEdit={setModal} onDelete={remove} delay={i * 40} />
        ))}
      </div>

      {modal && (
        <EmployeeModal
          key={modal === 'new' ? 'new' : modal.id}
          employee={modal === 'new' ? null : modal}
          onClose={() => setModal(null)}
          onSaved={(e, isNew) => {
            setModal(null);
            toast(isNew ? `Added ${e.name}` : `Updated ${e.name}`);
            setEmps((prev) => isNew
              ? [...(prev || []), e].sort((a, b) => a.name.localeCompare(b.name))
              : (prev || []).map((x) => x.id === e.id ? e : x)
            );
          }}
        />
      )}
    </>
  );
}
