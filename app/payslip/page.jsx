'use client';
import { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { Printer, X, FileText, Search, Zap, Pencil, Trash2, Save, CheckCircle2, User, Eye, PlusCircle } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import { api } from '@/lib/api';
import { monthLabel } from '@/lib/utils/format';
import { COMPANIES, getDepts } from '@/lib/utils/constants';

const COMPANY = 'M/S Madhwendra Kumar Singh';
const ADDRESS  = 'HIG-162B, Sidharth Enclave, Taramandal Gorakhpur — 273001, Uttar Pradesh India';

// stable formatter — created once, not per render
const INR_FMT = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inr2 = (n) => `₹${INR_FMT.format(Number(n) || 0)}`;

// pure — no side effects, safe to call anywhere
function workingDaysInMonth(monthStr) {
  if (!monthStr) return 26;
  const [y, m] = monthStr.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function calcSalary(ctc, workingDays, leaveDays = 0, absentDays = 0, ew = 0) {
  const gross      = Number(ctc) || 0;
  const basic      = Math.round(gross * 0.40);
  const hra        = Math.round(gross * 0.20);
  const conveyance = Math.round(gross * 0.10);
  const special    = Math.max(0, gross - basic - hra - conveyance);
  const pf         = 0;
  const perDay     = gross / 30;
  const leaveDeduction  = Math.round((Number(leaveDays) || 0) * perDay + (Number(absentDays) || 0) * perDay * 1.5);
  const ewPay           = Math.round((Number(ew) || 0) * perDay);
  const grossEarnings   = basic + hra + conveyance + special + ewPay;
  const totalDeductions = leaveDeduction;
  const netPay          = Math.max(0, grossEarnings - totalDeductions);
  return { basic, hra, conveyance, special, pf, leaveDeduction, ewPay, grossEarnings, totalDeductions, netPay };
}

// derive full form state from inputs — called once per keystroke, not twice
function deriveForm(prev, patch, workingDays) {
  const next = { ...prev, ...patch };
  const c    = calcSalary(next.ctc, workingDays, next.leaveDays, next.absentDays, next.ew);
  const customFields     = next.customFields || [];
  const customEarnings   = customFields.filter((f) => f.type === 'earning').reduce((s, f) => s + (Number(f.amount) || 0), 0);
  const customDeductions = customFields.filter((f) => f.type === 'deduction').reduce((s, f) => s + (Number(f.amount) || 0), 0);
  const grossEarnings    = c.grossEarnings + customEarnings;
  const totalDeductions  = c.totalDeductions + (Number(next.incomeTax) || 0) + customDeductions;
  return {
    ...next, ...c, grossEarnings, totalDeductions,
    netPay:   Math.max(0, grossEarnings - totalDeductions),
    paidDays: workingDays - (Number(next.leaveDays) || 0) - (Number(next.absentDays) || 0),
  };
}

function toWords(n) {
  const a = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const b = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  const chunk = (num) => {
    if (num === 0) return '';
    if (num < 20) return a[num] + ' ';
    if (num < 100) return b[Math.floor(num/10)] + (num%10 ? ' '+a[num%10] : '') + ' ';
    return a[Math.floor(num/100)] + ' Hundred ' + chunk(num%100);
  };
  n = Math.round(n);
  if (n === 0) return 'Zero';
  let res = '';
  if (n >= 10000000) { res += chunk(Math.floor(n/10000000)) + 'Crore ';    n %= 10000000; }
  if (n >= 100000)   { res += chunk(Math.floor(n/100000))   + 'Lakh ';     n %= 100000;   }
  if (n >= 1000)     { res += chunk(Math.floor(n/1000))     + 'Thousand '; n %= 1000;     }
  res += chunk(n);
  return 'Indian Rupee ' + res.trim() + ' Only';
}

// ─── Memoized primitives ──────────────────────────────────────────────────────
const Detail = memo(function Detail({ label, value }) {
  return (
    <div style={{ display:'flex', alignItems:'flex-start', fontSize:13, lineHeight:'24px' }}>
      <span style={{ width:150, flexShrink:0, color:'#777' }}>{label}</span>
      <span style={{ marginRight:6, color:'#777' }}>:</span>
      <span style={{ fontWeight:600, color:'#252525' }}>{value}</span>
    </div>
  );
});

const SalaryRow = memo(function SalaryRow({ label, amount, bold }) {
  return (
    <div style={{ display:'flex', minHeight:34, alignItems:'center', justifyContent:'space-between', gap:12, fontSize:12 }}>
      <span style={{ fontWeight:bold?700:500, color:bold?'#454545':'#292929' }}>{label}</span>
      <span style={{ fontWeight:bold?700:600, color:bold?'#333':'#222' }}>{inr2(amount)}</span>
    </div>
  );
});

const CalcBadge = memo(function CalcBadge({ label, value }) {
  return (
    <div style={{ fontSize:12, background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:6, padding:'4px 10px', color:'#166534' }}>
      <span style={{ color:'#555' }}>{label}: </span><strong>{inr2(value)}</strong>
    </div>
  );
});

function NumInput({ label, value, onChange }) {
  return (
    <label style={{ display:'flex', flexDirection:'column', gap:4, fontSize:13 }}>
      <span style={{ color:'#555', fontWeight:500 }}>{label}</span>
      <input type="number" value={value} onChange={onChange}
        className="ps-override-input" style={{ width:'100%', padding:'7px 10px', fontSize:13 }} />
    </label>
  );
}

function SectionLabel({ children }) {
  return <div style={{ fontSize:11, fontWeight:700, color:'#94a3b8', letterSpacing:1, marginBottom:10 }}>{children}</div>;
}

// ─── A4 Preview ───────────────────────────────────────────────────────────────
const PayslipPreview = memo(function PayslipPreview({ data, month, onBack, onClose, onSave, saving }) {
  const payDate = useMemo(() => {
    const t = new Date();
    return `${String(t.getDate()).padStart(2,'0')}/${String(t.getMonth()+1).padStart(2,'0')}/${t.getFullYear()}`;
  }, []);

  // recompute from components in case saved record has stale/zero totals
  const ewPay = useMemo(() => {
    if (data.ewPay != null) return Number(data.ewPay);
    return Math.round((Number(data.ew)||0) * (Number(data.ctc)||0) / 30);
  }, [data.ewPay, data.ctc, data.ew]);

  const grossEarnings = useMemo(() => {
    const base = (Number(data.basic)||0) + (Number(data.hra)||0) + (Number(data.conveyance)||0) + (Number(data.special)||0);
    const custom = (data.customFields||[]).filter((f) => f.type==='earning').reduce((s, f) => s + (Number(f.amount)||0), 0);
    return base + custom + ewPay;
  }, [data.basic, data.hra, data.conveyance, data.special, data.customFields, ewPay]);

  const totalDeductions = useMemo(() => {
    const base = (Number(data.leaveDeduction)||0) + (Number(data.incomeTax)||0);
    const custom = (data.customFields||[]).filter((f) => f.type==='deduction').reduce((s, f) => s + (Number(f.amount)||0), 0);
    return base + custom;
  }, [data.leaveDeduction, data.incomeTax, data.customFields]);

  const netPay = useMemo(() => Math.max(0, grossEarnings - totalDeductions), [grossEarnings, totalDeductions]);

  const earnings = useMemo(() => [
    { label:'Basic',                amount: Number(data.basic)||0 },
    { label:'House Rent Allowance', amount: Number(data.hra)||0 },
    { label:'Conveyance Allowance', amount: Number(data.conveyance)||0 },
    { label:'Special Allowance',    amount: Number(data.special)||0 },
    ...((Number(data.ew)||0) > 0 ? [{ label:'Extra Work Pay', amount: ewPay }] : []),
    ...(data.customFields||[]).filter((f) => f.type==='earning' && f.label).map((f) => ({ label: f.label, amount: Number(f.amount)||0 })),
  ], [data.basic, data.hra, data.conveyance, data.special, data.customFields, data.ew, ewPay]);

  const deductions = useMemo(() => [
    { label:'Leave Deduction', amount: Number(data.leaveDeduction)||0 },
    { label:'Income Tax',      amount: Number(data.incomeTax)||0 },
    ...(data.customFields||[]).filter((f) => f.type==='deduction' && f.label).map((f) => ({ label: f.label, amount: Number(f.amount)||0 })),
  ], [data.leaveDeduction, data.incomeTax, data.customFields]);

  const maxRows = Math.max(earnings.length, deductions.length);

  return (
    <div className="overlay" style={{ alignItems:'flex-start', overflowY:'auto', padding:'24px 16px' }}>
      <div style={{ background:'#fff', borderRadius:16, width:'100%', maxWidth:780, boxShadow:'0 20px 50px #0f172a33', overflow:'hidden' }}>
        <div className="ps-toolbar">
          <div style={{ display:'flex', gap:8 }}>
            <button className="btn" onClick={onBack} style={{ fontSize:12, padding:'6px 14px' }}>← Edit</button>
            {onSave && (
              <button className="btn" onClick={onSave} disabled={saving} style={{ fontSize:12, padding:'6px 14px', display:'flex', alignItems:'center', gap:6 }}>
                <Save size={13} /> {saving ? 'Saving…' : 'Save'}
              </button>
            )}
            <button className="btn primary" onClick={() => window.print()} style={{ gap:6 }}>
              <Printer size={15} /> Print / Download
            </button>
          </div>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="ps-a4">
          <header className="ps-header">
            <div style={{ minWidth:0, display:'flex', alignItems:'center', gap:12 }}>
              <img
                src="/assets/Logo.jpg"
                alt="MKS Logo"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                style={{ height:52, width:'auto', objectFit:'contain', flexShrink:0 }}
              />
              <div>
                <h1 style={{ fontSize:19, fontWeight:700, margin:0, lineHeight:1.2 }}>{COMPANY}</h1>
                <p style={{ margin:'4px 0 0', fontSize:12, color:'#555', lineHeight:'17px', maxWidth:410 }}>{ADDRESS}</p>
              </div>
            </div>
            <div style={{ flexShrink:0, textAlign:'right' }}>
              <p style={{ fontSize:12, color:'#777', margin:0 }}>Payslip For the Month</p>
              <h2 style={{ fontSize:16, fontWeight:700, margin:'4px 0 0' }}>{monthLabel(month)}</h2>
            </div>
          </header>

          <section className="ps-summary-section">
            <div>
              <div className="ps-section-label">EMPLOYEE SUMMARY</div>
              <div style={{ display:'grid', gap:4 }}>
                <Detail label="Employee Name" value={data.name} />
                <Detail label="Pay Period"    value={monthLabel(month)} />
                <Detail label="Pay Date"      value={payDate} />
              </div>
            </div>
            <div className="ps-net-card">
              <div style={{ background:'#ecfaf2', padding:'16px 20px' }}>
                <div style={{ borderLeft:'3px solid #65c987', paddingLeft:12 }}>
                  <p style={{ fontSize:25, fontWeight:500, margin:0, lineHeight:1.2 }}>{inr2(netPay)}</p>
                  <p style={{ fontSize:12, color:'#777', margin:'4px 0 0' }}>Total Net Pay</p>
                </div>
              </div>
              <div style={{ padding:'12px 20px', display:'grid', gap:8 }}>
                <Detail label="Paid Days"   value={data.paidDays  || '—'} />
                <Detail label="Leave Days"  value={data.leaveDays  || 0} />
                <Detail label="Absent Days" value={data.absentDays || 0} />
              </div>
            </div>
          </section>

          <section style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'4px 20px', padding:'12px 12px' }}>
            <Detail label="Designation" value={data.designation || '—'} />
            <Detail label="Leave Days"  value={data.leaveDays   || 0} />
            <Detail label="Extra Work"  value={data.ew          || 0} />
            <Detail label="Absent Days" value={data.absentDays  || 0} />
            <div />
            <Detail label="Location"    value={data.place       || '—'} />
          </section>

          <section style={{ border:'1px solid #d9d9df', borderRadius:12, overflow:'hidden' }}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:28, padding:'12px 16px 0' }}>
              <div>
                <div className="ps-ed-head"><span>EARNINGS</span><span>AMOUNT</span></div>
                {earnings.map((item) => <SalaryRow key={item.label} label={item.label} amount={item.amount} />)}
              </div>
              <div>
                <div className="ps-ed-head"><span>DEDUCTIONS</span><span>AMOUNT</span></div>
                {deductions.map((item) => <SalaryRow key={item.label} label={item.label} amount={item.amount} />)}
                {Array.from({ length: maxRows - deductions.length }).map((_, i) => <div key={i} style={{ minHeight:34 }} />)}
              </div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:28, background:'#f5f5f7', padding:'8px 16px', marginTop:4 }}>
              <SalaryRow label="Gross Earnings"   amount={grossEarnings}   bold />
              <SalaryRow label="Total Deductions" amount={totalDeductions} bold />
            </div>
          </section>

          <section style={{ marginTop:28, border:'1px solid #d5d5dc', borderRadius:12, overflow:'hidden', display:'grid', gridTemplateColumns:'1fr auto' }}>
            <div style={{ padding:'10px 16px' }}>
              <div style={{ fontSize:12, fontWeight:700 }}>TOTAL NET PAYABLE</div>
              <div style={{ fontSize:11, color:'#777' }}>Gross Earnings - Total Deductions</div>
            </div>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'flex-end', minWidth:110, background:'#ecfaf2', padding:'12px 20px' }}>
              <span style={{ fontSize:14, fontWeight:700 }}>{inr2(netPay)}</span>
            </div>
          </section>

          <section style={{ marginTop:24, textAlign:'right', fontSize:12 }}>
            <span style={{ color:'#777' }}>Amount In Words : </span>
            <span style={{ fontWeight:600 }}>{toWords(netPay)}</span>
          </section>

          <section style={{ marginTop:16, borderTop:'1px solid #d5d5d5', padding:'28px 0', textAlign:'center' }}>
            <p style={{ fontSize:10, color:'#888', margin:0 }}>-- This is a system-generated document. --</p>
          </section>

          <footer style={{ marginTop:40, display:'flex', justifyContent:'center', gap:10, fontSize:11, color:'#666' }}>
            <span style={{ fontWeight:600 }}>Powered by</span>
            <span style={{ fontWeight:700, color:'#555' }}>PayrollDesk</span>
          </footer>
        </div>
      </div>
    </div>
  );
});

