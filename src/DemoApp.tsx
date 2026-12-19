import { useMemo } from 'react';
import type { ShellProfile } from '@gradera/platform-sdk/shell';
import { RouterProvider } from 'react-router';
import { App } from './App';
import { router } from './routes/browserRouter';
import { ShellApiContext, createShellApiStub } from './shell-api';

/**
 * Standalone DEMO mode: used when VITE_AUTH0_DOMAIN is empty (for example the
 * public GitHub Pages deployment). No login; a fictional demo user only.
 */
export function DemoApp() {
    const shellApi = useMemo(
        () => createShellApiStub({ name: 'Demo User', email: 'demo@example.com' } as unknown as ShellProfile),
        []
    );
    return (
        <ShellApiContext.Provider value={shellApi}>
            <App>
                <RouterProvider router={router} />
            </App>
        </ShellApiContext.Provider>
    );
}
