import { describe, expect, test } from 'vitest'
import { countOf, cutLabel, isPageFailed, isTooWide, MOST_OF_LABEL, noticeOf } from './list-pages'

const groups = [
    { book: 'main', favorite: true, contacts: 2 },
    { book: 'main', favorite: false, contacts: 5 },
    { book: 'family', favorite: false, contacts: 1 },
]

describe('countOf', () => {
    test('adds the groups that the list shows', () => {
        expect(countOf(groups, { isFavorite: false, bookId: null })).toBe(8)
        expect(countOf(groups, { isFavorite: true, bookId: null })).toBe(2)
        expect(countOf(groups, { isFavorite: false, bookId: 'family' })).toBe(1)
        expect(countOf(groups, { isFavorite: true, bookId: 'family' })).toBe(0)
    })

    test('has no number before the server counted', () => {
        expect(countOf(undefined, { isFavorite: false, bookId: null })).toBeUndefined()
    })
})

describe('cutLabel', () => {
    const rowsOfCount = (count: number) =>
        Array.from({ length: count }, (_, index) => ({
            assignment: String(index).padStart(6, '0'),
        }))

    test('a label at the limit has all its rows', () => {
        const rows = rowsOfCount(MOST_OF_LABEL)
        expect(cutLabel(rows)).toEqual({ rows, isCut: false })
    })

    test('a label above the limit drops the last assignment, in any order of the rows', () => {
        // The rows come in the order of the names, not of the assignments
        const rows = rowsOfCount(MOST_OF_LABEL + 1).reverse()
        const cut = cutLabel(rows)
        expect(cut.isCut).toBe(true)
        expect(cut.rows).toEqual(rows.slice(1))
    })
})

describe('isPageFailed', () => {
    const list = {}
    const asked = { list, pages: 2 }
    const failed = {
        collection: list,
        pages: [[]],
        isFetchingNextPage: false,
        hasNextPage: true,
    }

    test('a page that was asked for and did not come', () => {
        expect(isPageFailed(asked, failed)).toBe(true)
    })

    test('a page that is on its way, that came, or that another list asked for', () => {
        expect(isPageFailed(asked, { ...failed, isFetchingNextPage: true })).toBe(false)
        expect(isPageFailed(asked, { ...failed, pages: [[], []] })).toBe(false)
        expect(isPageFailed(asked, { ...failed, collection: {} })).toBe(false)
    })

    // Deletes can remove each row after the loaded pages: there is no page to try again
    test('a list with no next page', () => {
        expect(isPageFailed(asked, { ...failed, hasNextPage: false })).toBe(false)
    })
})

describe('isTooWide', () => {
    test('only a search that the server refuses for its size', () => {
        expect(isTooWide({ code: 'too_many_rows' }, true)).toBe(true)
        expect(isTooWide({ code: 'too_many_rows' }, false)).toBe(false)
        expect(isTooWide({ code: 'storage' }, true)).toBe(false)
        expect(isTooWide(undefined, true)).toBe(false)
    })
})

describe('noticeOf', () => {
    const none = { isSearchCut: false, isLetterLeft: false }

    test('a list with all its rows has no notice', () => {
        expect(noticeOf(none)).toBeNull()
    })

    test('each cut says what is left out', () => {
        expect(noticeOf({ ...none, isSearchCut: true })).toBe(
            'Showing the first 200 results. Type more to narrow the search.'
        )
        expect(noticeOf({ ...none, isLetterLeft: true })).toBe(
            'Type at least 2 characters to search.'
        )
    })

    // The letter is read on the device, and only the first results of the server are here
    test('a cut search with a letter on the device says that results can be missing', () => {
        expect(noticeOf({ ...none, isSearchPart: true })).toBe(
            'Some results can be missing. Type more to narrow the search.'
        )
    })

    test('a cut label says how many of its contacts the list has, and what the search finds', () => {
        expect(noticeOf({ ...none, labelShown: 950 })).toBe(
            'This label has more contacts than the list can show. The list shows 950 of them. The search here finds only these.'
        )
        // Contacts in Deleted and contacts that are gone take a part of the 950
        expect(noticeOf({ ...none, labelShown: 940 })).toBe(
            'This label has more contacts than the list can show. The list shows 940 of them. The search here finds only these.'
        )
    })
})
