import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { ShellApi } from '@gradera/platform-sdk/shell';
import { MicroAppNamespaceProvider } from '@gradera/platform-sdk/i18n';
import { QueryClientProvider } from '@tanstack/react-query';
import '@gradera/platform-sdk/shell/styles.css';
import './index.css';

// Statically import locale catalogs so translations are available instantly,
// regardless of which origin this app is served from (shell vs standalone).
import messagesEN from '../public/locales/en/traceboard.json';
import messagesES from '../public/locales/es/traceboard.json';

import { queryClient } from './api/queryClient';
import { ErrorBoundary } from './layout/ErrorBoundary';
import { NavTabs } from './components/ui';
import { I18N_DOMAIN, NAV_GROUP_LABEL, NAV_ITEMS, isNavItemActive, navHref } from './navigation';
import { EmbeddedRoutes } from './routes';
import { ShellApiContext } from './shell-api';

const CATALOGS: Record<string, Record<string, Record<string, string>>> = {
    en: { 'traceboard': messagesEN as Record<string, string> },
    es: { 'traceboard': messagesES as Record<string, string> },
};

const loadLocale = async (locale: string): Promise<Record<string, Record<string, string>>> =>
    CATALOGS[locale] ?? {};

/**
 * Registers this app's sidebar nav groups in the host shell.
 *
 * Both render modes read the SAME source, `NAV_ITEMS`, derived from
 * `src/app.manifest.json`, so the standalone sidebar and the host shell's
 * sidebar can never disagree about what pages exist.
 *
 * Labels are the manifest's own strings. This deliberately does NOT call
 * `useTranslations`: the host cannot translate our keys anyway, and keeping the
 * embedded entry free of i18n lookups removes a whole class of runtime failure
 * from the hardest path to debug. Run `pnpm ui:i18n-sync` to keep the catalogs
 * in step with the manifest.
 */
function NavRegistrar({ shellApi }: Readonly<{ shellApi: ShellApi }>) {
    useEffect(() => {
        shellApi.registerNavGroups('traceboard', [
            {
                id: 'traceboard-main',
                label: NAV_GROUP_LABEL,
                items: NAV_ITEMS.map((item) => ({
                    id: 'traceboard-' + item.id,
                    label: item.label,
                    href: navHref(item.path, true),
                    iconName: item.iconName,
                })),
            },
        ]);

        // Deregister when this remote unmounts so the shell's sidebar stays clean.
        return () => {
            shellApi.registerNavGroups('traceboard', []);
        };
    }, [shellApi]);

    return null;
}

/**
 * Page navigation for embedded mode.
 *
 * The Global Shell allocates one sidebar entry per registered app and its
 * `registerNavGroups` is a no-op, so the shell sidebar can never list this
 * app's individual pages. This renders them inside the app's own content area
 * instead, from the same `NAV_ITEMS` the standalone sidebar uses.
 *
 * Hidden when there is only one page: a single tab is noise.
 */
function EmbeddedNav() {
    const { pathname } = useLocation();
    const navigate = useNavigate();

    if (NAV_ITEMS.length < 2) return null;

    return (
        <NavTabs
            ariaLabel="TraceBoard pages"
            onNavigate={(href) => navigate(href)}
            items={NAV_ITEMS.map((item) => ({
                id: item.id,
                label: item.label,
                href: navHref(item.path, true),
                iconName: item.iconName,
                active: isNavItemActive(item.path, pathname, true),
            }))}
        />
    );
}

export interface ConsoleProps {
    /**
     * ShellApi instance injected by the host shell via Module Federation.
     *
     * Host usage (platform-global-shell):
     * ```tsx
     * const RemoteConsole = React.lazy(
     *   () => import('traceboard/Console')
     * );
     * <RemoteConsole shellApi={shellApiInstance} />
     * ```
     */
    shellApi: ShellApi;
}

/**
 * Module Federation exposed entry point for TraceBoard.
 *
 * This is the EMBEDDED surface only. The standalone application entry is
 * `bootstrap.tsx`, which renders its own ShellLayout, ThemeProvider,
 * LocalizationProvider and RouterProvider.
 *
 * What this component does, and deliberately does not do:
 *
 *  ✔ Forwards the host's ShellApi through ShellApiContext.
 *  ✔ Registers this app's sidebar nav groups in the host shell (NavRegistrar).
 *  ✔ Mounts MicroAppNamespaceProvider — registers this app's i18n domain into
 *    the HOST's existing LocalizationProvider so shell language changes
 *    propagate here automatically.
 *  ✔ Provides the shared TanStack Query cache.
 *  ✔ Wraps everything in an ErrorBoundary so a crash here degrades to a panel
 *    instead of taking down the whole shell.
 *
 *  ✘ No ThemeProvider — the shell mounts exactly one as an MF singleton; a
 *    second instance fights over `data-theme` on <html>.
 *  ✘ No LocalizationProvider — that would create a second, disconnected locale
 *    state. Use MicroAppNamespaceProvider.
 *  ✘ No RouterProvider — the shell owns the router; React Router v7 throws on
 *    a nested RouterProvider.
 *  ✘ No ShellLayout — the shell already renders the TopBar and Sidebar.
 */
export default function Console({ shellApi }: Readonly<ConsoleProps>) {
    return (
        <ErrorBoundary label="Console">
            <MicroAppNamespaceProvider
                appName="traceboard"
                domains={[I18N_DOMAIN]}
                loadLocale={loadLocale}
                cacheCatalogs={false}
            >
                <ShellApiContext.Provider value={shellApi}>
                    <QueryClientProvider client={queryClient}>
                        <NavRegistrar shellApi={shellApi} />
                        <EmbeddedNav />
                        <EmbeddedRoutes />
                    </QueryClientProvider>
                </ShellApiContext.Provider>
            </MicroAppNamespaceProvider>
        </ErrorBoundary>
    );
}
