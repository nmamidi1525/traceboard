import { describe, expect, it } from 'vitest';
import { queryClient } from './queryClient';
import { ApiError } from './httpClient';

describe('queryClient', () => {
    const defaults = queryClient.getDefaultOptions().queries!;

    it('never retries a 4xx', () => {
        const retry = defaults.retry as (count: number, error: unknown) => boolean;
        expect(retry(0, new ApiError(404, 'Not Found', null))).toBe(false);
        expect(retry(0, new ApiError(422, 'Unprocessable', null))).toBe(false);
    });

    it('retries 5xx and network errors twice', () => {
        const retry = defaults.retry as (count: number, error: unknown) => boolean;
        expect(retry(0, new ApiError(503, 'Unavailable', null))).toBe(true);
        expect(retry(1, new Error('network'))).toBe(true);
        expect(retry(2, new Error('network'))).toBe(false);
    });

    it('caps the exponential backoff at 8s', () => {
        const retryDelay = defaults.retryDelay as (attempt: number) => number;
        expect(retryDelay(0)).toBe(1000);
        expect(retryDelay(1)).toBe(2000);
        expect(retryDelay(10)).toBe(8000);
    });

    it('does not refetch on window focus', () => {
        expect(defaults.refetchOnWindowFocus).toBe(false);
    });

    it('disables mutation retries', () => {
        expect(queryClient.getDefaultOptions().mutations?.retry).toBe(false);
    });
});
