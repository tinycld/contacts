import { ferrobaseAggregate } from '@ferrobase/client'
import { and, eq, isNull, not } from '@ferrobase/client/schema'
import { createCollection, useLiveQuery } from '@tanstack/react-db'
import type { Db } from '@tinycld/core/client/lib/data'
import { useDb } from '@tinycld/core/client/lib/data-context'
import coreSchema from '@tinycld/core/schema'
import { useState } from 'react'
import schema from '../schema'

/** The server counts, so the sidebar and the heading read no contact. */
function countContacts({ connection, closed, userId }: Db) {
    const live = createCollection(
        ferrobaseAggregate({
            connection,
            package: 'contacts',
            collection: schema.contacts,
            where: row => and(eq(row.kind, 'individual'), isNull(row.deleted_at)),
            groupBy: ['book', 'favorite'],
            measures: [{ fn: 'count', as: 'contacts' }],
        })
    )
    const deleted = createCollection(
        ferrobaseAggregate({
            connection,
            package: 'contacts',
            collection: schema.contacts,
            where: row => and(eq(row.kind, 'individual'), not(isNull(row.deleted_at))),
            groupBy: ['book', 'favorite'],
            measures: [{ fn: 'count', as: 'contacts' }],
        })
    )
    // An aggregate reads one collection, so a label also counts its deleted contacts (G197). This goes at the pin that
    // has the fix of G197
    const labels = createCollection(
        ferrobaseAggregate({
            connection,
            package: 'core',
            collection: coreSchema.label_assignments,
            where: row => and(eq(row.user, userId), eq(row.collection, 'contacts/contacts')),
            groupBy: ['label'],
            measures: [{ fn: 'count', as: 'contacts' }],
        })
    )
    closed.addEventListener('abort', () => {
        for (const counts of [live, deleted, labels]) void counts.cleanup({ dependents: true })
    })
    return { live, deleted, labels }
}

type Counts = ReturnType<typeof countContacts>

// A connection has at most 16 aggregates, so the sidebar and the page share these
const countsOf = new WeakMap<Db, Counts>()

function sharedCounts(db: Db): Counts {
    const known = countsOf.get(db)
    // An aggregate that ended does not start again
    const hasFailed = known && Object.values(known).some(counts => counts.health.hasErrors)
    if (known && !hasFailed) return known
    const counts = countContacts(db)
    countsOf.set(db, counts)
    return counts
}

/**
 * The counts of the server, live: the contacts and the deleted ones by book and favorite, and the assignments by label.
 * `live` and `deleted` are undefined before the first answer.
 */
export function useContactCounts() {
    const db = useDb()
    if (db === null) throw new Error('The counts need a DataProvider above them')
    // Only at the mount: in each render, a count that always fails would start again without end
    const [{ live, deleted, labels }] = useState(() => sharedCounts(db))
    const liveGroups = useLiveQuery({
        queryKey: ['contact-counts', live.id],
        query: q => q.from({ group: live }),
    })
    const deletedGroups = useLiveQuery({
        queryKey: ['contact-counts', deleted.id],
        query: q => q.from({ group: deleted }),
    })
    const labelGroups = useLiveQuery({
        queryKey: ['contact-counts', labels.id],
        query: q => q.from({ group: labels }),
    })
    return {
        live: liveGroups.isReady ? liveGroups.data : undefined,
        deleted: deletedGroups.isReady ? deletedGroups.data : undefined,
        byLabel: new Map(labelGroups.data?.map(group => [group.label, group.contacts])),
    }
}
