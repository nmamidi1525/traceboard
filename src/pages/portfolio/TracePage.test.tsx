import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessTokenResolver } from '../../api/httpClient';
import { TracePage } from './TracePage';

vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => ({ t: (key: string) => key }),
    useLocale: () => ({ locale: 'en', changeLocale: vi.fn() }),
}));

const paramsState: { id?: string } = { id: 'payments-gateway' };
vi.mock('react-router', async (importOriginal) => {
    const actual = await importOriginal<typeof import('react-router')>();
    return { ...actual, useParams: () => paramsState };
});

const shellNavigateSpy = vi.fn();
vi.mock('../../shell-api', () => ({
    useShellApi: () => ({ navigate: shellNavigateSpy, theme: 'light', setTheme: vi.fn() }),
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
                { id: 'pg-spec', command: '/spec', agent: 'Analyst', approvedBy: 'A. Rao', commit: 'a1b2c3d', date: '2026-12-01T09:00:00Z', result: 'Passed' },
                { id: 'pg-deploy', command: '/deploy', agent: 'Implementer', approvedBy: 'A. Rao', commit: '7b8c9d0', date: '2026-12-10T09:00:00Z', result: 'Passed' },
            ],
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
            steps: [],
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

describe('TracePage (R9)', () => {
    beforeEach(() => {
        setAccessTokenResolver(null);
        shellNavigateSpy.mockClear();
            paramsState.id = 'payments-gateway';
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(JSON_PROJECTS)));
    });

    afterEach(() => {
        setAccessTokenResolver(null);
        vi.unstubAllGlobals();
    });

    it('renders the steps in order with command, agent, approver, commit, date and result', async () => {
        render(<TracePage />, { wrapper: Wrapper });

        const page = await screen.findByTestId('trace-page');
            await screen.findByTestId('trace-timeline');

        const items = within(page).getAllByRole('listitem');
        expect(items).toHaveLength(2);

        // Ordered oldest → newest: /spec then /deploy.
        expect(within(items[0]).getByText('/spec')).toBeInTheDocument();
        expect(within(items[1]).getByText('/deploy')).toBeInTheDocument();

        // Each step shows command, agent, approver, commit and result.
        expect(within(items[0]).getByText('Analyst')).toBeInTheDocument();
        expect(within(items[0]).getByText('A. Rao')).toBeInTheDocument();
        expect(within(items[0]).getByText('a1b2c3d')).toBeInTheDocument();
        expect(within(items[0]).getByText('Passed')).toBeInTheDocument();
        expect(within(items[0]).getByText('2026-12-01')).toBeInTheDocument();
    });

    it('navigates back to the projects tab from the back button', async () => {
        const user = userEvent.setup();
        render(<TracePage />, { wrapper: Wrapper });

            const back = await screen.findByRole('button', { name: 'portfolio.trace.back' });

            await user.click(back);

        expect(shellNavigateSpy).toHaveBeenCalledWith('/');
    });

    it('shows the empty state for an unknown project id', async () => {
            paramsState.id = 'nope';

        render(<TracePage />, { wrapper: Wrapper });

        expect(await screen.findByText('portfolio.trace.notFound')).toBeInTheDocument();
        expect(screen.queryByTestId('trace-timeline')).not.toBeInTheDocument();
    });
});