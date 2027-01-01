import { describe, expect, test } from 'vitest'
import { countOf, cutLabel, isListFull, isTooWide, MOST_ROWS, noticeOf } from './list-pages'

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

describe('isListFull', () => {
    test('the list is full at 950 rows when the server has more', () => {
        expect(isListFull({ hasNext: true, shown: 949 })).toBe(false)
        expect(isListFull({ hasNext: true, shown: 950 })).toBe(true)
        // Exactly 950 contacts: nothing is left out
        expect(isListFull({ hasNext: false, shown: 950 })).toBe(false)
    })
})

describe('cutLabel', () => {
    const rowsOfCount = (count: number) =>
        Array.from({ length: count }, (_, index) => ({
            assignment: String(index).padStart(6, '0'),
        }))

    test('a label at the limit has all its rows', () => {
        const rows = rowsOfCount(MOST_ROWS)
        expect(cutLabel(rows)).toEqual({ rows, isCut: false })
    })

    test('a label above the limit drops the last assignment, in any order of the rows', () => {
        // The rows come in the order of the names, not of the assignments
        const rows = rowsOfCount(MOST_ROWS + 1).reverse()
        const cut = cutLabel(rows)
        expect(cut.isCut).toBe(true)
        expect(cut.rows).toEqual(rows.slice(1))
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
    const none = { isSearchCut: false, isListFull: false, isLetterLeft: false, isLabelCut: false }

    test('a list with all its rows has no notice', () => {
        expect(noticeOf(none)).toBeNull()
    })

    test('each cut says what is left out', () => {
        expect(noticeOf({ ...none, isSearchCut: true })).toBe(
            'Showing the first 200 results. Type more to narrow the search.'
        )
        expect(noticeOf({ ...none, isListFull: true })).toBe(
            'Showing the first 950 contacts. Search to find others.'
        )
        expect(noticeOf({ ...none, isLetterLeft: true })).toBe(
            'Type at least 2 characters to search.'
        )
        expect(noticeOf({ ...none, isLabelCut: true })).toBe(
            'Showing the first 950 contacts of this label.'
        )
    })
})