// ─── Employee search — fetches once, stable across re-renders ─────────────────
function EmployeeSearch({ onSelect }) {
  const [employees, setEmployees] = useState([]);
  const [query, setQuery]         = useState('');
  const [open, setOpen]           = useState(false);
  const ref = useRef(null);

  useEffect(() => { api.listEmployees().then(setEmployees).catch(() => {}); }, []);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const filtered = useMemo(
    () => employees.filter((e) => e.name?.toLowerCase().includes(query.toLowerCase())),
    [employees, query]
  );

  const handleChange = useCallback((e) => {
    setQuery(e.target.value);
    onSelect({ name: e.target.value });
    setOpen(true);
  }, [onSelect]);

  return (
    <div ref={ref} style={{ position:'relative' }}>
      <label style={{ display:'flex', flexDirection:'column', gap:4, fontSize:13 }}>
        <span style={{ color:'#555', fontWeight:500 }}>Employee Name</span>
        <input type="text" value={query} placeholder="Search from list or type manually…"
          className="ps-override-input" style={{ width:'100%', padding:'7px 10px', fontSize:13 }}
          onChange={handleChange} onFocus={() => setOpen(true)} />
      </label>
      {open && filtered.length > 0 && (
        <div style={{ position:'absolute', top:'100%', left:0, right:0, background:'#fff', border:'1px solid #d1d5db', borderRadius:8, boxShadow:'0 8px 24px #0002', zIndex:50, maxHeight:200, overflowY:'auto', marginTop:2 }}>
          {filtered.map((emp) => (
            <div key={emp._id||emp.id} style={{ padding:'8px 12px', cursor:'pointer', fontSize:13, borderBottom:'1px solid #f3f4f6' }}
              onMouseDown={() => { setQuery(emp.name); onSelect(emp); setOpen(false); }}>
              <span style={{ fontWeight:600 }}>{emp.name}</span>
              {emp.designation && <span style={{ color:'#888', marginLeft:8, fontSize:12 }}>{emp.designation}</span>}
              {emp.dept && <span style={{ color:'#aaa', marginLeft:6, fontSize:12 }}>· {emp.dept}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Payslip form ─────────────────────────────────────────────────────────────
function PayslipForm({ month, initial, source, existingId, onSaved, onClose }) {
  const workingDays = useMemo(() => workingDaysInMonth(month), [month]);
  const [f, setF]             = useState(() => deriveForm({}, { ...initial, customFields: initial.customFields || [] }, workingDays));
  const [preview, setPreview] = useState(false);
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(!!existingId);
  const [newField, setNewField] = useState({ label:'', amount:'', type:'earning' });
  const [addingField, setAddingField] = useState(false);
  const idRef = useRef(existingId);

  const set = useCallback((key, val) => {
    setF((prev) => deriveForm(prev, { [key]: val }, workingDays));
    setSaved(false);
  }, [workingDays]);

  const addCustomField = useCallback(() => {
    if (!newField.label.trim() || !newField.amount) return;
    const field = { id: Date.now(), label: newField.label.trim(), amount: Number(newField.amount), type: newField.type };
    setF((prev) => deriveForm(prev, { customFields: [...(prev.customFields||[]), field] }, workingDays));
    setNewField({ label:'', amount:'', type:'earning' });
    setAddingField(false);
    setSaved(false);
  }, [newField, workingDays]);

  const removeCustomField = useCallback((id) => {
    setF((prev) => deriveForm(prev, { customFields: (prev.customFields||[]).filter((f) => f.id !== id) }, workingDays));
    setSaved(false);
  }, [workingDays]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const payload = { ...f, month, source };
      const result  = idRef.current
        ? await api.updatePayslip(idRef.current, payload)
        : await api.createPayslip(payload);
      if (!idRef.current) idRef.current = result.id;
      setSaved(true);
      onSaved?.(result);
    } catch (e) { alert('Save failed: ' + e.message); }
    finally { setSaving(false); }
  }, [f, month, source, onSaved]);

  const openPreview  = useCallback(() => setPreview(true),  []);
  const closePreview = useCallback(() => setPreview(false), []);

  // must be above early return — hooks cannot be conditional
  const c = useMemo(
    () => calcSalary(f.ctc, workingDays, f.leaveDays, f.absentDays, f.ew),
    [f.ctc, f.leaveDays, f.absentDays, f.ew, workingDays]
  );

  const handleEmpSelect = useCallback((emp) => {
    setF((p) => ({ ...p, name: emp.name||p.name, designation: emp.designation||p.designation, dept: emp.dept||p.dept, place: emp.place||p.place, company: emp.company||p.company }));
    setSaved(false);
  }, []);

  if (preview) return (
    <PayslipPreview data={f} month={month} onBack={closePreview} onClose={onClose} onSave={handleSave} saving={saving} />
  );

  return (
    <div className="overlay" style={{ alignItems:'flex-start', overflowY:'auto', padding:'24px 16px' }}>
      <div style={{ background:'#fff', borderRadius:16, width:'100%', maxWidth:620, boxShadow:'0 20px 50px #0f172a33', overflow:'hidden' }}>
        <div className="ps-toolbar">
          <span style={{ fontWeight:600, fontSize:14 }}>{idRef.current ? 'Edit Payslip' : 'New Payslip'} — {monthLabel(month)}</span>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div style={{ padding:'20px 24px 24px' }}>
          {source === 'manual' && (
            <>
              <EmployeeSearch onSelect={handleEmpSelect} />
              <div style={{ marginTop:16, marginBottom:10 }}><SectionLabel>EMPLOYEE DETAILS</SectionLabel></div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'10px 16px', marginBottom:20 }}>
                {[['Designation','designation'],['Department','dept'],['Location','place'],['Company','company']].map(([label,key]) => (
                  <label key={key} style={{ display:'flex', flexDirection:'column', gap:4, fontSize:13 }}>
                    <span style={{ color:'#555', fontWeight:500 }}>{label}</span>
                    <input type="text" value={f[key]||''} onChange={(e) => set(key, e.target.value)}
                      className="ps-override-input" style={{ width:'100%', padding:'7px 10px', fontSize:13 }} />
                  </label>
                ))}
              </div>
            </>
          )}

          <SectionLabel>{source === 'auto' ? 'ADJUST IF NEEDED' : 'SALARY & ATTENDANCE'}</SectionLabel>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'10px 16px', marginBottom:16 }}>
            {[['Full Salary (CTC)','ctc'],['Income Tax','incomeTax'],['Leave Days (×1)','leaveDays'],['Absent Days (×1.5)','absentDays']].map(([label,key]) => (
              <NumInput key={key} label={label} value={f[key]||0} onChange={(e) => set(key, e.target.value)} />
            ))}
          </div>

          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:6 }}>
            <SectionLabel>CUSTOM FIELDS</SectionLabel>
            {!addingField && (
              <button className="icon-btn" title="Add custom field" onClick={() => setAddingField(true)}
                style={{ width:26, height:26, color:'var(--blue,#2563eb)', marginBottom:10 }}>
                <PlusCircle size={16} />
              </button>
            )}
          </div>

          {(f.customFields||[]).length > 0 && (
            <div style={{ display:'grid', gap:4, marginBottom:10 }}>
              {f.customFields.map((cf) => (
                <div key={cf.id} style={{ display:'flex', alignItems:'center', gap:8, background: cf.type==='earning' ? '#f0fdf4' : '#fff1f2', border:`1px solid ${cf.type==='earning'?'#bbf7d0':'#fecdd3'}`, borderRadius:7, padding:'5px 10px', fontSize:12 }}>
                  <span style={{ flex:1, fontWeight:600, color:'#333' }}>{cf.label}</span>
                  <span style={{ color: cf.type==='earning' ? '#16a34a' : '#ef4444', fontWeight:600 }}>{cf.type==='earning'?'+':'-'}{inr2(cf.amount)}</span>
                  <span style={{ fontSize:10, color:'#888', background:'#fff', border:'1px solid #e5e7eb', borderRadius:4, padding:'1px 6px' }}>{cf.type}</span>
                  <button className="icon-btn" onClick={() => removeCustomField(cf.id)} style={{ width:22, height:22, color:'#ef4444' }}><X size={11} /></button>
                </div>
              ))}
            </div>
          )}

          {addingField && (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 100px 90px auto auto', gap:6, alignItems:'flex-end', marginBottom:12, background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:8, padding:'10px 12px' }}>
              <label style={{ display:'flex', flexDirection:'column', gap:3, fontSize:12 }}>
                <span style={{ color:'#555' }}>Label</span>
                <input className="ps-override-input" style={{ padding:'5px 8px', fontSize:12 }} placeholder="e.g. Bonus"
                  value={newField.label} onChange={(e) => setNewField((p) => ({ ...p, label: e.target.value }))} />
              </label>
              <label style={{ display:'flex', flexDirection:'column', gap:3, fontSize:12 }}>
                <span style={{ color:'#555' }}>Amount</span>
                <input type="number" className="ps-override-input" style={{ padding:'5px 8px', fontSize:12 }}
                  value={newField.amount} onChange={(e) => setNewField((p) => ({ ...p, amount: e.target.value }))} />
              </label>
              <label style={{ display:'flex', flexDirection:'column', gap:3, fontSize:12 }}>
                <span style={{ color:'#555' }}>Type</span>
                <select className="ps-override-input" style={{ padding:'5px 8px', fontSize:12 }}
                  value={newField.type} onChange={(e) => setNewField((p) => ({ ...p, type: e.target.value }))}>
                  <option value="earning">Earning</option>
                  <option value="deduction">Deduction</option>
                </select>
              </label>
              <button className="btn primary" style={{ padding:'5px 12px', fontSize:12, alignSelf:'flex-end' }} onClick={addCustomField}>Add</button>
              <button className="icon-btn" style={{ alignSelf:'flex-end', width:30, height:30 }} onClick={() => setAddingField(false)}><X size={13} /></button>
            </div>
          )}

          <SectionLabel>AUTO-CALCULATED</SectionLabel>
          <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:16 }}>
            <CalcBadge label="Basic (40%)"       value={c.basic} />
            <CalcBadge label="HRA (20%)"         value={c.hra} />
            <CalcBadge label="Conveyance (10%)"  value={c.conveyance} />
            <CalcBadge label="Special"           value={c.special} />
            <CalcBadge label="Leave Deduction"   value={c.leaveDeduction} />
          </div>

          <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:'12px 16px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:20 }}>
            <div style={{ fontSize:13 }}><span style={{ color:'#777' }}>Gross: </span><strong>{inr2(f.grossEarnings)}</strong></div>
            <div style={{ fontSize:13 }}><span style={{ color:'#777' }}>Deductions: </span><strong>{inr2(f.totalDeductions)}</strong></div>
            <div style={{ fontSize:15, gridColumn:'1/-1', paddingTop:4, borderTop:'1px solid #e2e8f0', marginTop:4 }}>
              <span style={{ color:'#777' }}>Net Pay: </span><strong style={{ color:'#16a34a', fontSize:16 }}>{inr2(f.netPay)}</strong>
            </div>
          </div>

          <div style={{ display:'flex', gap:8 }}>
            <button className="btn" style={{ flex:1, justifyContent:'center', gap:6, display:'flex', alignItems:'center' }}
              onClick={handleSave} disabled={saving || !f.name?.trim() || !f.ctc}>
              {saved ? <CheckCircle2 size={14} color="var(--green,#16a34a)" /> : <Save size={14} />}
              {saving ? 'Saving…' : saved ? 'Saved' : 'Save'}
            </button>
            <button className="btn primary" style={{ flex:1, justifyContent:'center', gap:6, display:'flex', alignItems:'center' }}
              disabled={!f.name?.trim() || !f.ctc} onClick={openPreview}>
              <FileText size={14} /> Preview
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Saved payslips list ──────────────────────────────────────────────────────
const SavedRow = memo(function SavedRow({ p, onEdit, onDelete, onView, isLast }) {
  return (
    <div style={{ display:'grid', gridTemplateColumns:'1fr 100px 80px 120px 120px 120px 104px', padding:'0 16px', borderBottom: isLast ? 'none' : '1px solid #f1f5f9', alignItems:'center' }}>
      <div style={{ padding:'12px 8px', display:'flex', alignItems:'center', gap:7 }}>
        <div style={{ width:30, height:30, borderRadius:8, background:'#eff6ff', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
          <User size={14} color="#2563eb" />
        </div>
        <div>
          <div style={{ fontWeight:600, fontSize:13, color:'#1e293b' }}>{p.name}</div>
          <div style={{ fontSize:11, color:'#94a3b8' }}>{p.designation || '—'}</div>
        </div>
      </div>
      <div style={{ padding:'12px 8px', fontSize:13, color:'#475569' }}>{p.dept || '—'}</div>
      <div style={{ padding:'12px 8px' }}>
        <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:600, padding:'3px 8px', borderRadius:20,
          background: p.source==='auto' ? '#eff6ff' : '#fdf4ff',
          color:      p.source==='auto' ? '#2563eb' : '#7c3aed' }}>
          {p.source==='auto' ? <Zap size={10} /> : <FileText size={10} />}
          {p.source}
        </span>
      </div>
      <div style={{ padding:'12px 8px', fontSize:13, fontWeight:500, color:'#334155', textAlign:'right' }}>{inr2(p.grossEarnings)}</div>
      <div style={{ padding:'12px 8px', fontSize:13, color:'#ef4444', textAlign:'right' }}>{inr2(p.totalDeductions)}</div>
      <div style={{ padding:'12px 8px', textAlign:'right' }}>
        <span style={{ fontSize:13, fontWeight:700, color:'#16a34a' }}>{inr2(p.netPay)}</span>
      </div>
      <div style={{ padding:'12px 8px', display:'flex', gap:4, justifyContent:'flex-end' }}>
        <button className="icon-btn" title="View"   onClick={onView}   style={{ width:30, height:30, color:'var(--blue,#2563eb)' }}><Eye size={13} /></button>
        <button className="icon-btn" title="Edit"   onClick={onEdit}   style={{ width:30, height:30 }}><Pencil size={13} /></button>
        <button className="icon-btn" title="Delete" onClick={onDelete} style={{ width:30, height:30, color:'var(--red,#ef4444)' }}><Trash2 size={13} /></button>
      </div>
    </div>
  );
});

