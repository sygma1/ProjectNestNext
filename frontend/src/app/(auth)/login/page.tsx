'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { Gauge } from 'lucide-react';
import { useAuth } from '@/lib/auth';

export default function LoginPage() {
    const { login } = useAuth();
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        setBusy(true); setError('');
        try { await login(email, password); router.replace('/dashboard'); }
        catch (err) { setError(err instanceof Error ? err.message : 'Unable to log in.'); }
        finally { setBusy(false); }
    }

    return <main className="auth-page"><section className="auth-panel"><div className="auth-brand"><div className="brand-mark"><Gauge size={22} /></div><div><strong>CloudOps</strong><span>Manager</span></div></div><div className="auth-heading"><p>Operations workspace</p><h1>Welcome back</h1><span>Sign in to manage infrastructure and monitoring.</span></div>{error && <div className="form-alert" role="alert">{error}</div>}<form onSubmit={submit} className="auth-form"><label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label><button className="button primary auth-submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button></form><p className="auth-switch">Need a Viewer account? <Link href="/register">Create account</Link></p></section><aside className="auth-aside"><div className="auth-aside-grid"><span /><span /><span /><span /></div><div><span className="eyebrow">Live operations</span><h2>One view for your cloud estate.</h2><p>Track resources, simulated metrics, incidents, and team ownership from a single workspace.</p></div></aside></main>;
}
