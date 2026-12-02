import { lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import { Layout } from './layouts/Layout.jsx';
import { isAdmin } from './lib/session.js';
import { ToastProvider } from './components/ui/toast.jsx';

// Checked when the route renders (not when App renders) so it never goes stale after signing in.
function AdminOnly({ children }) {
  return isAdmin() ? children : <Navigate to="/desk" replace />;
}

// Each page is its own chunk so the first screen does not download the QR scanner, manual, etc.
const Desk = lazy(() => import('./pages/Desk.jsx'));
const Scan = lazy(() => import('./pages/Scan.jsx'));
const Catalog = lazy(() => import('./pages/Catalog.jsx'));
const AddBook = lazy(() => import('./pages/AddBook.jsx'));
const AddGenre = lazy(() => import('./pages/AddGenre.jsx'));
const BookDetail = lazy(() => import('./pages/BookDetail.jsx'));
const Patrons = lazy(() => import('./pages/Patrons.jsx'));
const AddPatron = lazy(() => import('./pages/AddPatron.jsx'));
const PatronDetail = lazy(() => import('./pages/PatronDetail.jsx'));
const Loans = lazy(() => import('./pages/Loans.jsx'));
const Lookup = lazy(() => import('./pages/Lookup.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const Manual = lazy(() => import('./pages/Manual.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));
const MlStatus = lazy(() => import('./pages/MlStatus.jsx'));
const AddStaff = lazy(() => import('./pages/AddStaff.jsx'));
const AccountDetail = lazy(() => import('./pages/AccountDetail.jsx'));

const gated = (el) => (localStorage.getItem('token') ? el : <Navigate to="/login" />);

function logout(nav) {
  localStorage.removeItem('token');
  localStorage.removeItem('staff');
  if (nav) nav('/login');
  else location.href = '/login';
}

function Footer() {
  return (
    <footer className="pb-2 pt-8 text-center text-xs text-ink-muted">
      Sto. Tomas Municipal Library · Dual-QR Circulation System
    </footer>
  );
}

const page = (el) => gated(<>{el}<Footer /></>);

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('theme', theme);
  }, [theme]);

  return (
    <ToastProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login theme={theme} setTheme={setTheme} />} />
        <Route element={<Layout theme={theme} setTheme={setTheme} onLogout={() => logout()} />}>
          <Route path="/desk" element={page(<Desk />)} />
          <Route path="/scan" element={page(<Scan />)} />
          <Route path="/catalog/new" element={page(<AddBook />)} />
          <Route path="/genres/new" element={page(<AddGenre />)} />
          <Route path="/catalog/book/:id/edit" element={page(<AddBook />)} />
          <Route path="/catalog/book/:id" element={page(<BookDetail />)} />
          <Route path="/catalog" element={page(<Catalog />)} />
          <Route path="/patrons/new" element={page(<AddPatron />)} />
          <Route path="/patrons/:code/edit" element={page(<PatronDetail mode="edit" />)} />
          <Route path="/patrons/:code" element={page(<PatronDetail mode="view" />)} />
          <Route path="/patrons" element={page(<Patrons />)} />
          <Route path="/loans" element={page(<Loans />)} />
          <Route path="/lookup" element={<><Lookup /><Footer /></>} />
          <Route path="/public-books" element={<><Lookup /><Footer /></>} />
          <Route path="/admin/new" element={page(<AdminOnly><AddStaff /></AdminOnly>)} />
          <Route path="/admin/training" element={page(<AdminOnly><MlStatus /></AdminOnly>)} />
          <Route path="/admin/:id/edit" element={page(<AdminOnly><AccountDetail mode="edit" /></AdminOnly>)} />
          <Route path="/admin/:id" element={page(<AdminOnly><AccountDetail mode="view" /></AdminOnly>)} />
          <Route path="/admin" element={page(<AdminOnly><Admin /></AdminOnly>)} />
          <Route path="/profile" element={page(<Profile />)} />
          <Route path="/settings" element={page(<Settings />)} />
          <Route path="/manual" element={page(<Manual />)} />
          <Route path="*" element={<Navigate to="/desk" />} />
        </Route>
      </Routes>
    </BrowserRouter>
    </ToastProvider>
  );
}
