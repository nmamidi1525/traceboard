import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './httpClient';

/**
 * Shared TanStack Query client.
 *
 * Created once at module scope so the cache survives re-renders. When this app
 * is embedded in the Global Shell, @tanstack/react-query is an MF singleton, so
 * this module — and therefore this cache — is shared with the host.
 *
 * Retry policy: never retry a 4xx (the request itself is wrong — retrying just
 * burns quota and delays the error surfacing). Retry 5xx and network errors
 * twice with exponential backoff.
 */
export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: (failureCount, error) => {
                if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
                    return false;
                }
                return failureCount < 2;
            },
            retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 8000),
        },
        mutations: {
            retry: false,
        },
    },
});
