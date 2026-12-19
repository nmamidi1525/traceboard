import { useMemo } from 'react';
import { RouterProvider } from 'react-router';
import { useAccessToken, useAuthProfile } from '@gradera/platform-sdk/auth';
import { App } from './App';
import { router } from './routes/browserRouter';
import { ShellApiContext, createShellApiStub } from './shell-api';
import { setAccessTokenResolver } from './api/httpClient';

/**
 * Reads the Auth0 user profile (available once Auth0ShellProvider has authenticated
 * the user), registers the token resolver used by the REST client, and renders the
 * standalone router.
 *
 * Must be rendered inside Auth0ShellProvider.
 *
 * Standalone mode only — when embedded in the host shell,
 * Console.tsx is the MF entry and this file is never loaded.
 */
export function AuthenticatedApp() {
    const profile = useAuthProfile();
    const getAccessToken = useAccessToken();

    const shellApi = useMemo(() => createShellApiStub(profile), [profile]);

    // Register the Auth0 token resolver once so every fetch made by
    // src/api/httpClient.ts carries a fresh Bearer token.
    useMemo(() => setAccessTokenResolver(getAccessToken), [getAccessToken]);

    return (
        <ShellApiContext.Provider value={shellApi}>
            <App>
                <RouterProvider router={router} />
            </App>
        </ShellApiContext.Provider>
    );
}
