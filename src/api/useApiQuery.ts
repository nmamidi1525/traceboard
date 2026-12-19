import { useMutation, useQuery, type UseMutationOptions, type UseQueryOptions } from '@tanstack/react-query';
import { api, type ApiError, type ApiRequestOptions } from './httpClient';

/**
 * Thin, typed wrappers around TanStack Query bound to the REST client.
 *
 * Prefer these over calling `useQuery` with a bare `fetch` so that auth headers,
 * base URL resolution, JSON parsing and ApiError shaping stay in one place.
 *
 * Example:
 * ```tsx
 * interface Order { id: string; status: string }
 *
 * const { data, isLoading, error } = useApiQuery<Order[]>(['orders'], '/orders');
 * const createOrder = useApiMutation<Order, { sku: string }>('/orders');
 * ```
 */

type QueryOptions<T> = Omit<UseQueryOptions<T, ApiError>, 'queryKey' | 'queryFn'>;

export function useApiQuery<T>(
    queryKey: readonly unknown[],
    path: string,
    requestOptions?: ApiRequestOptions,
    options?: QueryOptions<T>
) {
    return useQuery<T, ApiError>({
        queryKey,
        queryFn: () => api.get<T>(path, requestOptions),
        ...options,
    });
}

type MutationOptions<TData, TVariables> = Omit<
    UseMutationOptions<TData, ApiError, TVariables>,
    'mutationFn'
>;

export function useApiMutation<TData, TVariables = void>(
    path: string,
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'POST',
    options?: MutationOptions<TData, TVariables>
) {
    return useMutation<TData, ApiError, TVariables>({
        mutationFn: (variables: TVariables) => {
            switch (method) {
                case 'PUT':
                    return api.put<TData>(path, variables);
                case 'PATCH':
                    return api.patch<TData>(path, variables);
                case 'DELETE':
                    return api.delete<TData>(path);
                default:
                    return api.post<TData>(path, variables);
            }
        },
        ...options,
    });
}
