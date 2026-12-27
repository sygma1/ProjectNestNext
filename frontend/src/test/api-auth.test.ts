import { describe, expect, it, vi } from 'vitest';
import { api, toQuery } from '@/lib/api';
import { canManage, isAdmin } from '@/lib/auth';

describe('API client', () => {
    it('serializes queries and adds the bearer token', async () => {
        localStorage.setItem('cloudops.token', 'test.jwt');
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        vi.stubGlobal('fetch', fetchMock);
        await api<{ ok: boolean }>(`/test?${toQuery({ page: 2, search: 'api' })}`);
        const [path, options] = fetchMock.mock.calls[0];
        expect(path).toBe('/api/backend/test?page=2&search=api');
        expect(new Headers(options.headers).get('Authorization')).toBe('Bearer test.jwt');
    });

    it('maps validation errors to ApiError', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ statusCode: 400, message: 'Invalid data' }), { status: 400 })));
        await expect(api('/test', { method: 'POST', body: '{}' })).rejects.toMatchObject({ status: 400, message: 'Invalid data' });
    });

    it('clears invalid-session storage on 401', async () => {
        localStorage.setItem('cloudops.token', 'expired');
        localStorage.setItem('cloudops.user', '{}');
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 })));
        await expect(api('/users/me')).rejects.toMatchObject({ status: 401 });
        expect(localStorage.getItem('cloudops.token')).toBeNull();
    });
});

describe('role gating', () => {
    it('allows management only for Admin and DevOps', () => {
        expect(canManage('Admin')).toBe(true);
        expect(canManage('DevOps')).toBe(true);
        expect(canManage('Viewer')).toBe(false);
    });

    it('restricts Admin-only actions', () => {
        expect(isAdmin('Admin')).toBe(true);
        expect(isAdmin('DevOps')).toBe(false);
    });
});
