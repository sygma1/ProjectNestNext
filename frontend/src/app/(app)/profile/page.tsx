'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { AuthUser } from '@/lib/types';
import { Card, PageHeader, Status } from '@/components/ui';

export default function ProfilePage() {
    const { refresh } = useAuth();
    const [profile, setProfile] = useState<AuthUser | null>(null);
    const [displayName, setDisplayName] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => { api<AuthUser>('/users/me').then(result => { setProfile(result); setDisplayName(result.displayName || ''); }).catch(err => setError(err instanceof ApiError ? err.message : 'Unable to load profile.')); }, []);

    async function submit(event: FormEvent) {
        event.preventDefault(); setSaving(true); setError(''); setMessage('');
        try { await api<AuthUser>('/users/me', { method: 'PATCH', body: JSON.stringify({ displayName }) }); await refresh(); setMessage('Profile updated.'); }
        catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to update profile.'); }
        finally { setSaving(false); }
    }

    return <><PageHeader title="Profile" description="Account identity and role assignment" /><Card><div className="card-header"><h2>Personal information</h2>{profile && <Status value={profile.role} tone={profile.role === 'Admin' ? 'blue' : 'green'} />}</div><form className="card-body" onSubmit={submit}>{error && <div className="form-alert" role="alert">{error}</div>}<div className="form-grid"><label className="field">Email<input value={profile?.email || ''} disabled /></label><label className="field">Display name<input value={displayName} onChange={e => setDisplayName(e.target.value)} /></label></div>{message && <p style={{ color: '#176e4a', fontSize: 13 }}>{message}</p>}<div className="form-actions"><button className="button primary" disabled={saving}>{saving ? 'Saving...' : 'Save profile'}</button></div></form></Card></>;
}
