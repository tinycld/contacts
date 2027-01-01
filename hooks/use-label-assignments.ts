import { usePackage } from '@ferrobase/client/react'
import { and, eq } from '@tanstack/db'
import { useMyLiveQuery } from '@tinycld/core/client/lib/use-my-live-query'
import coreSchema from '@tinycld/core/schema'
import { useMemo } from 'react'

/** The labels that the user put on contacts: by contact, and by label. */
export function useLabelAssignments() {
    const assignments = usePackage('core').collection(coreSchema.label_assignments)
    const { data } = useMyLiveQuery(
        (q, { userId }) =>
            q
                .from({ row: assignments })
                .where(({ row }) =>
                    and(eq(row.user, userId), eq(row.collection, 'contacts/contacts'))
                ),
        { queryKey: ['contact-label-assignments'] }
    )
    return useMemo(() => {
        const byContact = new Map<string, string[]>()
        const byLabel = new Map<string, Set<string>>()
        for (const { label, record_id } of data ?? []) {
            byContact.set(record_id, [...(byContact.get(record_id) ?? []), label])
            byLabel.set(label, (byLabel.get(label) ?? new Set()).add(record_id))
        }
        return { byContact, byLabel }
    }, [data])
}
