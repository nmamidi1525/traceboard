import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => ({ t: (key: string) => key }),
    useLocale: () => ({ locale: 'en', changeLocale: vi.fn() }),
}));

import { EmbeddedRoutes } from './index';
import { NAV_ITEMS, PAGES } from '../navigation';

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
const TESTID_BY_PAGE_ID: Record<string, string> = {
    home: 'portfolio-page',
    settings: 'settings-page',
    trace: 'trace-page',
};

function testIdFor(id: string): string {
    return TESTID_BY_PAGE_ID[id] ?? `page-${id}`;
}

/** Two projects: one Ready (Deployed, clean), one Blocked (unfixed Blocking finding). */
const PROJECTS_FIXTURE = [
    {
        id: 'payments-gateway',
        name: 'Payments Gateway',
        owner: 'A. Rao',
        stack: 'Java / Kafka',
        stage: 'Deployed',
        repoUrl: '',
        deployUrl: 'https://payments-gateway.example.com',
        steps: [
            { id: 'pg-1', command: '/spec', agent: 'Analyst', approvedBy: 'A. Rao', commit: 'abc1234', date: '2026-12-01T09:00:00Z', result: 'Passed' },
            { id: 'pg-2', command: '/build', agent: 'Implementer', approvedBy: 'A. Rao', commit: 'def5678', date: '2026-12-03T09:00:00Z', result: 'Passed' },
        ],
        gates: [
            { name: 'Typecheck', passed: true },
            { name: 'Lint', passed: true },
            { name: 'UI gate', passed: true },
            { name: 'Unit tests', passed: true },
        ],
        findings: [],
        changes: [],
    },
    {
        id: 'auth-migration',
        name: 'Auth Migration',
        owner: 'L. Tran',
        stack: 'Go',
        stage: 'Change',
        repoUrl: '',
        deployUrl: '',
        steps: [
            { id: 'am-1', command: '/spec', agent: 'Analyst', approvedBy: 'L. Tran', commit: '1111111', date: '2026-12-05T09:00:00Z', result: 'Passed' },
        ],
        gates: [
            { name: 'Typecheck', passed: true },
            { name: 'Lint', passed: true },
            { name: 'UI gate', passed: true },
            { name: 'Unit tests', passed: true },
        ],
        findings: [{ id: 'f1', severity: 'Blocking', title: 'x', fixed: false }],
        changes: [],
    },
];

describe('EmbeddedRoutes', () => {
    beforeEach(() => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({ summary: {}, services: [], projects: PROJECTS_FIXTURE })),
        );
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

    it('renders the portfolio index page with four tabs and no new sidebar entry', () => {
        renderAt('/');

        expect(screen.getByTestId('portfolio-page')).toBeInTheDocument();

        // The four portfolio tabs are labelled and the first is active.
        const tabs = screen.getByRole('navigation', { name: 'portfolio.tabs.label' });
        expect(tabs).toBeInTheDocument();
        const links = screen.getAllByRole('link');
        expect(links.map((l) => l.textContent)).toEqual([
            'portfolio.overview.tab',
            'portfolio.projects.tab',
            'portfolio.approvals.tab',
            'portfolio.releases.tab',
        ]);
        expect(screen.getByRole('link', { name: 'portfolio.overview.tab' })).toHaveAttribute(
            'aria-current',
            'page',
        );
        expect(screen.getByRole('link', { name: 'portfolio.projects.tab' })).not.toHaveAttribute(
            'aria-current',
        );
    });

    it('shows the Overview tiles on the default tab', async () => {
        renderAt('/');

        // Overview is the default active tab and shows the summary tiles.
        expect(await screen.findByText('portfolio.tiles.projects')).toBeInTheDocument();
        expect(screen.getByText('portfolio.tiles.avgScore')).toBeInTheDocument();
        expect(screen.getByTestId('overview-section')).toBeInTheDocument();
    });

    it('renders the trace page at /projects/:id without a sidebar entry', async () => {
        renderAt('/projects/payments-gateway');

        expect(await screen.findByTestId('trace-page')).toBeInTheDocument();

        // The trace page is not a nav item (showInNav: false).
        expect(NAV_ITEMS.map((item) => item.id)).not.toContain('trace');
    });

    it('shows the Approvals section on its tab', async () => {
        const user = userEvent.setup();
        renderAt('/');

        await user.click(
            await screen.findByRole('link', { name: 'portfolio.approvals.tab' }),
        );

        expect(await screen.findByTestId('approvals-section')).toBeInTheDocument();
    });

    it('shows the Releases section on its tab', async () => {
        const user = userEvent.setup();
        renderAt('/');

        await user.click(
            await screen.findByRole('link', { name: 'portfolio.releases.tab' }),
        );

        expect(await screen.findByTestId('releases-section')).toBeInTheDocument();
    });
});
