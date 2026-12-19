import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useApiMutation, useApiQuery } from './useApiQuery';

function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function jsonResponse(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

describe('useApiQuery / useApiMutation', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('fetches and returns typed data', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse([{ id: 'a1' }]));

        const { result } = renderHook(
            () => useApiQuery<Array<{ id: string }>>(['orders'], '/orders'),
            { wrapper },
        );

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data).toEqual([{ id: 'a1' }]);
    });

    it('surfaces an ApiError on failure', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ message: 'boom' }, 500));

        const { result } = renderHook(() => useApiQuery(['orders-fail'], '/orders'), { wrapper });

        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.error?.status).toBe(500);
    });

    it('posts by default and returns the created resource', async () => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ id: 'a2' }));

        const { result } = renderHook(
            () => useApiMutation<{ id: string }, { sku: string }>('/orders'),
            { wrapper },
        );

        result.current.mutate({ sku: 'X1' });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data).toEqual({ id: 'a2' });
        expect((vi.mocked(fetch).mock.calls[0][1] as RequestInit).method).toBe('POST');
    });

    it.each(['PUT', 'PATCH', 'DELETE'] as const)('supports the %s method', async (method) => {
        vi.mocked(fetch).mockResolvedValue(jsonResponse({ ok: true }));

        const { result } = renderHook(() => useApiMutation('/orders/a1', method), { wrapper });

        result.current.mutate(undefined as never);

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect((vi.mocked(fetch).mock.calls[0][1] as RequestInit).method).toBe(method);
    });
});