function SavedList({ month, onEdit, refresh }) {
  const [list, setList]       = useState(null);
  const [viewing, setViewing] = useState(null);
  const [dept, setDept]       = useState('');
  const [company, setCompany] = useState('');

  useEffect(() => {
    let off = false;
    setList(null);
    api.listPayslips(month).then((d) => { if (!off) setList(d); }).catch(() => { if (!off) setList([]); });
    return () => { off = true; };
  }, [month, refresh]);

  const filtered = useMemo(() => {
    if (!list) return [];
    return list.filter((p) =>
      (!dept    || p.dept    === dept) &&
      (!company || p.company === company)
    );
  }, [list, dept, company]);

  const del = useCallback(async (id) => {
    if (!confirm('Delete this payslip?')) return;
    await api.deletePayslip(id);
    setList((l) => l.filter((p) => p.id !== id));
  }, []);

  const closeView = useCallback(() => setViewing(null), []);

  return (
    <>
    {viewing && (
      <PayslipPreview data={viewing} month={month} onBack={closeView} onClose={closeView} />
    )}
    <div style={{ marginTop:32 }}>
      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:14 }}>
        <FileText size={15} color="var(--blue,#2563eb)" />
        <span style={{ fontSize:13, fontWeight:700, color:'#1e293b' }}>Saved Payslips</span>
        {list && <span style={{ fontSize:12, color:'#94a3b8', background:'#f1f5f9', borderRadius:20, padding:'1px 8px' }}>{filtered.length}{filtered.length !== list.length ? `/${list.length}` : ''}</span>}
      </div>

      {list?.length > 0 && (
        <div style={{ display:'flex', gap:8, marginBottom:12 }}>
          <select value={dept} onChange={(e) => setDept(e.target.value)}
            style={{ fontSize:12, padding:'5px 10px', borderRadius:7, border:'1px solid #e2e8f0', background:'#fff', color:'#334155', cursor:'pointer' }}>
            <option value="">All Departments</option>
            {getDepts().map((d) => <option key={d}>{d}</option>)}
          </select>
          <select value={company} onChange={(e) => setCompany(e.target.value)}
            style={{ fontSize:12, padding:'5px 10px', borderRadius:7, border:'1px solid #e2e8f0', background:'#fff', color:'#334155', cursor:'pointer' }}>
            <option value="">All Companies</option>
            {COMPANIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          {(dept || company) && (
            <button className="icon-btn" title="Clear filters" onClick={() => { setDept(''); setCompany(''); }}
              style={{ width:28, height:28, color:'#94a3b8' }}><X size={13} /></button>
          )}
        </div>
      )}

      {!list && (
        <div style={{ display:'grid', gap:8 }}>
          {[1,2,3].map((i) => <div key={i} className="skel" style={{ height:56, borderRadius:10 }} />)}
        </div>
      )}

      {list !== null && list.length === 0 && (
        <div style={{ textAlign:'center', padding:'32px 0', color:'#94a3b8', fontSize:13, background:'#f8fafc', borderRadius:12, border:'1px dashed #e2e8f0' }}>
          <FileText size={28} color="#cbd5e1" style={{ marginBottom:8, display:'block', margin:'0 auto 8px' }} />
          <div>No saved payslips for {monthLabel(month)} yet</div>
        </div>
      )}

      {list !== null && list.length > 0 && filtered.length === 0 && (
        <div style={{ textAlign:'center', padding:'24px 0', color:'#94a3b8', fontSize:13, background:'#f8fafc', borderRadius:12, border:'1px dashed #e2e8f0' }}>
          No payslips match the selected filters
        </div>
      )}

      {filtered.length > 0 && (
        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:12, overflow:'hidden' }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 100px 80px 120px 120px 120px 104px', background:'#f8fafc', borderBottom:'1px solid #e2e8f0', padding:'0 16px' }}>
            {['Employee','Dept','Source','Gross','Deductions','Net Pay',''].map((h, i) => (
              <div key={i} style={{ padding:'10px 8px', fontSize:11, fontWeight:700, color:'#94a3b8', letterSpacing:0.5, textAlign: i>=3 && i<=5 ? 'right' : 'left', gridColumn: i===6 ? 'span 1' : undefined }}>{h}</div>
            ))}
          </div>
          {filtered.map((p, idx) => (
            <SavedRow key={p.id} p={p} isLast={idx === filtered.length-1}
              onView={() => setViewing(p)} onEdit={() => onEdit(p)} onDelete={() => del(p.id)} />
          ))}
        </div>
      )}
    </div>
    </>
  );
}

