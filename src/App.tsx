import type { FirestoreError } from 'firebase/firestore';
import { Component, lazy, Suspense, useEffect, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { AuthProvider, signOut, useUser } from './data/auth';
import { ShopProvider } from './data/shop';
import { showToast } from './data/toasts';
import { Logo, Shell } from './ui/Shell';
import { Toasts } from './ui/Toasts';

/**
 * A page that loads its code on its own. When `prepare` has already fetched it,
 * the page shows at once. React.lazy alone would still show loading blocks for 0.3 s.
 */
function page(load: () => Promise<{ default: ComponentType }>) {
  const Later = lazy(load);
  let Ready: ComponentType | undefined;
  const prepare = () =>
    load().then(
      (module) => {
        Ready = module.default;
      },
      () => undefined,
    );
  function Page() {
    const [Body] = useState<ComponentType>(() => Ready ?? Later);
    return <Body />;
  }
  return { Page, prepare };
}

const pages = {
  '/': page(() => import('./pages/Home')),
  '/new-bill': page(() => import('./pages/Billing')),
  '/items': page(() => import('./pages/Items')),
  '/items/upload': page(() => import('./pages/UploadItems')),
  '/bills': page(() => import('./pages/Bills')),
  '/expenses': page(() => import('./pages/Expenses')),
  '/reports': page(() => import('./pages/Reports')),
  '/settings': page(() => import('./pages/Settings')),
};
const Login = lazy(() => import('./pages/Login'));

// The first page loads next to the shop's data, not after it.
void pages[location.pathname as keyof typeof pages]?.prepare();

export default function App() {
  return (
    <ErrorScreen>
      <AuthProvider>
        <Gate />
      </AuthProvider>
      <Toasts />
      <UpdateNotice />
    </ErrorScreen>
  );
}

function Gate() {
  const user = useUser();

  // Once the first screen is up, fetch the rest quietly so every tap opens at once.
  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => Object.values(pages).forEach(({ prepare }) => void prepare()), 1500);
    return () => clearTimeout(timer);
  }, [user]);

  if (user === undefined) return <Splash />;
  if (user === null) {
    return (
      <Suspense fallback={<Splash />}>
        <Login />
      </Suspense>
    );
  }
  return (
    <ShopProvider key={user.uid} user={user} waiting={<Splash />} problem={(error) => <SetupProblem error={error} />}>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell />}>
            {Object.entries(pages).map(([path, { Page }]) => (
              <Route key={path} path={path} element={<Page />} />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ShopProvider>
  );
}

function Splash() {
  return (
    <div className="splash" role="status" aria-label="Loading">
      <Logo size={72} />
    </div>
  );
}

/** Most often seen on day one, when the database exists but its rules are not published yet. */
function SetupProblem({ error }: { error: FirestoreError }) {
  const refused = error.code === 'permission-denied';
  return (
    <main className="problem">
      <Logo size={64} />
      <h1>{refused ? 'The database is locked' : 'The database cannot be opened'}</h1>
      <p>
        {refused
          ? 'You are signed in, but Firestore is refusing to share the shop’s data. In the Firebase console, open Firestore, then Rules, paste in the contents of firestore.rules, and publish.'
          : `Firebase answered: ${error.message}`}
      </p>
      <div className="btn-row">
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
          Try again
        </button>
        <button type="button" className="btn" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </main>
  );
}

/** Asks before updating, so a new version never reloads the page in the middle of a bill. */
function UpdateNotice() {
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW();
  useEffect(() => {
    if (!ready) return;
    showToast('A new version of the app is ready.', {
      sticky: true,
      action: { label: 'Update', run: () => void updateServiceWorker() },
    });
  }, [ready, updateServiceWorker]);
  return null;
}

class ErrorScreen extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="problem">
        <Logo size={64} />
        <h1>Something went wrong</h1>
        <p>Your saved bills and items are safe. Reload the page to carry on.</p>
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    );
  }
}
