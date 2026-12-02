import { Link, useNavigate } from 'react-router-dom';
import { LogIn, Moon, Sun } from 'lucide-react';
import { BrandLogo } from './brand-logo.jsx';
import { Button } from './ui/button.jsx';

/**
 * Shared public-facing header used by the sign-in screen and the public
 * Book Catalog, so both carry the same brand and controls.
 */
export function PublicHeader({ theme, setTheme, onStaffSignIn }) {
  const nav = useNavigate();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-md">
      <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          to="/public-books"
          className="flex min-w-0 items-center gap-2.5 rounded-lg py-1 pr-1"
        >
          <BrandLogo className="h-8 w-8" />
          <div className="min-w-0 leading-tight">
            <span className="block truncate font-display text-[15px] font-semibold tracking-tight text-ink">
              Sto. Tomas Library
            </span>
            <span className="block truncate text-[11px] font-medium text-ink-muted">
              Municipality of Sto. Tomas · Dual-QR Circulation
            </span>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? (
              <Sun className="size-4 text-warning-ink" />
            ) : (
              <Moon className="size-4 text-warning-ink" />
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => (onStaffSignIn ? onStaffSignIn() : nav('/login'))}
          >
            <LogIn className="size-3.5" aria-hidden="true" />
            Sign in
          </Button>
        </div>
      </div>
    </header>
  );
}
