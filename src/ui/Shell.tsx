import {
  Bell,
  ChartColumn,
  ChevronLeft,
  CloudOff,
  House,
  LogOut,
  Menu,
  Moon,
  Package,
  Plus,
  ReceiptText,
  Settings,
  Sun,
  WalletMinimal,
} from 'lucide-react';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { signOut } from '../data/auth';
import { useItems, useShop } from '../data/shop';
import { isDemo } from '../lib/firebase';
import { needsRestock } from '../lib/stock';
import { useTheme } from './hooks';
import { Bones } from './layout';
import { PrintRoot } from './Receipt';
import { Sheet } from './Sheet';
import './shell.css';

const PAGES = [
  { to: '/', label: 'Home', icon: House },
  { to: '/items', label: 'Items', icon: Package },
  { to: '/bills', label: 'Bills', icon: ReceiptText },
  { to: '/expenses', label: 'Expenses', icon: WalletMinimal },
  { to: '/reports', label: 'Reports', icon: ChartColumn },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const TITLES: Record<string, string> = {
  ...Object.fromEntries(PAGES.map(({ to, label }) => [to, label])),
  '/new-bill': 'New bill',
  '/items/upload': 'Upload items',
};

export function Logo({ size = 34 }: { size?: number }) {
  return <img src="/favicon.svg" alt="" width={size} height={size} />;
}

export function Shell() {
  const { shop, online } = useShop();
  const { items } = useItems();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const lowCount = useMemo(() => needsRestock(items).length, [items]);
  const title = pathname === '/' ? shop.name : (TITLES[pathname] ?? shop.name);
  // Making a bill is one focused job, so phones get a back button and the whole screen for it.
  const focused = pathname === '/new-bill';

  useEffect(() => {
    document.title = pathname === '/' ? shop.name : `${TITLES[pathname] ?? ''} · ${shop.name}`;
    window.scrollTo(0, 0);
  }, [pathname, shop.name]);

  return (
    <div className={focused ? 'shell is-focused' : 'shell'}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <nav className="sidebar" aria-label="Main">
        <div className="brand">
          <Logo />
          <strong className="clip">{shop.name}</strong>
        </div>
        <Link to="/new-bill" className="btn btn-cta">
          <Plus size={20} /> New bill
        </Link>
        <div className="nav-list">
          {PAGES.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className="nav-link">
              <Icon size={20} aria-hidden="true" />
              {label}
              {to === '/items' && lowCount > 0 && (
                <span className="count" title={`${lowCount} running low`}>
                  {lowCount}
                </span>
              )}
            </NavLink>
          ))}
        </div>
        <ThemeButton />
      </nav>

      <div className="page">
        <header className="topbar">
          {focused || pathname === '/items/upload' ? (
            <Link to={focused ? '/' : '/items'} className="icon-btn" aria-label="Back">
              <ChevronLeft size={24} />
            </Link>
          ) : (
            <Logo size={32} />
          )}
          <strong className="clip">{title}</strong>
          <Link to="/items?show=low" className="icon-btn bell" aria-label={`${lowCount} items running low`}>
            <Bell size={22} />
            {lowCount > 0 && <span className="count">{lowCount}</span>}
          </Link>
        </header>

        {isDemo && pathname === '/' && (
          <p className="notice">
            <strong>Demo with sample data.</strong> Changes stay in this browser. Connect Firebase to start for real.
          </p>
        )}
        {!isDemo && !online && (
          <p className="notice notice-offline" role="status">
            <CloudOff size={18} aria-hidden="true" />
            <span>
              <strong>No connection.</strong> Keep billing. Everything is saved here and sent when you are back online.
            </span>
          </p>
        )}

        <main id="main" tabIndex={-1}>
          <Suspense fallback={<Bones rows={5} height={72} />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav className="tabbar" aria-label="Main">
        <Tab to="/" label="Home" icon={House} />
        <Tab to="/items" label="Items" icon={Package} />
        <Link to="/new-bill" className="tab tab-bill">
          <span>
            <Plus size={28} aria-hidden="true" />
          </span>
          New bill
        </Link>
        <Tab to="/reports" label="Reports" icon={ChartColumn} />
        <button type="button" className="tab" onClick={() => setMenuOpen(true)} aria-haspopup="dialog">
          <Menu size={22} aria-hidden="true" />
          More
        </button>
      </nav>

      {menuOpen && (
        <Sheet title="More" onClose={() => setMenuOpen(false)}>
          <div className="nav-list">
            {PAGES.filter(({ to }) => ['/bills', '/expenses', '/settings'].includes(to)).map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className="nav-link" onClick={() => setMenuOpen(false)}>
                <Icon size={21} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
            <ThemeButton />
            {!isDemo && (
              <button type="button" className="nav-link" onClick={() => void signOut()}>
                <LogOut size={21} aria-hidden="true" />
                Sign out
              </button>
            )}
          </div>
        </Sheet>
      )}
      <PrintRoot />
    </div>
  );
}

function Tab({ to, label, icon: Icon }: { to: string; label: string; icon: typeof House }) {
  return (
    <NavLink to={to} end={to === '/'} className="tab">
      <Icon size={22} aria-hidden="true" />
      {label}
    </NavLink>
  );
}

function ThemeButton() {
  const [theme, setTheme] = useTheme();
  const next = theme === 'light' ? 'dark' : 'light';
  const Icon = theme === 'light' ? Moon : Sun;
  return (
    <button type="button" className="nav-link" onClick={() => setTheme(next)}>
      <Icon size={20} aria-hidden="true" />
      {next === 'dark' ? 'Dark theme' : 'Light theme'}
    </button>
  );
}
