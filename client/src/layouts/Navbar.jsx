import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Command,
  Library,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings as SettingsIcon,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { NAV } from './Sidebar.jsx';
import { Dialog } from '../components/ui/dialog.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';

export function Navbar({ sidebarOpen, setSidebarOpen, theme, setTheme, onLogout }) {
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const profileRef = useRef(null);
  const nav = useNavigate();

  const me = (() => {
    try {
      return JSON.parse(localStorage.getItem('staff') || '{}');
    } catch {
      return {};
    }
  })();

  const results = NAV.filter((l) =>
    (l.label + l.to).toLowerCase().includes(q.trim().toLowerCase())
  ).slice(0, 8);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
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
  }, []);

  return (
    <nav className="glass fixed top-0 z-30 w-full border-b border-line shadow-soft">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        {/* Mobile hamburger + wordmark */}
        <div className="flex min-w-0 shrink-0 items-center gap-3">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-accent-soft hover:text-ink lg:hidden"
            aria-label="Toggle navigation drawer"
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <div
            onClick={() => nav('/desk')}
            className="flex cursor-pointer select-none items-center gap-2.5"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-foreground shadow-primary-sm transition-transform duration-150 hover:scale-105">
              <Library className="h-5 w-5" />
            </div>
            <div className="leading-none">
              <span className="block font-serif text-base font-semibold tracking-tight text-ink">
                Sto. Tomas Library
              </span>
              <span className="mt-1 hidden text-[10px] font-medium uppercase tracking-wider text-muted-foreground sm:block">
                Dual-QR Circulation Console
              </span>
            </div>
          </div>
        </div>

        {/* Quick-jump trigger */}
        <button
          onClick={() => setSearchOpen(true)}
          className="mx-4 hidden h-10 w-full min-w-0 max-w-lg flex-1 items-center justify-between rounded-md border border-line bg-canvas/70 px-4 text-sm text-muted-foreground transition-colors hover:border-accent/40 hover:bg-accent-soft/60 md:flex"
        >
          <span className="flex items-center gap-2.5">
            <Search className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs font-medium">Quick jump to a page…</span>
          </span>
          <kbd className="flex items-center gap-1 rounded-sm border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted-foreground shadow-xs">
            <Command className="h-3 w-3" /> K
          </kbd>
        </button>

        {/* Theme toggle + staff dropdown */}
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-line text-ink transition-colors hover:bg-accent-soft"
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          <div className="relative" ref={profileRef}>
            <button
              onClick={() => setProfileOpen(!profileOpen)}
              aria-label="Open staff menu"
              className="flex items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5 shadow-xs transition-colors hover:bg-accent-soft"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-xs font-bold text-accent-foreground">
                {(me.username || 'S')[0].toUpperCase()}
              </span>
              <span className="hidden max-w-[120px] truncate text-xs font-semibold text-ink sm:block">
                {me.username || 'Staff'}
              </span>
            </button>

            {profileOpen && (
              <div className="absolute right-0 z-50 mt-2.5 w-60 overflow-hidden rounded-md border border-line bg-surface p-1.5 shadow-elevated animate-in fade-in zoom-in-95 duration-100">
                <div className="border-b border-line px-3 py-2.5">
                  <p className="truncate text-xs font-semibold text-ink">
                    {me.username || 'Desk Officer'}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Municipal Library Staff</p>
                </div>
                <div className="space-y-0.5 p-1">
                  <button
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-accent-soft"
                    onClick={() => {
                      setProfileOpen(false);
                      nav('/profile');
                    }}
                  >
                    <UserRound className="h-4 w-4 text-muted-foreground" />
                    Profile Details
                  </button>
                  <button
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-accent-soft"
                    onClick={() => {
                      setProfileOpen(false);
                      nav('/settings');
                    }}
                  >
                    <SettingsIcon className="h-4 w-4 text-muted-foreground" />
                    System Settings
                  </button>
                </div>
                <div className="border-t border-line p-1">
                  <button
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10"
                    onClick={() => {
                      setProfileOpen(false);
                      setLogoutConfirm(true);
                    }}
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick-jump dialog */}
      <Dialog open={searchOpen} onClose={() => setSearchOpen(false)}>
        <div className="flex items-center gap-3 border-b border-line pb-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Type a page name to jump to…"
            className="h-auto border-0 bg-transparent px-0 text-sm font-semibold text-ink shadow-none focus-visible:border-0 focus-visible:ring-0"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) {
                setSearchOpen(false);
                nav(results[0].to);
              }
            }}
          />
        </div>
        <div className="custom-scrollbar max-h-[50vh] space-y-1 overflow-y-auto pt-2">
          {results.map((r) => (
            <button
              key={r.to}
              onClick={() => {
                setSearchOpen(false);
                nav(r.to);
              }}
              className="group flex w-full items-center justify-between rounded-md px-3.5 py-2.5 text-left transition-colors hover:bg-accent-soft"
            >
              <span className="flex items-center gap-3">
                <r.Icon className="h-4 w-4 text-muted-foreground group-hover:text-accent" />
                <span className="text-sm font-medium text-ink group-hover:text-accent">{r.label}</span>
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">{r.to}</span>
            </button>
          ))}
          {results.length === 0 && (
            <p className="py-8 text-center text-xs text-muted-foreground">No matching pages found.</p>
          )}
        </div>
      </Dialog>

      {/* Sign-out confirmation */}
      <Dialog open={logoutConfirm} onClose={() => setLogoutConfirm(false)}>
        <div className="space-y-4">
          <div className="border-b border-line pb-3">
            <h3 className="text-base font-semibold text-ink">Sign out?</h3>
            <p className="mt-1 text-xs text-muted-foreground">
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
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </Dialog>
    </nav>
  );
}
