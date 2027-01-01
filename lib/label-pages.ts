// The reads of the label chips of the rows of the list: one read for each page of rows near the shown ones.

import type { FerrobaseCollection } from '@ferrobase/client'
import { and, eq, type InitialQueryBuilder, inArray, or } from '@tanstack/db'
import type coreSchema from '@tinycld/core/schema'
import { PAGE_SIZE } from './list-pages'

type Assignments = FerrobaseCollection<typeof coreSchema.label_assignments>

/** The most ids of one `inArray`: a limit of Ferrobase (G196). This goes at the pin that has the fix of G196. */
const MOST_IDS = 100

/** The page of the first shown row, the one before and the one after. A screen shows less than a page. */
const CHIP_PAGES = 3

/**
 * The ids of the rows of the pages near `shownPage`, always `CHIP_PAGES` of them: a list of hooks must not change its
 * length, and a read for each page of a long list would fill the subscriptions of the connection. Each place holds the
 * pages of one remainder, so a step of one page changes one read only. The ids of a page are sorted, so a new order of
 * the same rows starts no new read.
 */
export function labelPagesOf(rows: readonly { id: string }[], shownPage: number) {
    const lastPage = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1)
    const first = Math.max(0, Math.min(shownPage, lastPage) - 1)
    return Array.from({ length: CHIP_PAGES }, (_, place) => {
        const page = first + ((place - (first % CHIP_PAGES) + CHIP_PAGES) % CHIP_PAGES)
        return rows
            .slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
            .map(row => row.id)
            .sort()
    })
}

/**
 * The assignments of the user that give the chips of one page. The ids go in two groups, because one group holds at most
 * `MOST_IDS`. A filter of Ferrobase holds at most 256 nodes, and this one of a page of 190 ids has about 202 (G196).
 */
export function labelsOfPage(
    q: InitialQueryBuilder,
    assignments: Assignments,
    userId: string,
    ids: string[]
) {
    const head = ids.slice(0, MOST_IDS)
    const tail = ids.slice(MOST_IDS)
    return q.from({ row: assignments }).where(({ row }) => {
        const ofHead = inArray(row.record_id, head)
        return and(
            eq(row.user, userId),
            eq(row.collection, 'contacts/contacts'),
            tail.length === 0 ? ofHead : or(ofHead, inArray(row.record_id, tail))
        )
    })
}
