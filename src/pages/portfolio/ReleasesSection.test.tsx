import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessTokenResolver } from '../../api/httpClient';
import { ReleasesSection } from './ReleasesSection';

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
            steps: [{ id: 'pg-1', command: '/spec', agent: 'Analyst', approvedBy: 'A. Rao', commit: 'abc1234', date: '2026-12-01T09:00:00Z', result: 'Passed' }],
            gates: [{ name: 'Typecheck', passed: true }],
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
            steps: [{ id: 'am-1', command: '/spec', agent: 'Analyst', approvedBy: 'L. Tran', commit: '1111111', date: '2026-12-05T09:00:00Z', result: 'Passed' }],
            gates: [{ name: 'Typecheck', passed: true }],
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

describe('ReleasesSection (R11)', () => {
    beforeEach(() => {
        setAccessTokenResolver(null);
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(JSON_PROJECTS)));
    });

    afterEach(() => {
        setAccessTokenResolver(null);
        vi.unstubAllGlobals();
    });

    it('lists only ready/deployed projects with their deploy link', async () => {
        render(<ReleasesSection />, { wrapper: Wrapper });

        const section = await screen.findByTestId('releases-section');
        await screen.findByTestId('releases-list');

        const items = within(section).getAllByRole('listitem');
        // Payments Gateway is Deployed → releasable; Auth Migration is Blocked → excluded.
        expect(items).toHaveLength(1);

        expect(within(items[0]).getByText('Payments Gateway')).toBeInTheDocument();

        const link = within(items[0]).getByRole('link', {
            name: 'portfolio.releases.deployLink',
        });
        expect(link).toHaveAttribute('href', 'https://payments-gateway.example.com');
    });

    it('shows the empty state when nothing is releasable', async () => {
        const onlyBlocked = { projects: [JSON_PROJECTS.projects[1]] };
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(onlyBlocked)));

        render(<ReleasesSection />, { wrapper: Wrapper });

        expect(await screen.findByText('portfolio.releases.empty')).toBeInTheDocument();
        expect(screen.queryByTestId('releases-list')).not.toBeInTheDocument();
    });
});