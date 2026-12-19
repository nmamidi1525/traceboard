import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => ({ t: (key: string) => key }),
    useLocale: () => ({ locale: 'en', changeLocale: vi.fn() }),
}));

import manifest from '../app.manifest.json';
import { PageRenderer } from './PageRenderer';
import type { AppManifest, PageSpec } from './types';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * THE GUARANTEE THIS PRODUCT CLAIMS.
 *
 * The whole point of the manifest-driven UI system is that natural-language UI
 * generation produces byte-identical output every time: the agent never writes
 * TSX and never emits a className, it only edits `src/app.manifest.json`, and
 * every visual decision lives in `src/components/ui` + `PageRenderer`.
 *
 * So "the same manifest always produces the same DOM" is not a nice-to-have —
 * it IS the feature. This suite renders every page in the manifest three times
 * with `renderToStaticMarkup` and asserts the three markup strings are
 * character-for-character identical, then renders once more from a freshly
 * imported copy of the manifest module and asserts that matches too.
 *
 * If this file ever goes red, regeneration is no longer reproducible and the
 * `pnpm ui:verify` claim in the docs is false. Do not skip it; fix the source
 * of the nondeterminism (a Date, a Math.random, an unkeyed map, an id
 * generator, a class string built at runtime).
 * ───────────────────────────────────────────────────────────────────────────*/

const APP_MANIFEST = manifest as unknown as AppManifest;

function jsonResponse(body: unknown) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

/**
 * A fresh QueryClient per render so render N never sees render N-1's cache.
 * That is deliberate: identical inputs must give identical output, and a warm
 * cache would be a different input.
 */
function StaticHarness({ children }: Readonly<{ children: ReactNode }>) {
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
            mutations: { retry: false },
        },
    });
    return (
        <MemoryRouter initialEntries={['/']}>
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        </MemoryRouter>
    );
}

function renderPageToMarkup(page: PageSpec): string {
    return renderToStaticMarkup(
        <StaticHarness>
            <PageRenderer page={page} />
        </StaticHarness>,
    );
}

describe('manifest determinism', () => {
    beforeEach(() => {
        // Deterministic transport: same request, same bytes, every time.
        vi.stubGlobal(
            'fetch',
            vi.fn(async (input: RequestInfo | URL) => {
                const url = String(input);
                if (url.includes('dashboard-summary')) {
                    return jsonResponse({
                        summary: {
                            activeServices: 1284,
                            activeSessions: 9417,
                            openIncidents: 3,
                            throughputGbps: 42.8,
                            uptimePercent: 99.97,
                            provisioningQueue: 17,
                        },
                    });
                }
                if (url.includes('services')) {
                    return jsonResponse({
                        services: [
                            {
                                id: 'SVC-1042',
                                name: 'Cedar Ridge',
                                site: 'Tampa, FL',
                                plan: 'Fiber 2G',
                                status: 'Live',
                                subscribers: 214,
                                throughputMbps: 1840,
                            },
                        ],
                    });
                }
                return jsonResponse({ status: 'accepted' });
            }),
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('declares at least one page to check', () => {
        expect(APP_MANIFEST.pages.length).toBeGreaterThan(0);
    });

    it.each(APP_MANIFEST.pages.map((page) => [page.id, page] as const))(
        'renders page "%s" identically three times',
        (_id, page) => {
            const first = renderPageToMarkup(page);
            const second = renderPageToMarkup(page);
            const third = renderPageToMarkup(page);

            expect(first).not.toBe('');
            expect(second).toBe(first);
            expect(third).toBe(first);
        },
    );

    it('renders every page identically from a freshly imported manifest module', async () => {
        const baseline = new Map(
            APP_MANIFEST.pages.map((page) => [page.id, renderPageToMarkup(page)]),
        );

        // Drop the module registry so the manifest JSON is parsed again from
        // disk — a second, independent read of the same source of truth.
        vi.resetModules();
        const freshManifest = (await import('../app.manifest.json'))
            .default as unknown as AppManifest;

        expect(freshManifest.pages.map((page) => page.id)).toEqual(
            APP_MANIFEST.pages.map((page) => page.id),
        );

        for (const page of freshManifest.pages) {
            expect(renderPageToMarkup(page), `page "${page.id}" drifted`).toBe(
                baseline.get(page.id),
            );
        }
    });

    it('produces distinct markup for distinct pages', () => {
        const markups = APP_MANIFEST.pages.map((page) => renderPageToMarkup(page));

        expect(new Set(markups).size).toBe(markups.length);
    });
});
