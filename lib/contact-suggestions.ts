// The search of the contact suggestions. It is here, and not in `hooks/`, so that Vitest runs its test
import { type FerrobaseCollection, ferrobaseSearch } from '@ferrobase/client'
import { and, eq, isNull, not } from '@ferrobase/client/schema'
import { createCollection } from '@tanstack/react-db'
import type { Db } from '@tinycld/core/client/lib/data'
import schema from '../schema'

/** The server gives a connection 8 live searches. Each text that a person types is one, so an old one must end soon. */
export const SEARCH_GC_MS = 100

export type Contacts = FerrobaseCollection<typeof schema.contacts>

/** The most suggestions of a recipient field. */
export const MOST_SUGGESTIONS = 8

/** The contacts with an email that the server finds for the text, by name. */
export function searchSuggestions(db: Db, text: string) {
    const found = createCollection({
        ...ferrobaseSearch({
            connection: db.connection,
            package: 'contacts',
            collection: schema.contacts,
            text,
            prefix: true,
            // A suggestion shows only these, so a match in the notes would look wrong
            fields: ['full_name', 'email'],
            where: row =>
                and(
                    eq(row.kind, 'individual'),
                    isNull(row.deleted_at),
                    not(isNull(row.email)),
                    not(eq(row.email, ''))
                ),
            orderBy: [
                { field: 'first_name', direction: 'asc' },
                { field: 'id', direction: 'asc' },
            ],
            limit: MOST_SUGGESTIONS,
        }),
        gcTime: SEARCH_GC_MS,
    })
    return found as unknown as Contacts
}
