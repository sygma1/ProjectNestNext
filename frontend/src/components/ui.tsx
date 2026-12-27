import type { ReactNode } from 'react';

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
    return <div className="page-header"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
    return <section className={`card ${className}`}>{children}</section>;
}

export function Status({ value, tone }: { value: string; tone?: 'green' | 'amber' | 'red' | 'blue' | 'gray' }) {
    const inferred = tone || (/active|resolved|available/i.test(value) ? 'green' : /error|open|critical/i.test(value) ? 'red' : 'gray');
    return <span className={`status status-${inferred}`}><i />{value}</span>;
}

export function LoadingState({ label = 'Loading data...' }: { label?: string }) {
    return <div className="state-loading" role="status"><span className="spinner" />{label}</div>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
    return <div className="state-error" role="alert"><strong>Could not load data</strong><p>{message}</p>{onRetry && <button className="button secondary" onClick={onRetry}>Try again</button>}</div>;
}

export function EmptyState({ title, text }: { title: string; text: string }) {
    return <div className="state-empty"><strong>{title}</strong><p>{text}</p></div>;
}

export function Pagination({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) {
    return <div className="pagination"><button className="button secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button><span>Page {page} of {Math.max(totalPages, 1)}</span><button className="button secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next</button></div>;
}
