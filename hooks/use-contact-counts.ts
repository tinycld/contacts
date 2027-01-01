import { ferrobaseAggregate } from '@ferrobase/client'
import { and, eq, isNull, not } from '@ferrobase/client/schema'
import { createCollection, useLiveQuery } from '@tanstack/react-db'
import type { Db } from '@tinycld/core/client/lib/data'
import { useDb } from '@tinycld/core/client/lib/data-context'
import { useState } from 'react'
import schema from '../schema'

/** The server counts, so the sidebar reads no contact. */
function countContacts({ connection, closed }: Db) {
    const live = createCollection(
        ferrobaseAggregate({
            connection,
            package: 'contacts',
            collection: schema.contacts,
            where: row => and(eq(row.kind, 'individual'), isNull(row.deleted_at)),
            groupBy: ['favorite'],
            measures: [{ fn: 'count', as: 'contacts' }],
        })
    )
    const deleted = createCollection(
        ferrobaseAggregate({
            connection,
            package: 'contacts',
            collection: schema.contacts,
            where: row => and(eq(row.kind, 'individual'), not(isNull(row.deleted_at))),
            measures: [{ fn: 'count', as: 'contacts' }],
        })
    )
    closed.addEventListener('abort', () => {
        void live.cleanup({ dependents: true })
        void deleted.cleanup({ dependents: true })
    })
    return { live, deleted }
}

type Counts = ReturnType<typeof countContacts>

// A connection has at most 16 aggregates, so the mounts of the sidebar share these
const countsOf = new WeakMap<Db, Counts>()

function sharedCounts(db: Db): Counts {
    const known = countsOf.get(db)
    // An aggregate that ended does not start again
    if (known && !known.live.health.hasErrors && !known.deleted.health.hasErrors) return known
    const counts = countContacts(db)
    countsOf.set(db, counts)
    return counts
}

/** The numbers of the sidebar, live. Each is undefined before the first answer. */
export function useContactCounts() {
    const db = useDb()
    if (db === null) throw new Error('The counts need a DataProvider above them')
    // Only at the mount: in each render, a count that always fails would start again without end
    const [{ live, deleted }] = useState(() => sharedCounts(db))
    const liveGroups = useLiveQuery({
        queryKey: ['contact-counts', live.id],
        query: q => q.from({ group: live }),
    })
    const deletedGroups = useLiveQuery({
        queryKey: ['contact-counts', deleted.id],
        query: q => q.from({ group: deleted }),
    })
    const groups = liveGroups.isReady ? liveGroups.data : undefined
    return {
        all: groups?.reduce((sum, group) => sum + group.contacts, 0),
        favorites: groups && (groups.find(group => group.favorite)?.contacts ?? 0),
        deleted: deletedGroups.isReady ? (deletedGroups.data[0]?.contacts ?? 0) : undefined,
    }
}
