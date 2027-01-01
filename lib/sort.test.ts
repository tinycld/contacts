import { describe, expect, test } from 'vitest'
import { DEFAULT_SORT, savedSortOf } from './sort'

describe('savedSortOf', () => {
    test('keeps a sort by a name', () => {
        const saved = { sortField: 'last_name', sortDirection: 'desc' }
        expect(savedSortOf(saved)).toEqual(saved)
    })

    test('a saved sort that the menu no longer has gives the default', () => {
        for (const sortField of ['email', 'phone', 'company']) {
            expect(savedSortOf({ sortField, sortDirection: 'desc' })).toEqual(DEFAULT_SORT)
        }
    })

    test('no saved value, or a broken one, gives the default', () => {
        for (const saved of [undefined, null, {}, { sortField: 'last_name' }, 'x']) {
            expect(savedSortOf(saved)).toEqual(DEFAULT_SORT)
        }
    })
})
