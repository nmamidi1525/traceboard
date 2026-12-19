/**
 * Ambient module declaration for @gradera/platform-sdk/auth.
 *
 * Provides full type safety for the auth subpath.
 * IMPORTANT: imports must be inside the declare module block (not at the top).
 * Top-level imports turn this into a module file, making declare module an
 * augmentation rather than an ambient declaration — TypeScript ignores it.
 */
declare module '@gradera/platform-sdk/auth' {
    import type { ReactNode } from 'react';
    import type { ShellApi, ShellProfile } from '@gradera/platform-sdk/shell';

    export interface Auth0ShellProviderProps {
        /** Auth0 tenant domain, e.g. `dev-abc123.us.auth0.com` */
        domain: string;
        /** Auth0 SPA application Client ID */
        clientId: string;
        /** API audience identifier configured in Auth0 Dashboard -> APIs */
        audience: string;
        /** Login redirect URI. Defaults to `window.location.origin` */
        redirectUri?: string;
        children: ReactNode;
    }

    /**
     * Wraps the standalone app with Auth0 Universal Login.
     * Standalone entry points (bootstrap.tsx) only — do NOT use in MF-exposed components.
     */
    export function Auth0ShellProvider(props: Auth0ShellProviderProps): JSX.Element | null;

    /**
     * Returns a function that resolves a fresh access token scoped to the API audience.
     * Must be called inside Auth0ShellProvider.
     */
    export function useAccessToken(): () => Promise<string>;

    /**
     * Returns the authenticated user as a ShellProfile, or undefined when unauthenticated.
     * Must be called inside Auth0ShellProvider.
     */
    export function useAuthProfile(): ShellProfile | undefined;

    /**
     * Builds a ShellApi stub populated with the Auth0 user profile.
     */
    export function createAuth0ShellApi(profile: ShellProfile | undefined): ShellApi;
}
