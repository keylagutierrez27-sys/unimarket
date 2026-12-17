import type { ReactNode } from 'react';

export function AdminIcon({ download = false }: { download?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {download ? (
        <>
          <path d="M12 3v12m-5-5 5 5 5-5" />
          <path d="M4 16v5h16v-5" />
        </>
      ) : (
        <>
          <path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6z" />
          <path d="m8 12 3 3 5-6" />
        </>
      )}
    </svg>
  );
}

export function AdminHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="admin-hero">
      <div className="admin-hero-top">
        <span className="admin-eyebrow">UNIMARKET · GESTIÓN INSTITUCIONAL</span>
        <span className="admin-role">
          <AdminIcon />
          ADMIN · MFA Activo
        </span>
      </div>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}

export function AdminSummary({
  items,
}: {
  items: { label: string; value: number | string | undefined; hint: string }[];
}) {
  return (
    <div className="admin-summary">
      {items.map((item) => (
        <div className="admin-stat" key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value ?? '—'}</strong>
          <small>{item.hint}</small>
        </div>
      ))}
    </div>
  );
}
