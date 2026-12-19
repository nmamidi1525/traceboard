/**
 * REST client for TraceBoard.
 *
 * This SPA has NO BFF — the browser calls backend REST APIs directly
 * (e.g. a `nestjs-api` or `dotnet-api` service behind the platform gateway).
 *
 * Base URL is baked in at build time from VITE_API_BASE_URL. There is no
 * runtime server that could inject it: a static SPA image contains only the
 * files produced by `pnpm build`, so the value must be correct at build time.
 *
 * Auth: every request carries a fresh Auth0 access token. The token resolver is
 * registered once by whichever entry owns the session:
 *   - standalone → AuthenticatedApp.tsx  (useAccessToken from the SDK)
 *   - embedded   → Console.tsx (the host shell's resolver)
 */

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

type AccessTokenResolver = () => Promise<string>;

let resolveAccessToken: AccessTokenResolver | null = null;

/**
 * Registers the function used to obtain a fresh access token.
 * Call once during app bootstrap. Passing null clears it (used by tests).
 */
export function setAccessTokenResolver(resolver: AccessTokenResolver | null): void {
    resolveAccessToken = resolver;
}

/** Thrown for any non-2xx response. Carries the status and parsed body. */
export class ApiError extends Error {
    readonly status: number;
    readonly body: unknown;

    constructor(status: number, statusText: string, body: unknown) {
        super(`[api] ${status} ${statusText}`);
        this.name = 'ApiError';
        this.status = status;
        this.body = body;
    }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
    /** Request body — serialised as JSON unless it is already a BodyInit. */
    body?: unknown;
    /** Query string parameters appended to the path. Undefined values are dropped. */
    searchParams?: Record<string, string | number | boolean | undefined>;
    /** Skip the Authorization header (public endpoints). Defaults to false. */
    anonymous?: boolean;
}

function buildUrl(path: string, searchParams?: ApiRequestOptions['searchParams']): string {
    const normalisedPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${API_BASE_URL}${normalisedPath}`;
    if (!searchParams) return url;

    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
        if (value !== undefined) query.set(key, String(value));
    }
    const queryString = query.toString();
    return queryString ? `${url}?${queryString}` : url;
}

async function parseBody(res: Response): Promise<unknown> {
    if (res.status === 204) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) return res.json();
    return res.text();
}

/**
 * Performs an authenticated JSON request against the backend API.
 *
 * @typeParam T - Expected response body shape.
 * @throws {ApiError} for any non-2xx response.
 */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const { body, searchParams, anonymous = false, headers, ...init } = options;

    const requestHeaders = new Headers(headers);
    if (!requestHeaders.has('Accept')) requestHeaders.set('Accept', 'application/json');

    let serialisedBody: BodyInit | undefined;
    if (body !== undefined) {
        const isBodyInit =
            typeof body === 'string' ||
            body instanceof FormData ||
            body instanceof Blob ||
            body instanceof URLSearchParams;
        if (isBodyInit) {
            serialisedBody = body as BodyInit;
        } else {
            serialisedBody = JSON.stringify(body);
            if (!requestHeaders.has('Content-Type')) {
                requestHeaders.set('Content-Type', 'application/json');
            }
        }
    }

    if (!anonymous && resolveAccessToken) {
        const token = await resolveAccessToken();
        if (token) requestHeaders.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetch(buildUrl(path, searchParams), {
        ...init,
        headers: requestHeaders,
        body: serialisedBody,
    });

    const parsed = await parseBody(res);

    if (!res.ok) throw new ApiError(res.status, res.statusText, parsed);

    return parsed as T;
}

export const api = {
    get: <T>(path: string, options?: ApiRequestOptions) =>
        apiFetch<T>(path, { ...options, method: 'GET' }),
    post: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
        apiFetch<T>(path, { ...options, method: 'POST', body }),
    put: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
        apiFetch<T>(path, { ...options, method: 'PUT', body }),
    patch: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
        apiFetch<T>(path, { ...options, method: 'PATCH', body }),
    delete: <T>(path: string, options?: ApiRequestOptions) =>
        apiFetch<T>(path, { ...options, method: 'DELETE' }),
};
