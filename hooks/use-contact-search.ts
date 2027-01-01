import { type FerrobaseCollection, ferrobaseSearch } from '@ferrobase/client'
import { and, eq, type FilterExpr, isNull, not } from '@ferrobase/client/schema'
import { createCollection } from '@tanstack/react-db'
import type { Db } from '@tinycld/core/client/lib/data'
import { type ContactScope, MOST_FOUND } from '../lib/list-pages'
import type { SortDirection, SortField } from '../lib/sort'
import schema from '../schema'

/** One character is not sent to the server: it finds nothing there. */
export const isServerSearch = (typed: string) => typed.trim().length >= 2

/** The server gives a connection 8 live searches. Each text that a person types is one, so an old one must end soon. */
const SEARCH_GC_MS = 100

type Contacts = FerrobaseCollection<typeof schema.contacts>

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

/** The contacts that the server finds for the text, in the order of the list. */
export function searchContacts(
    db: Db,
    text: string,
    { view, isFavorite, bookId }: ContactScope,
    sort: { field: SortField; direction: SortDirection }
) {
    const found = createCollection({
        ...ferrobaseSearch({
            connection: db.connection,
            package: 'contacts',
            collection: schema.contacts,
            text,
            prefix: true,
            where: row => {
                const filters: FilterExpr[] = [
                    eq(row.kind, 'individual'),
                    view === 'deleted' ? not(isNull(row.deleted_at)) : isNull(row.deleted_at),
                ]
                if (isFavorite) filters.push(eq(row.favorite, true))
                if (bookId !== null) filters.push(eq(row.book, bookId))
                return and(...filters)
            },
            orderBy: [
                { field: sort.field, direction: sort.direction },
                { field: 'id', direction: 'asc' },
            ],
            // One more, to know if there are more than the list shows
            limit: MOST_FOUND + 1,
        }),
        gcTime: SEARCH_GC_MS,
    })
    // It has the rows of the collection, and the list only reads them
    return found as unknown as Contacts
}
