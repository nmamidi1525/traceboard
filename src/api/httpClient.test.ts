import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, apiFetch, setAccessTokenResolver } from './httpClient';

const BASE = 'http://api.test';

function jsonResponse(body: unknown, init: ResponseInit = {}) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
        ...init,
    });
}

describe('httpClient', () => {
    beforeEach(() => {
        setAccessTokenResolver(null);
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        setAccessTokenResolver(null);
        vi.unstubAllGlobals();
    });

    it('prefixes the base URL and parses a JSON response', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ id: 'a1' }));

        await expect(apiFetch<{ id: string }>('/orders')).resolves.toEqual({ id: 'a1' });

        const [url] = vi.mocked(fetch).mock.calls[0];
        expect(url).toBe(`${BASE}/orders`);
    });

    it('normalises a path without a leading slash', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({}));

        await apiFetch('orders');

        expect(vi.mocked(fetch).mock.calls[0][0]).toBe(`${BASE}/orders`);
    });

    it('appends defined search params only', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse([]));

        await apiFetch('/orders', { searchParams: { page: 2, active: true, q: undefined } });

        expect(vi.mocked(fetch).mock.calls[0][0]).toBe(`${BASE}/orders?page=2&active=true`);
    });

    it('omits the query string when every param is undefined', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse([]));

        await apiFetch('/orders', { searchParams: { q: undefined } });

        expect(vi.mocked(fetch).mock.calls[0][0]).toBe(`${BASE}/orders`);
    });

    it('serialises a plain object body as JSON', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ ok: true }));

        await api.post('/orders', { sku: 'X1' });

        const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
        expect(init.method).toBe('POST');
        expect(init.body).toBe('{"sku":"X1"}');
        expect(new Headers(init.headers).get('content-type')).toBe('application/json');
    });

    it('passes a FormData body through untouched', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ ok: true }));
        const form = new FormData();
        form.set('file', 'x');

        await apiFetch('/upload', { method: 'POST', body: form });

        const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
        expect(init.body).toBe(form);
        expect(new Headers(init.headers).has('content-type')).toBe(false);
    });

    it('attaches a Bearer token from the registered resolver', async () => {
        setAccessTokenResolver(async () => 'tok-123');
        vi.mocked(fetch).mockResolvedValue(jsonResponse({}));

        await apiFetch('/me');

        const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
        expect(new Headers(init.headers).get('authorization')).toBe('Bearer tok-123');
    });

    it('skips the Authorization header for anonymous requests', async () => {
        setAccessTokenResolver(async () => 'tok-123');
        vi.mocked(fetch).mockResolvedValue(jsonResponse({}));

        await apiFetch('/public', { anonymous: true });

        const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
        expect(new Headers(init.headers).has('authorization')).toBe(false);
    });

    it('returns null for 204 No Content', async () => {
        vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 204 }));

        await expect(api.delete('/orders/a1')).resolves.toBeNull();
    });

    it('returns text for non-JSON responses', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response('pong', { status: 200, headers: { 'content-type': 'text/plain' } }),
        );

        await expect(apiFetch<string>('/ping')).resolves.toBe('pong');
    });

    it('throws ApiError carrying the status and parsed body', async () => {
        vi.mocked(fetch).mockResolvedValue(
            jsonResponse({ message: 'nope' }, { status: 403, statusText: 'Forbidden' }),
        );

        await expect(apiFetch('/secret')).rejects.toMatchObject({
            name: 'ApiError',
            status: 403,
            body: { message: 'nope' },
        });
    });

    it('exposes PUT and PATCH helpers', async () => {
        // Each call reads the response body, so give every call its own
        // fresh Response rather than reusing one that has already been read.
        vi.mocked(fetch).mockImplementation(async () => jsonResponse({}));

        await api.put('/orders/a1', { status: 'shipped' });
        await api.patch('/orders/a1', { status: 'closed' });

        expect((vi.mocked(fetch).mock.calls[0][1] as RequestInit).method).toBe('PUT');
        expect((vi.mocked(fetch).mock.calls[1][1] as RequestInit).method).toBe('PATCH');
    });

    it('ApiError is an Error subclass with a readable message', () => {
        const err = new ApiError(500, 'Server Error', null);
        expect(err).toBeInstanceOf(Error);
        expect(err.message).toBe('[api] 500 Server Error');
    });
});