// ─── MANUAL TAB ───────────────────────────────────────────────────────────────
function ManualTab({ month }) {
  const workingDays = useMemo(() => workingDaysInMonth(month), [month]);
  const [open, setOpen]       = useState(false);
  const [editing, setEditing] = useState(null);
  const [refresh, setRefresh] = useState(0);

  const blankForm = useCallback(() => {
    const c = calcSalary(0, workingDays, 0, 0);
    return { name:'', designation:'', dept:'', ctc:0, leaveDays:0, absentDays:0, incomeTax:0, paidDays:workingDays, ...c };
  }, [workingDays]);

  const handleEdit = useCallback((p) => {
    const c = calcSalary(p.ctc, workingDays, p.leaveDays, p.absentDays, p.ew);
    const totalDeductions = c.totalDeductions + (Number(p.incomeTax)||0);
    setEditing({ data:{ ...p, ...c, totalDeductions, netPay: Math.max(0, c.grossEarnings-totalDeductions) }, id: p.id });
    setOpen(true);
  }, [workingDays]);

  const handleSaved  = useCallback(() => setRefresh((r) => r+1), []);
  const handleClose  = useCallback(() => { setOpen(false); setEditing(null); }, []);
  const handleNew    = useCallback(() => { setEditing(null); setOpen(true); }, []);

  return (
    <>
      <button className="btn primary" style={{ gap:8, display:'inline-flex', alignItems:'center', marginBottom:8 }} onClick={handleNew}>
        <FileText size={15} /> New Manual Payslip
      </button>

      <SavedList month={month} onEdit={handleEdit} refresh={refresh} />

      {open && (
        <PayslipForm month={month} source="manual"
          initial={editing ? editing.data : blankForm()}
          existingId={editing?.id}
          onSaved={handleSaved}
          onClose={handleClose} />
      )}
    </>
  );
}

