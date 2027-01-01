import { describe, expect, test } from 'vitest'
import { labelPagesOf } from './label-pages'
import { PAGE_SIZE } from './list-pages'

const idsOf = (count: number) =>
    Array.from({ length: count }, (_, index) => String(index).padStart(6, '0'))

const rowsOf = (count: number) => idsOf(count).map(id => ({ id }))

const pageOf = (ids: string[], number: number) =>
    ids.slice(number * PAGE_SIZE, (number + 1) * PAGE_SIZE)

describe('labelPagesOf', () => {
    test('at the top of a long list, the reads are of the first three pages', () => {
        const ids = idsOf(5000)
        expect(labelPagesOf(rowsOf(5000), 0)).toEqual([
            pageOf(ids, 0),
            pageOf(ids, 1),
            pageOf(ids, 2),
        ])
    })

    test('far down, the reads are of the shown page and the pages beside it', () => {
        const ids = idsOf(5000)
        const read = labelPagesOf(rowsOf(5000), 10).flat().sort()
        expect(read).toEqual([...pageOf(ids, 9), ...pageOf(ids, 10), ...pageOf(ids, 11)])
    })

    test('a step of one page changes the ids of one read only', () => {
        const before = labelPagesOf(rowsOf(5000), 10)
        const after = labelPagesOf(rowsOf(5000), 11)
        const same = after.filter((ids, slot) => ids.join() === before[slot]?.join())
        expect(same).toHaveLength(2)
    })

    test('a short list has its last reads empty', () => {
        const pages = labelPagesOf(rowsOf(PAGE_SIZE + 1), 0)
        expect(pages.map(ids => ids.length)).toEqual([190, 1, 0])
    })

    // The list became shorter, and the shown page is of the list before
    test('a shown page after the end gives the last pages', () => {
        const pages = labelPagesOf(rowsOf(PAGE_SIZE + 1), 10)
        expect(pages.flat()).toHaveLength(PAGE_SIZE + 1)
    })

    test('a page does not change when only the order of its rows changes', () => {
        const rows = rowsOf(3)
        expect(labelPagesOf([...rows].reverse(), 0)).toEqual(labelPagesOf(rows, 0))
    })
})
