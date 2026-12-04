'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, FileUp, History, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import DeptBadge from '@/components/ui/DeptBadge';
import EmployeeModal from '@/components/modals/EmployeeModal';
import Select from '@/components/ui/Select';
import { api } from '@/lib/api';
import { parseExcel } from '@/lib/utils/parseExcel';
import { COMPANIES, getDepts } from '@/lib/utils/constants';
import { fmtDate, inr } from '@/lib/utils/format';

export default function EmployeesPage() {
  const { version, refresh, toast, confirm } = useApp();
  const [emps, setEmps] = useState(null);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [company, setCompany] = useState('');
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const fileRef = useRef(null);
  const [importing, setImporting] = useState(false);
  const [importCompany, setImportCompany] = useState(null);
  const [importErrors, setImportErrors] = useState(null); // null | { errors[], warnings[], created, updated }
  const pendingCompany = useRef('');

  function openImportPicker() { setImportCompany(''); }

  function onCompanyConfirm(co) {
    pendingCompany.current = co;
    setImportCompany(null);
    fileRef.current?.click();
  }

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
      const co = pendingCompany.current;
      for (const p of rows) {
        try {
          const existing = current.find((x) => x.name.trim().toLowerCase() === p.name.toLowerCase());
          const data = { name: p.name, designation: p.designation, dept: p.dept, place: p.place, ctc: p.ctc ?? 0, doj: p.doj, bankName: p.bankName, accountNo: p.accountNo, ifsc: p.ifsc, company: co };
          if (existing) { await api.updateEmployee(existing.id, data); updated++; }
          else { await api.createEmployee(data); created++; }
        } catch (rowErr) {
          errors.push({ name: p.name, message: rowErr.message });
        }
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
    setSelected(new Set());
    const s = q.trim().toLowerCase();
    return (emps || []).filter((e) =>
      (!dept || e.dept === dept) &&
      (!company || e.company === company) &&
      (!s || [e.name, e.designation, e.place, e.company].some((v) => String(v || '').toLowerCase().includes(s))));
  }, [emps, q, dept, company]);

  async function remove(e) {
    const ok = await confirm({
      title: 'Delete employee',
      message: `Delete ${e.name} and all their attendance records? This cannot be undone.`,
      variant: 'delete',
      okLabel: 'Delete',
    });
    if (!ok) return;
    try { await api.deleteEmployee(e.id); toast(`${e.name} deleted`); refresh(); } catch (ex) { toast(ex.message, 'error'); }
  }

  async function removeSelected() {
    const ids = [...selected];
    const ok = await confirm({
      title: `Delete ${ids.length} employee${ids.length > 1 ? 's' : ''}`,
      message: `Delete ${ids.length} employee${ids.length > 1 ? 's' : ''} and all their attendance records? This cannot be undone.`,
      variant: 'delete',
      okLabel: 'Delete',
    });
    if (!ok) return;
    let failed = 0;
    for (const id of ids) {
      try { await api.deleteEmployee(id); } catch { failed++; }
    }
    setSelected(new Set());
    if (failed) toast(`${failed} deletion${failed > 1 ? 's' : ''} failed`, 'error');
    else toast(`${ids.length} employee${ids.length > 1 ? 's' : ''} deleted`);
    refresh();
  }

  function toggleSelect(id) {
    setSelected((prev) => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  }

  function toggleAll() {
    setSelected((prev) => prev.size === shown.length ? new Set() : new Set(shown.map((e) => e.id)));
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Employee master</div>
          <h1 className="h1">Employees</h1>
          <p className="sub">{emps ? `${emps.length} employee${emps.length === 1 ? '' : 's'} on record` : 'Loading…'}</p>
        </div>
        {selected.size > 0 && (
          <button className="btn danger" onClick={removeSelected}>
            <Trash2 size={16} /> Delete {selected.size} selected
          </button>
        )}
        <button className="btn" onClick={openImportPicker} disabled={importing}>
            <FileUp size={16} /> {importing ? 'Importing…' : 'Import Excel'}
          </button>
          <button className="btn primary" onClick={() => setModal('new')}><Plus size={16} /> Add employee</button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" hidden onChange={importExcel} />
      </div>

      {importing && (
        <div className="overlay">
          <div className="import-modal">
            <div className="import-excel">
              <div className="doc">
                <div className="doc-row h" />
                {[...Array(7)].map((_, i) => <div key={i} className="doc-row" style={{ width: `${65 + (i % 3) * 15}%` }} />)}
              </div>
              <div className="scan-line" />
              <div className="corner" />
            </div>
            <div className="import-title">Importing employees…</div>
            <div className="import-sub">Reading employee data from Excel</div>
            <div className="import-dots"><span /><span /><span /></div>
          </div>
        </div>
      )}
      {importErrors && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setImportErrors(null)}>
          <div className="modal" style={{ maxWidth: 480 }}>
            <div className="modal-head">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {importErrors.errors.length ? <span style={{ color: 'var(--red)' }}>Import completed with errors</span> : <span style={{ color: 'var(--green)' }}>Import successful</span>}
              </h3>
            </div>
            <div style={{ display: 'flex', gap: 16, marginBottom: 14, fontSize: 13 }}>
              <span style={{ color: 'var(--green)', fontWeight: 600 }}>✓ {importErrors.created} created</span>
              <span style={{ color: 'var(--blue)', fontWeight: 600 }}>↻ {importErrors.updated} updated</span>
              {importErrors.errors.length > 0 && <span style={{ color: 'var(--red)', fontWeight: 600 }}>✗ {importErrors.errors.length} failed</span>}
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
            {importErrors.warnings.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, color: '#d97706' }}>Warnings</div>
                <div style={{ display: 'grid', gap: 6, maxHeight: 140, overflowY: 'auto' }}>
                  {importErrors.warnings.map((w, i) => (
                    <div key={i} style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: '7px 12px', fontSize: 13, color: '#92400e' }}>{w}</div>
                  ))}
                </div>
              </div>
            )}
            <div className="modal-foot">
              <button className="btn primary" onClick={() => setImportErrors(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
      {importCompany !== null && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setImportCompany(null)}>
          <div className="modal" style={{ maxWidth: 340 }}>
            <div className="modal-head"><h3>Select Company</h3></div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'grid', gap: 6, fontWeight: 500, color: '#334155' }}>
                Company
                <select value={importCompany} onChange={(e) => setImportCompany(e.target.value)}
                  style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '9px 12px', background: '#fff', fontSize: 14 }}>
                  <option value="">— Select company —</option>
                  {COMPANIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => setImportCompany(null)}>Cancel</button>
              <button className="btn primary" disabled={!importCompany} onClick={() => onCompanyConfirm(importCompany)}>
                <FileUp size={15} /> Choose File
              </button>
            </div>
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
      </div>

      <div className="table-card">
        <div className="table-scroll">
        <table className="sheet emp-table">
          <thead>
            <tr>
              <th style={{ width: 36, textAlign: 'center' }}>
                <input type="checkbox" checked={shown.length > 0 && selected.size === shown.length} onChange={toggleAll} />
              </th>
              <th className="l">Sr.</th><th className="l">Name</th><th className="l">Company</th><th className="l">Designation</th><th className="l">Dept.</th>
              <th className="l">Place</th><th>CTC/Month</th><th className="l doj">DOJ</th><th className="l">Bank</th><th className="l">Account No.</th><th className="l">IFSC</th><th />
            </tr>
          </thead>
          <tbody>
            {shown.map((e, i) => (
              <tr key={e.id} style={selected.has(e.id) ? { background: 'var(--blue-soft, #eff6ff)' } : {}}>
                <td style={{ textAlign: 'center' }}>
                  <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggleSelect(e.id)} />
                </td>
                <td className="l sr">{i + 1}</td>
                <td className="l"><Link href={`/employees/${e.id}`} className="nm link">{e.name}</Link></td>
                <td className="l place">{e.company || <span className="muted">—</span>}</td>
                <td className="l place">{e.designation}</td>
                <td className="l"><DeptBadge dept={e.dept} /></td>
                <td className="l place">{e.place}</td>
                <td className="num mono">{inr(e.ctc)}</td>
                <td className="l place doj">{fmtDate(e.doj)}</td>
                <td className="l place">{e.bankName || <span className="muted">—</span>}</td>
                <td className="l mono">{e.accountNo || <span className="muted">—</span>}</td>
                <td className="l mono">{e.ifsc || <span className="muted">—</span>}</td>
                <td className="del">
                  <Link href={`/employees/${e.id}`} className="icon-btn dark" title="Salary history" aria-label={`Salary history of ${e.name}`}><History size={17} /></Link>
                  <Link href={`/attendance/${e.id}`} className="icon-btn dark" title="Attendance calendar" aria-label={`Attendance calendar of ${e.name}`}><CalendarDays size={16} /></Link>
                  <button className="icon-btn dark" title="Edit" onClick={() => setModal(e)} aria-label={`Edit ${e.name}`}><Pencil size={16} /></button>
                  <button className="icon-btn dark" title="Delete" onClick={() => remove(e)} aria-label={`Delete ${e.name}`}><Trash2 size={16} /></button>
                </td>
              </tr>
            ))}
            {emps && !shown.length && <tr><td colSpan={13} className="empty">{emps.length ? 'No employees match your search.' : 'No employees yet. Click “Add employee” or import an Excel file.'}</td></tr>}
            {!emps && <tr><td colSpan={13} className="empty">Loading…</td></tr>}
          </tbody>
        </table>
        </div>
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
