import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => ({ t: (key: string) => key }),
    useLocale: () => ({ locale: 'en', changeLocale: vi.fn() }),
}));

import { EmbeddedRoutes } from './index';
import { PAGES } from '../navigation';

function jsonResponse(body: unknown) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

function Providers({ children }: Readonly<{ children: ReactNode }>) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function LocationProbe() {
    const { pathname } = useLocation();
    return <span data-testid="pathname">{pathname}</span>;
}

function renderAt(path: string) {
    return render(
        <Providers>
            <MemoryRouter initialEntries={[path]}>
                <LocationProbe />
                <Routes>
                    <Route path="/*" element={<EmbeddedRoutes />} />
                </Routes>
            </MemoryRouter>
        </Providers>,
    );
}

/** Every page renders `page-<id>` except the ejected ones, which own their markup. */
const TESTID_BY_PAGE_ID: Record<string, string> = { settings: 'settings-page' };

function testIdFor(id: string): string {
    return TESTID_BY_PAGE_ID[id] ?? `page-${id}`;
}

describe('EmbeddedRoutes', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ summary: {}, services: [] })));
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('has manifest pages to derive routes from', () => {
        expect(PAGES.length).toBeGreaterThan(0);
    });

    it.each(PAGES.map((page) => [page.route, page.id] as const))(
        'renders the manifest page for %s',
        (route, id) => {
            renderAt(route);

            expect(screen.getByTestId(testIdFor(id))).toBeInTheDocument();
        },
    );

    it('maps the index route to the "/" page', () => {
        const indexPage = PAGES.find((page) => page.route === '/');
        expect(indexPage).toBeDefined();

        renderAt('/');

        expect(screen.getByTestId(testIdFor(indexPage!.id))).toBeInTheDocument();
    });

    it('redirects an unmatched path back to the app index when embedded', async () => {
        const indexPage = PAGES.find((page) => page.route === '/')!;

        renderAt('/definitely-not-a-route');

        await waitFor(() => expect(screen.getByTestId('pathname').textContent).toBe('/'));
        expect(screen.getByTestId(testIdFor(indexPage.id))).toBeInTheDocument();
    });

    it('never renders the standalone 404 page', () => {
        renderAt('/definitely-not-a-route');

        expect(screen.queryByTestId('not-found-page')).not.toBeInTheDocument();
    });
});
