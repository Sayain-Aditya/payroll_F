'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard, CalendarDays, TableProperties,
  Users, Settings, FileUp, LogOut,
  ChevronDown, FileText, BarChart3, Plus,
} from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import { IS_MOCK } from '@/lib/api';
import { clearToken } from '@/lib/utils/auth';
import { monthLabel } from '@/lib/utils/format';

const MENU = [
  { href: '/',           label: 'Dashboard',    icon: LayoutDashboard },
  { href: '/attendance', label: 'Attendance',    icon: CalendarDays },
  { href: '/sheet',      label: 'Monthly Sheet', icon: TableProperties },
  { href: '/employees',  label: 'Employees',     icon: Users },
  { href: '/payslip',    label: 'Payslips',      icon: FileText },
  { href: '/reports',    label: 'Reports',       icon: BarChart3 },
];

const BOTTOM_NAV = [
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar() {
  const path = usePathname();
  const router = useRouter();
  const { month, setMonth, openImport } = useApp();
  const active = (href) => href === '/' ? path === '/' : path.startsWith(href);
  function logout() { clearToken(); router.replace('/login'); }

  // sliding white pill
  const navRef = useRef(null);
  const itemRefs = useRef([]);
  const [pillStyle, setPillStyle] = useState({ top: 0, height: 0, opacity: 0 });
  const activeIdx = MENU.findIndex((n) => active(n.href));

  useEffect(() => {
    const el = itemRefs.current[activeIdx];
    if (!el || !navRef.current) return;
    const parentTop = navRef.current.getBoundingClientRect().top;
    const er = el.getBoundingClientRect();
    setPillStyle({ top: er.top - parentTop, height: er.height, opacity: 1 });
  }, [activeIdx, path]);

  return (
    <aside className="sidebar">

      {/* profile */}
      <div className="sb-profile">
        <div className="sb-avatar">A</div>
        <div className="sb-profile-info">
          <span className="sb-greeting">Good Day 👋</span>
          <span className="sb-username">Admin</span>
        </div>
        {IS_MOCK && <span className="sb-demo-dot" />}
      </div>

      {/* month picker */}
      <div className="sb-month-row">
        <ChevronDown size={12} style={{ color: '#4b5563', flexShrink: 0 }} />
        <input
          type="month" value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="sb-month-input"
        />
      </div>

      {/* menu */}
      <div className="sb-group">
        <span className="sb-section-label">Menu: {MENU.length}</span>
        <nav className="sb-nav" ref={navRef}>
          {/* sliding white pill */}
          <span
            className="sb-active-pill"
            style={{
              top: pillStyle.top,
              height: pillStyle.height,
              opacity: pillStyle.opacity,
            }}
          />
          {MENU.map(({ href, label, icon: Icon }, i) => (
            <Link
              key={href}
              href={href}
              ref={(el) => { itemRefs.current[i] = el; }}
              className={`sb-link${active(href) ? ' active' : ''}`}
            >
              <Icon size={16} className="sb-icon" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </div>

      {/* settings */}
      <div className="sb-group">
        <span className="sb-section-label">Settings: {BOTTOM_NAV.length + 1}</span>
        <div className="sb-settings-row">
          {BOTTOM_NAV.map(({ href, icon: Icon }) => (
            <Link key={href} href={href} className={`sb-pill${active(href) ? ' active' : ''}`}>
              <Icon size={15} />
            </Link>
          ))}
          <button className="sb-pill" onClick={openImport} title="Import Excel">
            <FileUp size={15} />
          </button>
          <button className="sb-pill" onClick={logout} title="Logout">
            <LogOut size={15} />
          </button>
        </div>
      </div>

      {/* FAB */}
      <div className="sb-fab-wrap">
        <button className="sb-fab" onClick={openImport}>
          <Plus size={22} strokeWidth={2.5} />
        </button>
        <span className="sb-fab-label">Import Excel</span>
        <span className="sb-fab-sub">{monthLabel(month)}</span>
      </div>

    </aside>
  );
}
