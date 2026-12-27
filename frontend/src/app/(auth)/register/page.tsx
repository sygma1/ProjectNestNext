'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { Gauge } from 'lucide-react';
import { useAuth } from '@/lib/auth';

export default function RegisterPage() {
    const { register } = useAuth();
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        setBusy(true); setError('');
        try { await register(email, password); router.replace('/login'); }
        catch (err) { setError(err instanceof Error ? err.message : 'Unable to create account.'); }
        finally { setBusy(false); }
    }

    return <main className="auth-page"><section className="auth-panel"><div className="auth-brand"><div className="brand-mark"><Gauge size={22} /></div><div><strong>CloudOps</strong><span>Manager</span></div></div><div className="auth-heading"><p>Viewer access</p><h1>Create account</h1><span>Public registration creates a Viewer account.</span></div>{error && <div className="form-alert" role="alert">{error}</div>}<form onSubmit={submit} className="auth-form"><label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label><label>Password<span className="label-note">Minimum 8 characters</span><input type="password" autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} required /></label><button className="button primary auth-submit" disabled={busy}>{busy ? 'Creating...' : 'Create Viewer account'}</button></form><p className="auth-switch">Already registered? <Link href="/login">Sign in</Link></p></section><aside className="auth-aside"><div><span className="eyebrow">Viewer workspace</span><h2>Monitor operations with confidence.</h2><p>Viewer accounts can inspect resources, monitoring history, alerts, and incidents.</p></div></aside></main>;
}
