/**
 * Pure contact-list filtering, extracted from useContactList so it can be unit
 * tested without the pbtsdb / org-scope hook surface. This is the logic that
 * decides which contacts are visible given the active scope (favorites / label),
 * the current search term, and whether the server-search path is active.
 *
 * Invariant the tests pin down: the favorites/label/deleted scope is applied to
 * BOTH the live list and the server-search results, so toggling search on/off
 * only ever changes the set by the search term — never drops in-scope contacts
 * and never leaks out-of-scope ones (e.g. live contacts into the Deleted view).
 */

export interface FilterableContact {
    id: string
    first_name: string
    last_name: string
    email: string
    company: string
    phone: string
    favorite: boolean
    deleted_at: string
}

export interface ContactFilterParams {
    /** The caller's own contacts from the live query: live rows, or soft-deleted rows in the Deleted view. */
    contacts: FilterableContact[] | undefined
    /** Ranked hits (contact ids) from the server FTS search, when active. */
    serverSearchResults: { id: string }[] | undefined
    /** True when the search term is long enough to use the server path. */
    useServerSearch: boolean
    /** Raw search box value. */
    searchQuery: string
    /** Active route filter, e.g. 'favorites' | 'deleted'. */
    filter?: string
    /** Contact ids assigned the active label, or null when no label scope. */
    contactIdsForLabel: Set<string> | null
}

// The server search answers once per query: it gives the matches and their
// rank, but its rows do not change when the user acts on one. The live list
// does. So each hit shows the live row with that id, in the server's order, and
// a hit the live list no longer holds (soft-deleted, permanently deleted) is
// dropped. Without this a contact deleted from a search result stayed on
// screen until the next search.
function liveRowsForHits(
    hits: { id: string }[] | undefined,
    contacts: FilterableContact[] | undefined
): FilterableContact[] {
    const live = new Map((contacts ?? []).map(c => [c.id, c]))
    return (hits ?? []).flatMap(hit => {
        const row = live.get(hit.id)
        return row ? [row] : []
    })
}

export function filterContacts(params: ContactFilterParams): FilterableContact[] {
    const {
        contacts,
        serverSearchResults,
        useServerSearch,
        searchQuery,
        filter,
        contactIdsForLabel,
    } = params

    // The Deleted view always searches the client list. The federated search
    // source returns only live contacts, so taking the server path here would
    // intersect "not deleted" with "must be deleted" and render an empty list
    // for every query — searching the Trash would look broken rather than
    // unsupported. The client list already holds the soft-deleted rows.
    const serverPath = useServerSearch && filter !== 'deleted'
    let list: FilterableContact[] = serverPath
        ? liveRowsForHits(serverSearchResults, contacts)
        : (contacts ?? [])

    if (filter === 'favorites') {
        list = list.filter(c => c.favorite)
    }

    // The Deleted view shows only soft-deleted contacts; every other view shows
    // only live ones. The server-search source returns only live rows and the
    // client list is already queried by deleted state, but enforce it here too so
    // neither path can leak the wrong set.
    if (filter === 'deleted') {
        list = list.filter(c => c.deleted_at !== '')
    } else {
        list = list.filter(c => c.deleted_at === '')
    }

    if (contactIdsForLabel) {
        list = list.filter(c => contactIdsForLabel.has(c.id))
    }

    // The server path has already matched the term; every client-list path needs
    // the text filter — 1-char queries below the server threshold, and the
    // Deleted view, which never uses the server path.
    const q = searchQuery.trim().toLowerCase()
    if (!serverPath && q) {
        list = list.filter(c => {
            const fullName = `${c.first_name} ${c.last_name}`.toLowerCase()
            return (
                fullName.includes(q) ||
                c.email?.toLowerCase().includes(q) ||
                c.company?.toLowerCase().includes(q)
            )
        })
    }

    return list
}
