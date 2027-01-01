import { describe, expect, test } from 'vitest'
import { countOf, MOST_ROWS, noticeOf, PAGE_SIZE } from './list-pages'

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

describe('the pages of the list', () => {
    test('the largest window, with its one row more, is one that the server takes', () => {
        expect(MOST_ROWS % PAGE_SIZE).toBe(0)
        expect(MOST_ROWS + 1).toBeLessThanOrEqual(1000)
    })
})

describe('noticeOf', () => {
    const none = { isSearchCut: false, isListFull: false, isLetterLeft: false }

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
    })
})
