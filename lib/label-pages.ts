// The reads of the label chips of the rows of the list: one read for each page of rows.

import type { FerrobaseCollection } from '@ferrobase/client'
import { and, eq, type InitialQueryBuilder, inArray, or } from '@tanstack/db'
import type coreSchema from '@tinycld/core/schema'
import { MOST_ROWS, PAGE_SIZE } from './list-pages'

type Assignments = FerrobaseCollection<typeof coreSchema.label_assignments>

/** The most ids of one `inArray`: a limit of Ferrobase (G196). This goes at the pin that has the fix of G196. */
const MOST_IDS = 100

/** The pages of the longest list. */
export const LABEL_PAGES = MOST_ROWS / PAGE_SIZE

/**
 * The ids of the rows, page by page, always `LABEL_PAGES` of them: a list of hooks must not change its length. The ids
 * of a page are sorted, so a new order of the same rows starts no new read.
 */
export function labelPagesOf(ids: readonly string[]) {
    return Array.from({ length: LABEL_PAGES }, (_, page) =>
        ids.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).sort()
    )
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
