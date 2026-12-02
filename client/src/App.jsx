import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Desk from './pages/Desk.jsx';
import Scan from './pages/Scan.jsx';
import Catalog from './pages/Catalog.jsx';
import AddBook from './pages/AddBook.jsx';
import BookDetail from './pages/BookDetail.jsx';
import Patrons from './pages/Patrons.jsx';
import AddPatron from './pages/AddPatron.jsx';
import Loans from './pages/Loans.jsx';
import Lookup from './pages/Lookup.jsx';
import Profile from './pages/Profile.jsx';
import Settings from './pages/Settings.jsx';
import Manual from './pages/Manual.jsx';
import { Layout } from './layouts/Layout.jsx';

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
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login theme={theme} setTheme={setTheme} />} />
        <Route element={<Layout theme={theme} setTheme={setTheme} onLogout={() => logout()} />}>
          <Route path="/desk" element={page(<Desk />)} />
          <Route path="/scan" element={page(<Scan />)} />
          <Route path="/catalog/new" element={page(<AddBook />)} />
          <Route path="/catalog/book/:id" element={page(<BookDetail />)} />
          <Route path="/catalog" element={page(<Catalog />)} />
          <Route path="/patrons/new" element={page(<AddPatron />)} />
          <Route path="/patrons" element={page(<Patrons />)} />
          <Route path="/loans" element={page(<Loans />)} />
          <Route path="/lookup" element={<><Lookup /><Footer /></>} />
          <Route path="/public-books" element={<><Lookup /><Footer /></>} />
          <Route path="/profile" element={page(<Profile />)} />
          <Route path="/settings" element={page(<Settings />)} />
          <Route path="/manual" element={page(<Manual />)} />
          <Route path="*" element={<Navigate to="/desk" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
