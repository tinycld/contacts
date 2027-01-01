// The sizes of the list and of the search, and the numbers that go with them.

export const PAGE_SIZE = 190

/**
 * The most rows of the list. The server takes a read of at most 1,000 rows, the client asks for the list with one row
 * more than it shows, and after some changes it reads all shown rows again with one such read (G194).
 * This goes at the pin that has the fix of G194.
 */
export const MOST_ROWS = 5 * PAGE_SIZE

/** The most results of a search that the list shows. */
export const MOST_FOUND = 200

/** The wait for the end of typing, before the list asks the server for the text. */
export const DEBOUNCE_MS = 200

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

/** The list stops: it has as many rows as it can have, and the server has more. */
export function isListFull({ hasNext, shown }: { hasNext: boolean; shown: number }) {
    return hasNext && shown >= MOST_ROWS
}

/**
 * The rows of a label that the view shows: those of the first `MOST_ROWS` assignments by id. The query reads one
 * assignment more, which tells that the label has more. The rows come in the order of the names.
 */
export function cutLabel<Row extends { assignment: string }>(rows: Row[]) {
    if (rows.length <= MOST_ROWS) return { rows, isCut: false }
    const firstLeft = rows.map(row => row.assignment).sort()[MOST_ROWS] ?? ''
    return { rows: rows.filter(row => row.assignment < firstLeft), isCut: true }
}

/** The server refuses a search whose words are in too many rows. The same text fails again. */
export function isTooWide(error: { code?: string } | undefined, isSearch: boolean) {
    return isSearch && error?.code === 'too_many_rows'
}

interface Cuts {
    isSearchCut?: boolean
    /** The server cut a search, and one letter is matched on the device after the cut. */
    isSearchPart?: boolean
    isListFull?: boolean
    /** One letter was typed, and the list is not all on the device. */
    isLetterLeft?: boolean
    /** For a label with more contacts than its view reads: how many the view has, before a search. */
    labelShown?: number
}

/** What the list says about the contacts that it does not show. Null when there are none. */
export function noticeOf({
    isSearchCut,
    isSearchPart,
    isListFull,
    isLetterLeft,
    labelShown,
}: Cuts) {
    if (isSearchPart) return 'Some results can be missing. Type more to narrow the search.'
    if (isSearchCut) {
        return `Showing the first ${MOST_FOUND} results. Type more to narrow the search.`
    }
    if (isLetterLeft) return 'Type at least 2 characters to search.'
    if (labelShown !== undefined) {
        // The cut is by assignment, not by name, so these are not "the first" contacts
        return `This label has more contacts than the list can show. The list shows ${labelShown.toLocaleString('en-US')} of them. The search here finds only these.`
    }
    const most = MOST_ROWS.toLocaleString('en-US')
    return isListFull ? `Showing the first ${most} contacts. Search to find others.` : null
}
