interface ImportMetaEnv {
    /** Backend REST API base URL — consumed by src/api/httpClient.ts */
    readonly VITE_API_BASE_URL: string;

    // Auth0 — standalone mode (ignored when embedded in the Global Shell)
    readonly VITE_AUTH0_DOMAIN: string;
    readonly VITE_AUTH0_CLIENT_ID: string;
    readonly VITE_AUTH0_AUDIENCE: string;

    /** Router basename when hosted under a subpath (GitHub Pages). Empty = '/'. */
    readonly VITE_BASENAME: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
