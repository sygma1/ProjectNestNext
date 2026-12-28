import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GET,
  POST,
} from '@/app/api/backend/[...path]/route';

describe('backend API proxy', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('forwards the runtime target, query string, and authorization header', async () => {
    vi.stubEnv('BACKEND_INTERNAL_URL', 'http://api:3000');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(
      new Request(
        'http://frontend/api/backend/users/me?search=ops',
        { headers: { Authorization: 'Bearer test-token' } },
      ),
    );

    expect(fetchMock.mock.calls[0][0]).toEqual(
      new URL('http://api:3000/users/me?search=ops'),
    );
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
    const forwardedHeaders = fetchMock.mock.calls[0][1].headers as Headers;
    expect(forwardedHeaders.get('Authorization')).toBe('Bearer test-token');
    expect(await response.json()).toEqual({ ok: true });
  });

  it('forwards mutation bodies and reports unavailable APIs as 502', async () => {
    vi.stubEnv('BACKEND_INTERNAL_URL', 'http://api:3000');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('{"created":true}', {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      new Request('http://frontend/api/backend/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"email":"person@example.com"}',
      }),
    );

    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(
      new TextDecoder().decode(fetchMock.mock.calls[0][1].body as ArrayBuffer),
    ).toBe('{"email":"person@example.com"}');
    expect(response.status).toBe(201);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const unavailableResponse = await GET(
      new Request('http://frontend/api/backend/health'),
    );
    expect(unavailableResponse.status).toBe(502);
    expect(await unavailableResponse.json()).toEqual({
      message: 'Backend API is unavailable',
    });
  });
});
