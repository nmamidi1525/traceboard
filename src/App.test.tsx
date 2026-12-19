import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

const localizationProviderMock = vi.fn();
const themeProviderMock = vi.fn();

vi.mock('@gradera/platform-sdk/i18n', () => ({
    LocalizationProvider: ({ children, ...props }: { children: ReactNode }) => {
        localizationProviderMock(props);
        return <div data-testid="localization-provider">{children}</div>;
    },
}));

vi.mock('@gradera/platform-sdk/shell', () => ({
    ThemeProvider: ({ children, ...props }: { children: ReactNode }) => {
        themeProviderMock(props);
        return <div data-testid="theme-provider">{children}</div>;
    },
}));

describe('App', () => {
    it('wraps children with theme, localization and query providers', async () => {
        render(
            <App>
                <div>child content</div>
            </App>,
        );

        expect(screen.getByText('child content')).toBeInTheDocument();
        expect(screen.getByTestId('localization-provider')).toBeInTheDocument();
        expect(screen.getByTestId('theme-provider')).toBeInTheDocument();

        expect(themeProviderMock).toHaveBeenCalledWith(
            expect.objectContaining({
                defaultTheme: 'system',
                storageKey: 'traceboard-theme',
            }),
        );

        expect(localizationProviderMock).toHaveBeenCalledWith(
            expect.objectContaining({
                defaultLocale: 'en',
                supportedLocales: ['en', 'es'],
                domains: ['traceboard'],
                persistLocale: true,
                loadLocale: expect.any(Function),
            }),
        );

        const { loadLocale } = localizationProviderMock.mock.calls[0][0] as {
            loadLocale: (locale: string) => Promise<Record<string, Record<string, string>>>;
        };
        await expect(loadLocale('es')).resolves.toHaveProperty('traceboard');
        await expect(loadLocale('de')).resolves.toEqual({});
    });
});
