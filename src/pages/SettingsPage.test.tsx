import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const changeLocaleMock = vi.fn();
const setThemeMock = vi.fn();

const state: { theme: string; locale: string } = { theme: 'light', locale: 'en' };

vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => ({ t: (key: string) => key }),
    useLocale: () => ({ locale: state.locale, changeLocale: changeLocaleMock }),
}));

vi.mock('../shell-api', () => ({
    useShellApi: () => ({
        get theme() {
            return state.theme;
        },
        setTheme: setThemeMock,
        navigate: vi.fn(),
        profile: undefined,
        registerNavGroups: vi.fn(),
        setNotificationCount: vi.fn(),
    }),
}));

import { SettingsPage } from './SettingsPage';

describe('SettingsPage', () => {
    beforeEach(() => {
        state.theme = 'light';
        state.locale = 'en';
    });

    it('renders the page header and both preference groups', () => {
        const { container } = render(<SettingsPage />);

        expect(screen.getByTestId('settings-page')).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Settings');
        expect(container.querySelectorAll('fieldset')).toHaveLength(2);
        expect(screen.getByText('Theme')).toBeInTheDocument();
        expect(screen.getByText('Language')).toBeInTheDocument();
    });

    it('renders one UI-kit button per theme and per locale', () => {
        render(<SettingsPage />);

        for (const theme of ['light', 'dark', 'system']) {
            expect(screen.getByRole('button', { name: theme })).toBeInTheDocument();
        }
        expect(screen.getByRole('button', { name: 'English' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Español' })).toBeInTheDocument();
        expect(screen.getAllByRole('button')).toHaveLength(5);
    });

    it('marks the active theme and locale with aria-pressed and the primary variant', () => {
        render(<SettingsPage />);

        const active = screen.getByRole('button', { name: 'light' });
        expect(active).toHaveAttribute('aria-pressed', 'true');
        expect(active).toHaveClass('bg-primary');

        const inactive = screen.getByRole('button', { name: 'dark' });
        expect(inactive).toHaveAttribute('aria-pressed', 'false');
        expect(inactive).toHaveClass('bg-card');

        expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        expect(screen.getByRole('button', { name: 'Español' })).toHaveAttribute(
            'aria-pressed',
            'false',
        );
    });

    it('follows the shell api when a different theme is already active', () => {
        state.theme = 'dark';

        render(<SettingsPage />);

        expect(screen.getByRole('button', { name: 'dark' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        expect(screen.getByRole('button', { name: 'light' })).toHaveAttribute(
            'aria-pressed',
            'false',
        );
    });

    it('follows the locale context when a different locale is already active', () => {
        state.locale = 'es';

        render(<SettingsPage />);

        expect(screen.getByRole('button', { name: 'Español' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
    });

    it.each(['dark', 'system'])('writes the %s theme through the shell api', async (theme) => {
        const user = userEvent.setup();
        render(<SettingsPage />);

        await user.click(screen.getByRole('button', { name: theme }));

        expect(setThemeMock).toHaveBeenCalledWith(theme);
    });

    it('changes the locale through the localization context', async () => {
        const user = userEvent.setup();
        render(<SettingsPage />);

        await user.click(screen.getByRole('button', { name: 'Español' }));

        expect(changeLocaleMock).toHaveBeenCalledWith('es');
    });
});
