// The sizes of the list and of the search, and the numbers that go with them.

/**
 * The contacts of one page of the list. Not above 200: the chips of a page read the assignments by the ids of its
 * contacts in two groups of at most 100 ids (`labelsOfPage`), and Ferrobase refuses a larger group on a plain field.
 */
export const PAGE_SIZE = 190

/**
 * The most assignments of a label that its view reads. The view has no pages, because Ferrobase cannot page over its
 * join (G196). This goes at the pin that has the fix of G196.
 */
export const MOST_OF_LABEL = 950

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

/**
 * The rows of a label that the view shows: those of the first `MOST_OF_LABEL` assignments by id. The query reads one
 * assignment more, which tells that the label has more. The rows come in the order of the names.
 */
export function cutLabel<Row extends { assignment: string }>(rows: Row[]) {
    if (rows.length <= MOST_OF_LABEL) return { rows, isCut: false }
    const firstLeft = rows.map(row => row.assignment).sort()[MOST_OF_LABEL] ?? ''
    return { rows: rows.filter(row => row.assignment < firstLeft), isCut: true }
}

/**
 * A next page that the list asked for and that did not come. It gives no error: the list stays as long as it was. With
 * no next page left, there is nothing to ask for again.
 */
export function isPageFailed(
    asked: { list: unknown; pages: number },
    now: {
        collection: unknown
        pages: readonly unknown[]
        isFetchingNextPage: boolean
        hasNextPage: boolean
    }
) {
    return (
        asked.list === now.collection &&
        asked.pages > now.pages.length &&
        !now.isFetchingNextPage &&
        now.hasNextPage
    )
}

/** The server refuses a search whose words are in too many rows. The same text fails again. */
export function isTooWide(error: { code?: string } | undefined, isSearch: boolean) {
    return isSearch && error?.code === 'too_many_rows'
}

interface Cuts {
    isSearchCut?: boolean
    /** The server cut a search, and one letter is matched on the device after the cut. */
    isSearchPart?: boolean
    /** One letter was typed, and the list is not all on the device. */
    isLetterLeft?: boolean
    /** For a label with more contacts than its view reads: how many the view has, before a search. */
    labelShown?: number
}

/** What the list says about the contacts that it does not show. Null when there are none. */
export function noticeOf({ isSearchCut, isSearchPart, isLetterLeft, labelShown }: Cuts) {
    if (isSearchPart) return 'Some results can be missing. Type more to narrow the search.'
    if (isSearchCut) {
        return `Showing the first ${MOST_FOUND} results. Type more to narrow the search.`
    }
    if (isLetterLeft) return 'Type at least 2 characters to search.'
    if (labelShown !== undefined) {
        // The cut is by assignment, not by name, so these are not "the first" contacts
        return `This label has more contacts than the list can show. The list shows ${labelShown.toLocaleString('en-US')} of them. The search here finds only these.`
    }
    return null
}
