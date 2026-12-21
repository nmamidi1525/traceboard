import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessTokenResolver } from '../../api/httpClient';
import { OverviewSection } from './OverviewSection';

vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => ({ t: (key: string) => key }),
    useLocale: () => ({ locale: 'en', changeLocale: vi.fn() }),
}));

const JSON_PROJECTS = {
    projects: [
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
    ],
};

function jsonResponse(body: unknown) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function renderOverview(mockBody: unknown = JSON_PROJECTS) {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(mockBody)));
    return render(<OverviewSection />, { wrapper: Wrapper });
}

describe('OverviewSection (R7)', () => {
    beforeEach(() => {
        setAccessTokenResolver(null);
    });

    afterEach(() => {
        setAccessTokenResolver(null);
        vi.unstubAllGlobals();
    });

    it('renders five summary tiles with the correct derived numbers', async () => {
        renderOverview();

            const section = await screen.findByTestId('overview-section');
            await screen.findByText('portfolio.tiles.avgScore'); // data resolved, tiles painted

            // Every tile label is present.
        expect(within(section).getByText('portfolio.tiles.projects')).toBeInTheDocument();
        expect(within(section).getByText('portfolio.tiles.ready')).toBeInTheDocument();
        expect(within(section).getByText('portfolio.tiles.needsAttention')).toBeInTheDocument();
        expect(within(section).getByText('portfolio.tiles.blocked')).toBeInTheDocument();
        expect(within(section).getByText('portfolio.tiles.avgScore')).toBeInTheDocument();

            // Values: projects = 2, average = 90, and the verdict counts are 1 ready,
            // 1 blocked and 0 needs attention (deriveVerdict + deriveScore).
        expect(within(section).getAllByText('2')).toHaveLength(1);
        expect(within(section).getByText('90')).toBeInTheDocument();
            expect(within(section).getAllByText('1')).toHaveLength(2); // ready + blocked
            expect(within(section).getByText('0')).toBeInTheDocument(); // needs attention
    });

    it('shows a recent-activity list of the latest steps, newest first, with person/date', async () => {
        renderOverview();

            const section = await screen.findByTestId('overview-section');
        await screen.findByTestId('recent-activity');

        const items = within(section).getAllByRole('listitem');
        expect(items).toHaveLength(3); // payments-gateway 2 steps + auth-migration 1 step

        // Newest step (2026-12-05, Auth Migration) is first.
        expect(items[0]).toHaveTextContent('Auth Migration');
        expect(items[0]).toHaveTextContent('L. Tran');
        expect(items[0]).toHaveTextContent('2026-12-05');
    });

    it('shows the empty state when no project has steps', async () => {
        renderOverview({ projects: [{ ...JSON_PROJECTS.projects[0], steps: [] }] });

            const section = await screen.findByTestId('overview-section');
        await screen.findByText('portfolio.recent.empty');

        expect(within(section).queryAllByRole('listitem')).toHaveLength(0);
    });

        it('shows the error state when the endpoint fails', async () => {
            vi.stubGlobal(
                'fetch',
                vi.fn(async () => new Response('boom', { status: 500, headers: { 'content-type': 'text/plain' } })),
            );
            render(<OverviewSection />, { wrapper: Wrapper });

            expect(await screen.findByRole('alert')).toHaveTextContent('error.title');
            expect(screen.queryByTestId('overview-section')).not.toBeInTheDocument();
        });
});