// ─── AUTO TAB ─────────────────────────────────────────────────────────────────
function AutoTab({ month }) {
  const workingDays = useMemo(() => workingDaysInMonth(month), [month]);
  const [rows, setRows]       = useState(null);
  const [search, setSearch]   = useState('');
  const [dept, setDept]       = useState('');
  const [company, setCompany] = useState('');
  const [open, setOpen]       = useState(false);
  const [editing, setEditing] = useState(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!month) return;
    let off = false;
    setRows(null);
    api.getSheet(month)
      .then((r) => { if (!off) setRows(r); })
      .catch(() => { if (!off) setRows([]); });
    return () => { off = true; };
  }, [month]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    const q = search.toLowerCase();
    return rows.filter((r) =>
      (!dept    || r.dept    === dept) &&
      (!company || r.company === company) &&
      (!q       || r.name?.toLowerCase().includes(q) || r.dept?.toLowerCase().includes(q))
    );
  }, [rows, search, dept, company]);

  const openGenerate = useCallback((r) => {
    const leaveDays  = Number(r.dayDeduction)||0;
    const absentDays = Number(r.absent)||0;
    const ew         = Number(r.ew)||0;
    const c = calcSalary(r.ctc, workingDays, leaveDays, absentDays, ew);
    setEditing({ data:{ name:r.name||'', designation:r.designation||'', dept:r.dept||'', place:r.place||'', ctc:Number(r.ctc)||0, leaveDays, absentDays, ew, incomeTax:0, paidDays: r.totalAttendance??(workingDays-leaveDays-absentDays), ...c }, id:null });
    setOpen(true);
  }, [workingDays]);

  const handleEdit = useCallback((p) => {
    const c = calcSalary(p.ctc, workingDays, p.leaveDays, p.absentDays, p.ew);
    const totalDeductions = c.totalDeductions + (Number(p.incomeTax)||0);
    setEditing({ data:{ ...p, ...c, totalDeductions, netPay: Math.max(0, c.grossEarnings-totalDeductions) }, id: p.id });
    setOpen(true);
  }, [workingDays]);

  const handleSaved = useCallback(() => setRefresh((r) => r+1), []);
  const handleClose = useCallback(() => { setOpen(false); setEditing(null); }, []);

  return (
    <>
      <div className="filters">
        <div className="search">
          <Search size={15} />
          <input placeholder="Search employee or dept…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select value={dept} onChange={(e) => setDept(e.target.value)}
          style={{ fontSize:12, padding:'5px 10px', borderRadius:7, border:'1px solid #e2e8f0', background:'#fff', color:'#334155', cursor:'pointer' }}>
          <option value="">All Departments</option>
          {getDepts().map((d) => <option key={d}>{d}</option>)}
        </select>
        <select value={company} onChange={(e) => setCompany(e.target.value)}
          style={{ fontSize:12, padding:'5px 10px', borderRadius:7, border:'1px solid #e2e8f0', background:'#fff', color:'#334155', cursor:'pointer' }}>
          <option value="">All Companies</option>
          {COMPANIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        {(dept || company) && (
          <button className="icon-btn" title="Clear filters" onClick={() => { setDept(''); setCompany(''); }}
            style={{ width:28, height:28, color:'#94a3b8' }}><X size={13} /></button>
        )}
      </div>

      <div className="table-card">
        <div className="table-scroll">
          <table className="sheet" style={{ minWidth:700 }}>
            <thead>
              <tr>
                <th className="l">Name</th>
                <th className="l">Dept</th>
                <th className="l">Company</th>
                <th>CTC</th>
                <th>Present</th>
                <th>Leave</th>
                <th>Absent</th>
                <th>Net Salary</th>
                <th style={{ minWidth:90 }}></th>
              </tr>
            </thead>
            <tbody>
              {rows === null ? (
                <tr><td colSpan={9} className="empty">Loading…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={9} className="empty">No employees for {monthLabel(month)}</td></tr>
              ) : filtered.map((r) => (
                <tr key={r.id||r._id}>
                  <td className="l"><div className="nm">{r.name}</div><div className="des">{r.designation||''}</div></td>
                  <td className="l">{r.dept||'—'}</td>
                  <td className="l">{r.company||'—'}</td>
                  <td>₹{Number(r.ctc||0).toLocaleString('en-IN')}</td>
                  <td>{r.totalAttendance??'—'}</td>
                  <td>{r.dayDeduction??'—'}</td>
                  <td>{r.absent??'—'}</td>
                  <td className="netc">₹{Number(r.netSalary||0).toLocaleString('en-IN')}</td>
                  <td><button className="btn primary" style={{ padding:'6px 12px', fontSize:12, whiteSpace:'nowrap' }} onClick={() => openGenerate(r)}>Generate</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <SavedList month={month} onEdit={handleEdit} refresh={refresh} />

      {open && editing && (
        <PayslipForm month={month} source="auto"
          initial={editing.data} existingId={editing.id}
          onSaved={handleSaved} onClose={handleClose} />
      )}
    </>
  );
}

// ─── PAGE ──────────────────────────────────────────────────────────────────────
export default function PayslipPage() {
  const { month } = useApp();
  const [tab, setTab] = useState('auto');

  const setAuto   = useCallback(() => setTab('auto'),   []);
  const setManual = useCallback(() => setTab('manual'), []);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Payslips</div>
          <h1 className="h1">{monthLabel(month)}</h1>
          <p className="sub">Generate, save and manage payslips for {monthLabel(month)}</p>
        </div>
      </div>

      <div style={{ display:'flex', gap:4, marginBottom:24, background:'#f1f5f9', borderRadius:10, padding:4, width:'fit-content' }}>
        {(['auto','manual']).map((id) => (
          <button key={id} onClick={id==='auto' ? setAuto : setManual}
            style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 18px', borderRadius:8, border:'none', cursor:'pointer', fontSize:13, fontWeight:600, transition:'all .15s',
              background: tab===id ? '#fff' : 'transparent',
              color:      tab===id ? 'var(--blue,#2563eb)' : '#64748b',
              boxShadow:  tab===id ? '0 1px 4px #0001' : 'none' }}>
            {id==='auto' ? <Zap size={14} /> : <FileText size={14} />}
            {id==='auto' ? 'Auto' : 'Manual'}
          </button>
        ))}
      </div>

      {tab === 'auto'   && <AutoTab   month={month} />}
      {tab === 'manual' && <ManualTab month={month} />}
    </>
  );
}
