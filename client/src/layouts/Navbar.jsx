import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Command,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings as SettingsIcon,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { NAV } from './Sidebar.jsx';
import { BrandLogo } from '../components/brand-logo.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';
import { NoticesDialog } from '../components/notices-dialog.jsx';
import { NOTICES, markAllNoticesRead, readNoticeIds } from '../data/notices.js';

export function Navbar({
  sidebarOpen,
  setSidebarOpen,
  theme,
  setTheme,
  onLogout,
  kioskMode = false,
}) {
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [readIds, setReadIds] = useState(() => new Set(readNoticeIds()));
  const profileRef = useRef(null);
  const nav = useNavigate();

  const unreadNotices = NOTICES.filter((notice) => !readIds.has(notice.id));

  const openNotices = () => setNoticesOpen(true);

  const closeNotices = () => {
    setNoticesOpen(false);
    markAllNoticesRead();
    setReadIds(new Set(NOTICES.map((notice) => notice.id)));
  };

  const me = (() => {
    try {
      return JSON.parse(localStorage.getItem('staff') || '{}');
    } catch {
      return {};
    }
  })();

  // The profile photo lives on the server record; keep the navbar copy in step with it.
  const [avatar, setAvatar] = useState(me.avatar || null);

  useEffect(() => {
    if (kioskMode) return undefined;
    let live = true;
    api('/api/profile')
      .then((p) => {
        if (!live) return;
        setAvatar(p.avatar || null);
        try {
          const staff = JSON.parse(localStorage.getItem('staff') || '{}');
          localStorage.setItem('staff', JSON.stringify({ ...staff, avatar: p.avatar || null }));
        } catch {
          // A broken local copy is rebuilt on the next sign-in.
        }
      })
      .catch(() => {});
    const onChanged = (e) => setAvatar(e.detail?.avatar || null);
    window.addEventListener('stlu-profile-changed', onChanged);
    return () => {
      live = false;
      window.removeEventListener('stlu-profile-changed', onChanged);
    };
  }, [kioskMode]);

  const results = NAV.filter((l) =>
    (l.label + l.to).toLowerCase().includes(q.trim().toLowerCase())
  ).slice(0, 8);

  useEffect(() => {
    if (kioskMode) return undefined;
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kioskMode]);

  useEffect(() => {
    if (kioskMode) return undefined;
    const outside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    const esc = (e) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', esc);
    };
  }, [kioskMode]);

  return (
    <nav className="fixed top-0 z-30 w-full border-b border-line bg-surface/95 backdrop-blur-md">
      <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
        {/* Mobile drawer button (staff only) + wordmark */}
        <div className="flex min-w-0 items-center gap-2.5">
          {!kioskMode && (
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink lg:hidden"
              aria-label="Toggle navigation drawer"
            >
              {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          )}

          <Link
            to={kioskMode ? '/lookup' : '/desk'}
            className="flex min-w-0 select-none items-center gap-2.5 rounded-lg py-1 pr-1"
          >
            <BrandLogo className="h-8 w-8 shrink-0" />
            <div className="min-w-0 leading-tight">
              <span className="block truncate font-display text-[15px] font-semibold tracking-tight text-ink">
                Sto. Tomas Library
              </span>
              {kioskMode && (
                <span className="hidden text-[11px] font-medium text-ink-muted sm:block">
                  Public catalog kiosk
                </span>
              )}
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-surface-subtle"
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-warning-ink" />
            ) : (
              <Moon className="h-4 w-4 text-warning-ink" />
            )}
          </button>
        </div>

        {/* Staff quick-jump trigger */}
        {!kioskMode && (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="mx-2 hidden h-9 w-full min-w-0 max-w-md flex-1 items-center justify-between rounded-lg border border-line bg-surface-subtle/70 px-3 text-sm text-ink-muted transition-colors hover:border-accent/40 hover:bg-surface-subtle md:flex"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-ink-muted" />
              <span className="text-xs font-medium">Quick jump to a page…</span>
            </span>
            <kbd className="flex items-center gap-0.5 rounded-sm border border-line bg-surface px-1.5 py-0.5 font-sans text-[10px] font-medium text-ink-muted">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>
        )}

        {/* User manual, notices, and the staff menu or kiosk sign-in */}
        <div className="flex shrink-0 items-center gap-2">
          {!kioskMode && (
            <Link
              to="/manual"
              aria-label="User manual"
              title="User manual"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-surface-subtle"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}

          {!kioskMode && (
            <button
              type="button"
              onClick={openNotices}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-surface-subtle"
              aria-label={
                unreadNotices.length
                  ? `Notices, ${unreadNotices.length} unread`
                  : 'Notices'
              }
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotices.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-accent-foreground">
                  {unreadNotices.length}
                </span>
              )}
            </button>
          )}

          {kioskMode ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => nav('/login')}
            >
              <LogIn className="h-3.5 w-3.5" />
              Staff Sign In
            </Button>
          ) : (
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen(!profileOpen)}
                aria-label="Open staff menu"
                aria-expanded={profileOpen}
                className="flex h-9 items-center gap-2 rounded-lg border border-line bg-surface pl-1.5 pr-2.5 transition-colors hover:bg-surface-subtle"
              >
                <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-md bg-accent text-xs font-semibold text-accent-foreground">
                  {avatar ? (
                    <img src={avatar} alt="" className="size-full object-cover" />
                  ) : (
                    (me.username || 'S')[0].toUpperCase()
                  )}
                </span>
                <span className="hidden max-w-[120px] truncate text-xs font-semibold text-ink sm:block">
                  {me.username || 'Staff'}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-elevated animate-in fade-in zoom-in-95 duration-100">
                  <div className="border-b border-line px-3 py-2">
                    <p className="truncate text-xs font-semibold text-ink">
                      {me.username || 'Desk Officer'}
                    </p>
                    <p className="text-[11px] text-ink-muted">Municipal library staff</p>
                  </div>
                  <div className="space-y-0.5 py-1">
                    <button
                      type="button"
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                      onClick={() => {
                        setProfileOpen(false);
                        nav('/profile');
                      }}
                    >
                      <UserRound className="h-4 w-4 text-ink-muted" />
                      Profile details
                    </button>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                      onClick={() => {
                        setProfileOpen(false);
                        nav('/settings');
                      }}
                    >
                      <SettingsIcon className="h-4 w-4 text-ink-muted" />
                      System settings
                    </button>
                  </div>
                  <div className="border-t border-line pt-1">
                    <button
                      type="button"
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-destructive-ink transition-colors hover:bg-destructive/10"
                      onClick={() => {
                        setProfileOpen(false);
                        setLogoutConfirm(true);
                      }}
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Staff quick-jump dialog */}
      {!kioskMode && (
        <Dialog open={searchOpen} onClose={() => setSearchOpen(false)}>
          <div className="flex items-center gap-3 border-b border-line pb-3">
            <Search className="h-4 w-4 text-ink-muted" />
            <Input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Type a page name to jump to…"
              className="h-auto border-0 bg-transparent px-0 text-sm font-medium text-ink shadow-none focus-visible:border-0 focus-visible:ring-0"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results[0]) {
                  setSearchOpen(false);
                  setQ('');
                  nav(results[0].to);
                }
              }}
            />
          </div>
          <div className="custom-scrollbar max-h-[50vh] space-y-1 overflow-y-auto pt-2">
            {results.map((r) => (
              <button
                key={r.to}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setQ('');
                  nav(r.to);
                }}
                className="group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
              >
                <span className="flex items-center gap-3">
                  <r.Icon className="h-4 w-4 text-ink-muted group-hover:text-accent-ink" />
                  <span className="text-sm font-medium text-ink group-hover:text-accent-ink">
                    {r.label}
                  </span>
                </span>
                <span className="font-sans text-xs text-ink-muted">{r.to}</span>
              </button>
            ))}
            {results.length === 0 && (
              <p className="py-8 text-center text-xs text-ink-muted">No matching pages found.</p>
            )}
          </div>
        </Dialog>
      )}

      {/* Sign-out confirmation */}
      {!kioskMode && (
        <Dialog open={logoutConfirm} onClose={() => setLogoutConfirm(false)}>
          <div className="space-y-4">
            <div className="border-b border-line pb-3">
              <h3 className="font-display text-base font-semibold text-ink">Sign out?</h3>
              <p className="mt-1 text-xs text-ink-muted">
                You will need to sign in again to use the circulation desk.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button variant="outline" onClick={() => setLogoutConfirm(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setLogoutConfirm(false);
                  onLogout();
                }}
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            </div>
          </div>
        </Dialog>
      )}
      {!kioskMode && (
        <NoticesDialog open={noticesOpen} onClose={closeNotices} unreadIds={readIds} />
      )}
    </nav>
  );
}