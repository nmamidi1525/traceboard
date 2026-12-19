import { describe, expect, it } from 'vitest';
import catalog from './api-catalog.json';
import { ENDPOINTS, endpointIds, resolveEndpoint, type CatalogEndpoint } from './apiCatalog';

const RAW_ENDPOINTS = (catalog as { endpoints: CatalogEndpoint[] }).endpoints;

describe('resolveEndpoint', () => {
    it('resolves a declared id to its full declaration', () => {
        const endpoint = resolveEndpoint('dashboard-summary');

        expect(endpoint).toBeDefined();
        expect(endpoint?.id).toBe('dashboard-summary');
        expect(endpoint?.path).toBe('/api/dashboard-summary.json');
        expect(endpoint?.method).toBe('GET');
    });

    it.each(RAW_ENDPOINTS.map((endpoint) => endpoint.id))('resolves "%s"', (id) => {
        expect(resolveEndpoint(id)?.id).toBe(id);
    });

    it('returns the object from the catalog rather than a copy', () => {
        expect(resolveEndpoint('service-catalog')).toStrictEqual(
            RAW_ENDPOINTS.find((endpoint) => endpoint.id === 'service-catalog'),
        );
    });

    it('returns undefined for an id that is not declared', () => {
        expect(resolveEndpoint('not-in-the-catalog')).toBeUndefined();
        expect(resolveEndpoint('')).toBeUndefined();
    });
});

describe('endpointIds', () => {
    it('matches the ids in api-catalog.json, in order', () => {
        expect(endpointIds()).toEqual(RAW_ENDPOINTS.map((endpoint) => endpoint.id));
    });

    it('returns a fresh array each call so callers cannot mutate the catalog', () => {
        const first = endpointIds();
        const second = endpointIds();

        expect(first).toEqual(second);
        expect(first).not.toBe(second);
    });

    it('contains no duplicates', () => {
        const ids = endpointIds();

        expect(new Set(ids).size).toBe(ids.length);
    });
});

describe('the catalog itself', () => {
    it('exposes the parsed endpoints', () => {
        expect(ENDPOINTS).toStrictEqual(RAW_ENDPOINTS);
        expect(ENDPOINTS.length).toBeGreaterThan(0);
    });

    it('gives every endpoint an id, an absolute path, a method and a description', () => {
        for (const endpoint of ENDPOINTS) {
            expect(endpoint.id, 'missing id').toBeTruthy();
            expect(endpoint.path.startsWith('/'), `${endpoint.id} path is not absolute`).toBe(true);
            expect(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).toContain(endpoint.method);
            expect(endpoint.description, `${endpoint.id} has no description`).toBeTruthy();
        }
    });
});
