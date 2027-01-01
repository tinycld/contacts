// The sorts of the list. Only a name can sort it: the server window holds each row that ties in the first order term, so
// a sort by a field with many equal or empty values (company, email, phone) reads all of them, and fails above 10,000.
// This is a limit of Ferrobase: a live read fails above 10,000 rows (G195). The other sorts need a change of that

export type SortField = 'first_name' | 'last_name'
export type SortDirection = 'asc' | 'desc'

export interface Sort {
    sortField: SortField
    sortDirection: SortDirection
}

export const DEFAULT_SORT: Sort = { sortField: 'first_name', sortDirection: 'asc' }

/** The sort that the device saved, or the default when the menu does not have it. */
export function savedSortOf(saved: unknown): Sort {
    const { sortField, sortDirection } = (saved ?? {}) as Partial<Record<keyof Sort, unknown>>
    if (sortField !== 'first_name' && sortField !== 'last_name') return DEFAULT_SORT
    if (sortDirection !== 'asc' && sortDirection !== 'desc') return DEFAULT_SORT
    return { sortField, sortDirection }
}
