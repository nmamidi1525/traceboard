import React from 'react';
import type { ShellApi, ShellProfile, ShellTheme } from '@gradera/platform-sdk/shell';

// ---------------------------------------------------------------------------
// ShellApi React context
// ---------------------------------------------------------------------------

/**
 * React context carrying the ShellApi instance for the whole app tree.
 *
 * Two producers fill it:
 *   - standalone → AuthenticatedApp.tsx creates a stub from the Auth0 profile
 *   - embedded   → Console.tsx forwards the host shell's real ShellApi
 *
 * Consumed via useShellApi() — never read the context directly.
 */
export const ShellApiContext = React.createContext<ShellApi | undefined>(undefined);

/**
 * Returns the nearest ShellApi from context.
 * Falls back to the stub implementation when no provider is present (e.g. tests).
 */
export function useShellApi(): ShellApi {
    const ctx = React.useContext(ShellApiContext);
    return ctx ?? createShellApiStub();
}

// ---------------------------------------------------------------------------
// Stub implementation — used for standalone mode and unit tests
// ---------------------------------------------------------------------------

const THEME_STORAGE_KEY = 'traceboard-theme';

/**
 * Creates a ShellApi that works without a host shell.
 *
 * navigate             → window.history.pushState (keeps the URL in sync)
 * theme                → reads from / writes to localStorage under
 *                        "traceboard-theme" (same key the Global Shell
 *                        uses, so the preference survives a switch between modes)
 * profile              → Auth0 user when provided; undefined otherwise (tests)
 * registerNavGroups    → no-op (this app renders its own sidebar in standalone mode)
 * setNotificationCount → no-op (logged to console)
 *
 * @param profile - Optional ShellProfile from Auth0 (see AuthenticatedApp.tsx).
 */
export function createShellApiStub(profile?: ShellProfile): ShellApi {
    const resolvedTheme = (): Exclude<ShellTheme, 'system'> => {
        if (globalThis.window === undefined) return 'light';
        const stored = localStorage.getItem(THEME_STORAGE_KEY) as ShellTheme | null;
        if (stored === 'dark') return 'dark';
        if (stored === 'light') return 'light';
        return globalThis.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    };

    return {
        get theme() {
            return resolvedTheme();
        },
        setTheme(theme: ShellTheme) {
            if (globalThis.window !== undefined) {
                localStorage.setItem(THEME_STORAGE_KEY, theme);
            }
        },
        navigate(path: string) {
            globalThis.history.pushState(null, '', path);
        },
        get profile() {
            return profile;
        },
        registerNavGroups(appId, groups) {
            console.debug('[ShellApiStub] registerNavGroups', { appId, groups });
        },
        setNotificationCount(appId, count) {
            console.debug('[ShellApiStub] setNotificationCount', { appId, count });
        },
    };
}
