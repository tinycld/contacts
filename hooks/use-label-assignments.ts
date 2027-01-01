import { usePackage } from '@ferrobase/client/react'
import { and, eq } from '@tanstack/db'
import { log } from '@tinycld/core/client/lib/logger'
import { useMyLiveQuery } from '@tinycld/core/client/lib/use-my-live-query'
import coreSchema from '@tinycld/core/schema'
import { useEffect, useMemo } from 'react'
import { MOST_ROWS } from '../lib/list-pages'

/**
 * The labels that the user put on contacts, by contact. It reads the first `MOST_ROWS` assignments by id, and one more:
 * a read of all of them fails above 10,000. It cannot read only those of the rows on screen: a filter holds at most 256
 * nodes and each id of it is one, a limit of Ferrobase (filter size, see the lane ledger).
 */
export function useLabelAssignments() {
    const assignments = usePackage('core').collection(coreSchema.label_assignments)
    const { data, isLoadingError, isCrashed } = useMyLiveQuery(
        (q, { userId }) =>
            q
                .from({ row: assignments })
                .where(({ row }) =>
                    and(eq(row.user, userId), eq(row.collection, 'contacts/contacts'))
                )
                .orderBy(({ row }) => row.id)
                .limit(MOST_ROWS + 1),
        { queryKey: ['contact-label-assignments'] }
    )
    const isFailed = isLoadingError || isCrashed
    useEffect(() => {
        if (!isFailed) return
        const error = assignments.health.error ?? new Error('the label assignments did not load')
        log.error('contacts.labels', error)
    }, [isFailed, assignments])
    const byContact = useMemo(() => {
        const map = new Map<string, string[]>()
        for (const { label, record_id } of data ?? []) {
            map.set(record_id, [...(map.get(record_id) ?? []), label])
        }
        return map
    }, [data])
    return { byContact, notice: noticeOfLabels(isFailed, (data?.length ?? 0) > MOST_ROWS) }
}

/** What the list says when rows can lack labels. */
function noticeOfLabels(isFailed: boolean, isCut: boolean) {
    if (isFailed) return 'Labels did not load.'
    return isCut ? 'Some contacts do not show all their labels.' : null
}
