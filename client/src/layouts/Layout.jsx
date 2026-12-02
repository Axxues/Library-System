import { Suspense, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar.jsx';
import { Sidebar } from './Sidebar.jsx';
import { PublicHeader } from '../components/public-header.jsx';

export function Layout({ theme, setTheme, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [isAuthed, setIsAuthed] = useState(() => Boolean(localStorage.getItem('token')));
  const kioskMode = !isAuthed;

  useEffect(() => {
    const syncAuth = () => setIsAuthed(Boolean(localStorage.getItem('token')));
    window.addEventListener('storage', syncAuth);
    window.addEventListener('stlu-auth-changed', syncAuth);
    return () => {
      window.removeEventListener('storage', syncAuth);
      window.removeEventListener('stlu-auth-changed', syncAuth);
    };
  }, []);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas text-ink selection:bg-accent-soft selection:text-ink">
      {kioskMode ? (
        <PublicHeader theme={theme} setTheme={setTheme} />
      ) : (
        <Navbar
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
          theme={theme}
          setTheme={setTheme}
          onLogout={onLogout}
          kioskMode={kioskMode}
        />
      )}
      <div className={`relative flex min-w-0 flex-1 overflow-hidden ${kioskMode ? '' : 'pt-14'}`}>
        {!kioskMode && (
          <Sidebar
            open={sidebarOpen}
            setOpen={setSidebarOpen}
            collapsed={collapsed}
            onToggle={() => setCollapsed((value) => !value)}
          />
        )}
        <main className="custom-scrollbar relative w-full min-w-0 flex-1 overflow-y-auto bg-canvas">
          <div className="mx-auto max-w-[1440px] p-4 motion-safe:animate-fade-in-up sm:p-6 lg:px-8 lg:py-7">
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
