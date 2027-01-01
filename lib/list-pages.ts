// The sizes of the list and of the search, and the numbers that go with them.

export const PAGE_SIZE = 190

/**
 * The most rows of the list. The server takes a read of at most 1,000 rows, the client asks for the list with one row
 * more than it shows, and after some changes it reads all shown rows again with one such read.
 */
export const MOST_ROWS = 5 * PAGE_SIZE

/** The most results of a search that the list shows. */
export const MOST_FOUND = 200

/** What narrows the contacts of one view. */
export interface ContactScope {
    view: 'live' | 'deleted'
    isFavorite: boolean
    bookId: string | null
}

export interface CountGroup {
    book: string
    favorite: boolean | null
    contacts: number
}

/** The number of contacts of a view, from the counts of the server. Undefined before the server counted. */
export function countOf(
    groups: readonly CountGroup[] | undefined,
    { isFavorite, bookId }: Pick<ContactScope, 'isFavorite' | 'bookId'>
) {
    return groups
        ?.filter(
            group => (!isFavorite || group.favorite) && (bookId === null || group.book === bookId)
        )
        .reduce((sum, group) => sum + group.contacts, 0)
}

interface Cuts {
    isSearchCut: boolean
    isListFull: boolean
    /** One letter was typed, and the list is not all on the device. */
    isLetterLeft: boolean
}

/** What the list says about the contacts that it does not show. Null when there are none. */
export function noticeOf({ isSearchCut, isListFull, isLetterLeft }: Cuts) {
    if (isSearchCut) {
        return `Showing the first ${MOST_FOUND} results. Type more to narrow the search.`
    }
    if (isLetterLeft) return 'Type at least 2 characters to search.'
    const most = MOST_ROWS.toLocaleString('en-US')
    return isListFull ? `Showing the first ${most} contacts. Search to find others.` : null
}
