import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessTokenResolver } from '../../api/httpClient';
import { ProjectsSection } from './ProjectsSection';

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
    return (
        <MemoryRouter>
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        </MemoryRouter>
    );
}

const navigateSpy = vi.fn();
vi.mock('react-router', async (importOriginal) => {
    const actual = await importOriginal<typeof import('react-router')>();
    return { ...actual, useNavigate: () => navigateSpy };
});

describe('ProjectsSection (R8)', () => {
    beforeEach(() => {
        setAccessTokenResolver(null);
        navigateSpy.mockClear();
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(JSON_PROJECTS)));
    });

    afterEach(() => {
        setAccessTokenResolver(null);
        vi.unstubAllGlobals();
    });

    it('renders a card per project with score, stage and verdict badge', async () => {
        render(<ProjectsSection />, { wrapper: Wrapper });

        const section = await screen.findByTestId('projects-section');

            // Two cards, each titled with the project name.
            expect(within(section).getByText('Payments Gateway')).toBeInTheDocument();
            expect(within(section).getByText('Auth Migration')).toBeInTheDocument();

            // Stage is shown on each card.
            expect(within(section).getByText('Deployed')).toBeInTheDocument();
            expect(within(section).getByText('Change')).toBeInTheDocument();

            // Verdict badges: Payments Gateway is Ready (key label), Auth Migration Blocked.
            const readyBadge = within(section).getByTestId('project-verdict-payments-gateway');
            expect(readyBadge).toHaveTextContent('portfolio.verdict.ready');

            const blockedBadge = within(section).getByTestId('project-verdict-auth-migration');
            expect(blockedBadge).toHaveTextContent('portfolio.verdict.blocked');
        });

        it('navigates to the trace page when a card is clicked', async () => {
            const user = userEvent.setup();
            render(<ProjectsSection />, { wrapper: Wrapper });

            const section = await screen.findByTestId('projects-section');

            await user.click(within(section).getByText('Auth Migration'));

            await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/projects/auth-migration'));
    });
});