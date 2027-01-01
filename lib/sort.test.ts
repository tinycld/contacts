import {
    createCollection,
    createLiveQueryCollection,
    localOnlyCollectionOptions,
} from '@tanstack/db'
import { describe, expect, test } from 'vitest'
import { DEFAULT_SORT, nameOrderOf, savedSortOf } from './sort'

describe('nameOrderOf', () => {
    test('a contact with no last name is the last one, in both directions', async () => {
        const contacts = createCollection(
            localOnlyCollectionOptions({
                getKey: (row: { id: string; last_name: string | null }) => row.id,
                initialData: [
                    { id: 'a', last_name: 'Ash' },
                    { id: 'n', last_name: null },
                    { id: 'z', last_name: 'Zed' },
                ],
            })
        )
        const idsOf = async (direction: 'asc' | 'desc') => {
            const sorted = createLiveQueryCollection({
                query: q =>
                    q
                        .from({ contact: contacts })
                        .orderBy(({ contact }) => contact.last_name, nameOrderOf(direction)),
            })
            return (await sorted.toArrayWhenReady()).map(row => row.id)
        }
        expect(await idsOf('asc')).toEqual(['a', 'z', 'n'])
        expect(await idsOf('desc')).toEqual(['z', 'a', 'n'])
    })
})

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
