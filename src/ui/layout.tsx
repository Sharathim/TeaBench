import type { ReactNode } from 'react';
import { ChaiGlass } from './ChaiGlass';

/** On phones the title is already in the top bar, so only the buttons show here. */
export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}

export function EmptyState({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="empty">
      <ChaiGlass level={0} height={64} />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {actions && <div className="btn-row">{actions}</div>}
    </div>
  );
}

export function Bones({ rows = 4, height = 56 }: { rows?: number; height?: number }) {
  return (
    <div className="bones" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="bone" style={{ height }} />
      ))}
    </div>
  );
}
