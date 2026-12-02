import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  ClipboardList,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  ScanLine,
  Search as SearchIcon,
  Users,
} from 'lucide-react';
import { cn } from '../lib/cn.js';

export const NAV_SECTIONS = [
  {
    title: 'Circulation',
    items: [
      { to: '/desk', label: 'Desk Dashboard', shortLabel: 'Desk', Icon: ScanLine },
      { to: '/scan', label: 'Dual-QR Station', shortLabel: 'Scan', Icon: QrCode },
    ],
  },
  {
    title: 'Management',
    items: [
      { to: '/catalog', label: 'Catalog & Copies', shortLabel: 'Catalog', Icon: BookOpen },
      { to: '/patrons', label: 'Patrons Directory', shortLabel: 'Members', Icon: Users },
      { to: '/loans', label: 'Circulation Activity', shortLabel: 'Loans', Icon: ClipboardList },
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

function readStaff() {
  try {
    return JSON.parse(localStorage.getItem('staff') || '{}');
  } catch {
    return {};
  }
}

function UserAvatar({ size = 'h-8 w-8 text-xs', bare = false }) {
  const me = readStaff();
  const label = (me.username || 'S')[0].toUpperCase();
  if (me.avatar) {
    return (
      <img
        src={me.avatar}
        alt=""
        className={cn('h-full w-full object-cover', bare ? 'rounded-md' : 'rounded-full')}
      />
    );
  }
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center bg-accent font-semibold text-accent-foreground',
        bare ? 'h-full w-full rounded-md' : 'rounded-full',
        size
      )}
    >
      {label}
    </span>
  );
}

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
  const { username: staffName = 'Staff', role: staffRole = 'staff' } = readStaff();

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
          {NAV_SECTIONS.map((section, idx) => (
            <div key={section.title || idx} className="space-y-1">
              {!isCollapsed ? (
                <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1">
                  <p className="select-none text-xs font-semibold text-ink-muted">
                    {section.title}
                  </p>
                  <span className="font-mono text-[11px] tabular-nums text-ink-muted/70">
                    {section.items.length}
                  </span>
                </div>
              ) : (
                idx > 0 && <div className="my-2 border-t border-line" />
              )}

              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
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

        {/* Quiet staff footer */}
        <div className="border-t border-line bg-surface-subtle/50 p-2.5">
          {!isCollapsed ? (
            <NavLink
              to="/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 py-2 transition-colors hover:border-accent/40 hover:bg-accent-soft/40"
            >
              <UserAvatar size="h-8 w-8 text-xs" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-ink">{staffName}</span>
                <span className="block truncate text-[11px] capitalize text-ink-muted">
                  {staffRole}
                </span>
              </span>
            </NavLink>
          ) : (
            <div className="group relative flex justify-center">
              <NavLink
                to="/profile"
                onClick={() => setOpen(false)}
                aria-label="Open profile"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface transition-colors hover:border-accent/40 hover:bg-accent-soft/40"
              >
                <UserAvatar size="h-10 w-10 text-xs" bare={true} />
              </NavLink>
              <span className="pointer-events-none absolute left-full z-50 ml-3 hidden -translate-x-1 items-center whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-elevated opacity-0 transition-all duration-150 group-hover:flex group-hover:translate-x-0 group-hover:opacity-100">
                {staffName}
              </span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
