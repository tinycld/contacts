import { useApiSearch } from '@tinycld/core/lib/use-api-search'
import { useMemo } from 'react'

/** One search hit: the id of a matching contact, in the server's ranked order. */
export interface ContactSearchResult {
    id: string
}

/** One row of core's federated search response; this screen reads only its id. */
interface SearchRow {
    id: string
}

interface FederatedSearchResponse {
    rows: SearchRow[]
}

/**
 * Keep only each hit's id. The screen shows the live row with that id from its own
 * live list (filter-contacts.ts), so an edit, a star or a delete shows at once and a
 * hit with no live row is dropped; the hit's own columns would be a copy from the
 * moment of the search. The order is the server's rank; the screen does not re-sort.
 */
const extractResults = (response: unknown): ContactSearchResult[] =>
    ((response as FederatedSearchResponse).rows ?? []).map(row => ({ id: row.id }))

/**
 * Search contacts through core's federated endpoint, scoped to this package.
 *
 * Scoped rather than a contacts-only route: one search implementation serves the
 * palette, this screen, and the CLI, so a change to how a contact is matched or
 * ranked cannot apply to one of them and not the others.
 */
export function useContactSearch(query: string): UseContactSearchReturn {
    const options = useMemo(
        () => ({
            endpoint: '/api/search',
            extractResults,
            buildQueryParams: (q: string): Record<string, string> => ({
                q,
                pkg: 'contacts',
            }),
        }),
        []
    )

    const { results, isSearching } = useApiSearch<ContactSearchResult>(query, options)

    return { results, isSearching }
}

interface UseContactSearchReturn {
    results: ContactSearchResult[]
    isSearching: boolean
}
