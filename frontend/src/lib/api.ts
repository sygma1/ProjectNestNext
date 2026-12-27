export class ApiError extends Error {
    constructor(public status: number, message: string, public data?: unknown) {
        super(message);
        this.name = 'ApiError';
    }
}

export function toQuery(params: Record<string, string | number | boolean | undefined | null>) {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
    });
    return search.toString();
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = typeof window === 'undefined' ? null : localStorage.getItem('cloudops.token');
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');
    if (options.body) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);

    let response: Response;
    try {
        response = await fetch(`/api/backend${path}`, { ...options, headers, cache: 'no-store' });
    } catch {
        throw new ApiError(0, 'Unable to reach the API. Check that the backend is running.');
    }

    if (response.status === 204) return undefined as T;
    const text = await response.text();
    const data = text ? JSON.parse(text) : undefined;
    if (!response.ok) {
        if (response.status === 401 && typeof window !== 'undefined') {
            localStorage.removeItem('cloudops.token');
            localStorage.removeItem('cloudops.user');
            window.dispatchEvent(new Event('cloudops:logout'));
        }
        const message = typeof data?.message === 'string'
            ? data.message
            : data?.message?.join(', ') || `Request failed (${response.status})`;
        throw new ApiError(response.status, message, data);
    }
    return data as T;
}
