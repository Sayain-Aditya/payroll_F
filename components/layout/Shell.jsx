'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard, CalendarDays, TableProperties,
  Users, FileText, BarChart3, ChevronLeft, ChevronRight,
} from 'lucide-react';
import Sidebar from '@/components/layout/Sidebar';
import AlertBell from '@/components/features/AlertBell';
import { useApp } from '@/components/providers/AppProvider';

const NAV = [
  { href: '/',           icon: LayoutDashboard, label: 'Home' },
  { href: '/attendance', icon: CalendarDays,    label: 'Attend.' },
  { href: '/sheet',      icon: TableProperties, label: 'Sheet' },
  { href: '/employees',  icon: Users,           label: 'Staff' },
  { href: '/payslip',    icon: FileText,        label: 'Payslip' },
  { href: '/reports',    icon: BarChart3,       label: 'Reports' },
];

function FloatingNav() {
  const path = usePathname();
  const router = useRouter();
  const activeIdx = NAV.findIndex((n) => n.href === '/' ? path === '/' : path.startsWith(n.href));
  const pillRef = useRef(null);
  const itemRefs = useRef([]);
  const [pillStyle, setPillStyle] = useState({});

  useEffect(() => {
    const el = itemRefs.current[activeIdx];
    if (!el) return;
    const parent = el.closest('.fnav-track');
    if (!parent) return;
    const pr = parent.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    setPillStyle({ left: er.left - pr.left, width: er.width });
  }, [activeIdx]);

  return (
    <nav className="fnav">
      <div className="fnav-track">
        {/* sliding pill */}
        <span className="fnav-pill" style={pillStyle} />
        {NAV.map(({ href, icon: Icon, label }, i) => {
          const isActive = i === activeIdx;
          return (
            <button
              key={href}
              ref={(el) => { itemRefs.current[i] = el; }}
              className={`fnav-item${isActive ? ' active' : ''}`}
              onClick={() => router.push(href)}
            >
              <Icon size={20} strokeWidth={isActive ? 2.2 : 1.8} />
              <span className="fnav-label">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function DesktopTopBar() {
  const { month } = useApp();
  return (
    <div className="desktop-topbar">
      <AlertBell month={month} />
    </div>
  );
}

function MobileTopBar() {
  const { month, setMonth } = useApp();
  function shift(delta) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + delta);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return (
    <div className="mobile-topbar">
      <div className="mobile-month">
        <button className="mob-nav-btn" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
        <input className="month-input mob-month-input" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <button className="mob-nav-btn" onClick={() => shift(1)}><ChevronRight size={16} /></button>
      </div>
      <AlertBell month={month} />
    </div>
  );
}

export default function Shell({ children }) {
  const path = usePathname();
  const prevPath = useRef(path);
  const [animKey, setAnimKey] = useState(0);

  useEffect(() => {
    if (path !== prevPath.current) {
      prevPath.current = path;
      setAnimKey((k) => k + 1);
    }
  }, [path]);

  if (path === '/login') return <>{children}</>;

  return (
    <div className="app-layout">
      <Sidebar />
      <main className="app-main">
        <DesktopTopBar />
        <MobileTopBar />
        <div key={animKey} className="page page-enter">{children}</div>
      </main>
      <FloatingNav />
    </div>
  );
}
