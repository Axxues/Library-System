import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  BrainCircuit,
  ClipboardList,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  ScanLine,
  Search as SearchIcon,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { cn } from '../lib/cn.js';
import { isAdmin } from '../lib/session.js';

export const NAV_SECTIONS = [
  {
    title: 'Circulation',
    items: [
      { to: '/desk', label: 'Dashboard', shortLabel: 'Desk', Icon: ScanLine },
      { to: '/scan', label: 'QR Station', shortLabel: 'Scan', Icon: QrCode },
    ],
  },
  {
    title: 'Management',
    items: [
      { to: '/catalog', label: 'Book Catalog', shortLabel: 'Catalog', Icon: BookOpen },
      { to: '/patrons', label: 'Patrons', shortLabel: 'Members', Icon: Users },
      { to: '/loans', label: 'Borrow History', shortLabel: 'Loans', Icon: ClipboardList },
    ],
  },
  {
    title: 'Public Kiosk',
    items: [
      { to: '/lookup', label: 'Public Book Search', shortLabel: 'Lookup', Icon: SearchIcon },
    ],
  },
];

export const NAV = NAV_SECTIONS.flatMap((s) => s.items);

// Shown to admins only; the server enforces it too.
const ADMIN_SECTION = {
  title: 'Administration',
  items: [
    { to: '/admin', label: 'Staff Accounts', shortLabel: 'Admin', Icon: ShieldCheck, end: true },
    { to: '/admin/training', label: 'Recommender Training', shortLabel: 'Training', Icon: BrainCircuit, end: true },
  ],
};

export function Sidebar({ open, setOpen, collapsed, onToggle }) {
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isCollapsed = collapsed && isDesktop;

  return (
    <>
      {/* Mobile drawer backdrop — the fixed navbar stays above it. */}
      {open && (
        <div
          className="overlay-backdrop fixed inset-0 z-20 transition-opacity duration-200 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        aria-hidden={!open && !isDesktop ? 'true' : undefined}
        className={cn(
          'relative z-20 flex h-[calc(100vh-3.5rem)] shrink-0 flex-col border-r border-line bg-surface transition-[width,transform] duration-200 ease-out',
          'max-lg:fixed max-lg:bottom-0 max-lg:left-0 max-lg:top-14',
          open ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full max-lg:invisible',
          isCollapsed ? 'w-64 lg:w-16' : 'w-64'
        )}
      >
        {/* Desktop collapse toggle */}
        <button
          type="button"
          onClick={onToggle}
          title={isCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          aria-label={isCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          aria-expanded={!isCollapsed}
          className="absolute -right-3.5 top-5 z-30 hidden h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-ink-muted transition-colors duration-150 hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 lg:flex"
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5 shrink-0" />
          )}
        </button>

        <nav
          aria-label="Primary navigation"
          className={cn(
            'custom-scrollbar flex-1 space-y-5 overflow-y-auto',
            isCollapsed ? 'p-2.5' : 'px-3 py-4'
          )}
        >
          {(isAdmin() ? [...NAV_SECTIONS, ADMIN_SECTION] : NAV_SECTIONS).map((section, idx) => (
            <div key={section.title || idx} className="space-y-1">
              {!isCollapsed ? (
                <div className="px-2.5 pb-1.5 pt-1">
                  <p className="select-none text-xs font-semibold text-ink-muted">
                    {section.title}
                  </p>
                </div>
              ) : (
                idx > 0 && <div className="my-2 border-t border-line" />
              )}

              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex items-center rounded-lg transition-colors duration-150 select-none',
                      isCollapsed
                        ? 'h-10 w-full justify-center px-0'
                        : 'gap-3 px-3 py-2 text-sm',
                      isActive
                        ? cn(
                            'bg-accent-soft font-semibold text-accent-ink',
                            isCollapsed
                              ? 'ring-1 ring-accent/30'
                              : 'before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-r-sm before:bg-accent'
                          )
                        : 'font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.Icon
                        className={cn(
                          'shrink-0 transition-colors duration-150',
                          isCollapsed ? 'h-[18px] w-[18px]' : 'h-4 w-4',
                          isActive ? 'text-accent-ink' : 'text-ink-muted group-hover:text-ink'
                        )}
                      />

                      {!isCollapsed && (
                        <span className="flex-1 truncate tracking-tight">{item.label}</span>
                      )}

                      {/* Collapsed-rail tooltip */}
                      {isCollapsed && (
                        <span className="pointer-events-none absolute left-full z-50 ml-3 hidden -translate-x-1 items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-elevated opacity-0 transition-all duration-150 group-hover:flex group-hover:translate-x-0 group-hover:opacity-100">
                          <span>{item.label}</span>
                          {isActive && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
