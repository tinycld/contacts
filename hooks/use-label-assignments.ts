import type { FerrobaseCollection } from '@ferrobase/client'
import { usePackage } from '@ferrobase/client/react'
import { log } from '@tinycld/core/client/lib/logger'
import { useMyLiveQuery } from '@tinycld/core/client/lib/use-my-live-query'
import coreSchema from '@tinycld/core/schema'
import { useEffect, useMemo } from 'react'
import { labelPagesOf, labelsOfPage } from '../lib/label-pages'

type Assignments = FerrobaseCollection<typeof coreSchema.label_assignments>

/**
 * The labels that the user put on the rows of the list, by contact. It reads only those of the rows, one read for each
 * page: a read of all assignments of the user grows without end.
 * `areLabelsFailed` says that the read of the labels themselves failed: then no row has a chip.
 */
export function useLabelAssignments(rows: readonly { id: string }[], areLabelsFailed: boolean) {
    const assignments = usePackage('core').collection(coreSchema.label_assignments)
    const labels = usePackage('core').collection(coreSchema.labels)
    const [first = [], second = [], third = [], fourth = [], fifth = []] = labelPagesOf(
        rows.map(row => row.id)
    )
    const one = usePageAssignments(assignments, first)
    const two = usePageAssignments(assignments, second)
    const three = usePageAssignments(assignments, third)
    const four = usePageAssignments(assignments, fourth)
    const five = usePageAssignments(assignments, fifth)

    const isFailed = [one, two, three, four, five].some(page => page.isFailed)
    useEffect(() => {
        if (!isFailed) return
        const error = assignments.health.error ?? new Error('the label assignments did not load')
        log.error('contacts.labels', error)
    }, [isFailed, assignments])
    useEffect(() => {
        if (!areLabelsFailed) return
        const error = labels.health.error ?? new Error('the labels did not load')
        log.error('contacts.labels', error)
    }, [areLabelsFailed, labels])

    const byContact = useMemo(() => {
        const map = new Map<string, string[]>()
        const found = [one.data, two.data, three.data, four.data, five.data].flatMap(
            data => data ?? []
        )
        // The chips keep the order in which the labels were put on
        for (const { label, record_id } of found.sort((a, b) => a.id.localeCompare(b.id))) {
            map.set(record_id, [...(map.get(record_id) ?? []), label])
        }
        return map
    }, [one.data, two.data, three.data, four.data, five.data])

    return { byContact, notice: isFailed || areLabelsFailed ? 'Labels did not load.' : null }
}

function usePageAssignments(assignments: Assignments, ids: string[]) {
    const { data, isLoadingError, isCrashed } = useMyLiveQuery(
        (q, { userId }) => (ids.length === 0 ? null : labelsOfPage(q, assignments, userId, ids)),
        { queryKey: ['contact-labels-of-page', ...ids] }
    )
    return { data, isFailed: isLoadingError || isCrashed }
}
