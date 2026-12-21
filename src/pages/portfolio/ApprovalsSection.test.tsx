import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessTokenResolver } from '../../api/httpClient';
import { ApprovalsSection } from './ApprovalsSection';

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
                { id: 'pg-2', command: '/build', agent: 'Implementer', approvedBy: undefined, commit: 'def5678', date: '2026-12-03T09:00:00Z', result: 'Passed' },
            ],
            gates: [],
            findings: [],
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

describe('ApprovalsSection (R10)', () => {
    beforeEach(() => {
        setAccessTokenResolver(null);
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(JSON_PROJECTS)));
    });

    afterEach(() => {
        setAccessTokenResolver(null);
        vi.unstubAllGlobals();
    });

    it('renders every step with its approver and when', async () => {
        render(<ApprovalsSection />, { wrapper: Wrapper });

        const section = await screen.findByTestId('approvals-section');
        await screen.findByTestId('approvals-list');

        const items = within(section).getAllByRole('listitem');
        expect(items).toHaveLength(2);

        // Approved step shows the person.
        expect(within(items[0]).getByText('A. Rao')).toBeInTheDocument();
        expect(within(items[0]).getByText('2026-12-01')).toBeInTheDocument();

        // Pending step shows the awaiting-approval placeholder.
        expect(within(items[1]).getByText('portfolio.approvals.pending')).toBeInTheDocument();
    });

    it('shows the empty state when there are no steps', async () => {
        const noSteps = {
            projects: [{ ...JSON_PROJECTS.projects[0], steps: [] }],
        };
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(noSteps)));

        render(<ApprovalsSection />, { wrapper: Wrapper });

        expect(await screen.findByText('portfolio.approvals.empty')).toBeInTheDocument();
        expect(screen.queryByTestId('approvals-list')).not.toBeInTheDocument();
    });
});