import React from 'react';
import { LocalizationProvider } from '@gradera/platform-sdk/i18n';
import { ThemeProvider } from '@gradera/platform-sdk/shell';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './api/queryClient';
import messagesEN from '../public/locales/en/traceboard.json';
import messagesES from '../public/locales/es/traceboard.json';

const SEED_MESSAGES = {
    'traceboard': messagesEN as Record<string, string>,
};

const CATALOGS: Record<string, Record<string, Record<string, string>>> = {
    en: { 'traceboard': messagesEN as Record<string, string> },
    es: { 'traceboard': messagesES as Record<string, string> },
};

const loadLocale = async (locale: string): Promise<Record<string, Record<string, string>>> =>
    CATALOGS[locale] ?? {};

interface AppProps {
    children: React.ReactNode;
}

/**
 * Standalone provider stack — this SPA owns the page.
 *
 * Order matters:
 *   1. ThemeProvider        — sets data-theme on <html>; must be mounted exactly once.
 *   2. LocalizationProvider — owns locale state and the message catalogs.
 *   3. QueryClientProvider  — TanStack Query cache for all REST calls.
 *
 * When this app is loaded as a Module Federation remote by the Global Shell,
 * this component is NOT used: Console.tsx mounts
 * MicroAppNamespaceProvider into the shell's existing LocalizationProvider and
 * relies on the shell's ThemeProvider instead. Because @gradera/platform-sdk is
 * an MF singleton, the two modes share the same underlying module instance.
 */
export function App({ children }: Readonly<AppProps>) {
    return (
        <ThemeProvider storageKey="traceboard-theme" defaultTheme="system">
            <LocalizationProvider
                defaultLocale="en"
                supportedLocales={['en', 'es']}
                availableLocales={[
                    { code: 'en', label: 'English' },
                    { code: 'es', label: 'Español' },
                ]}
                domains={['traceboard']}
                messages={SEED_MESSAGES}
                loadLocale={loadLocale}
                persistLocale
            >
                <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
            </LocalizationProvider>
        </ThemeProvider>
    );
}
