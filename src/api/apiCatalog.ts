import catalog from './api-catalog.json';

export interface CatalogEndpoint {
    id: string;
    path: string;
    method: string;
    description: string;
    returns?: string;
    select?: string;
    fields?: string[];
    accepts?: string[];
}

// Frozen: the catalog is configuration, not mutable state. Handing out the
// live array would let any consumer rewrite endpoints for the whole process.
const ENDPOINTS: readonly CatalogEndpoint[] = Object.freeze(
    (catalog as { endpoints: CatalogEndpoint[] }).endpoints.map((e) => Object.freeze({ ...e }))
);

/**
 * Resolves a manifest binding's endpoint id to its declaration.
 *
 * Manifest blocks reference endpoints by id, never by URL. That indirection is
 * what lets the catalog be regenerated from the platform knowledge hub later
 * without touching a single page.
 */
export function resolveEndpoint(id: string): CatalogEndpoint | undefined {
    return ENDPOINTS.find((endpoint) => endpoint.id === id);
}

/** All declared endpoint ids — used by `pnpm ui:verify` to reject typos. */
export function endpointIds(): string[] {
    return ENDPOINTS.map((endpoint) => endpoint.id);
}

export { ENDPOINTS };
