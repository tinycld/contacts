import { describe, expect, test } from 'vitest'
import { labelPagesOf } from './label-pages'
import { MOST_ROWS, PAGE_SIZE } from './list-pages'

const idsOf = (count: number) =>
    Array.from({ length: count }, (_, index) => String(index).padStart(6, '0'))

describe('labelPagesOf', () => {
    test('the rows of a full list are five pages of 190', () => {
        const ids = idsOf(MOST_ROWS)
        const pages = labelPagesOf(ids)
        expect(pages.map(page => page.length)).toEqual([190, 190, 190, 190, 190])
        expect(pages.flat()).toEqual(ids)
    })

    test('a short list has its last pages empty', () => {
        const pages = labelPagesOf(idsOf(PAGE_SIZE + 1))
        expect(pages.map(page => page.length)).toEqual([190, 1, 0, 0, 0])
    })

    test('a page does not change when only the order of its rows changes', () => {
        const ids = idsOf(3)
        expect(labelPagesOf([...ids].reverse())).toEqual(labelPagesOf(ids))
    })
})
