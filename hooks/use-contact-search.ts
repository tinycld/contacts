import { ferrobaseSearch } from '@ferrobase/client'
import { and, eq, type FilterExpr, isNull, not } from '@ferrobase/client/schema'
import { BasicIndex, createCollection } from '@tanstack/react-db'
import type { Db } from '@tinycld/core/client/lib/data'
import { type Contacts, SEARCH_GC_MS } from '../lib/contact-suggestions'
import { type ContactScope, MOST_FOUND } from '../lib/list-pages'
import type { ServerSearch } from '../lib/search-text'
import type { SortDirection, SortField } from '../lib/sort'
import schema from '../schema'

/** One character is not sent to the server: it finds nothing there. */
export const isServerSearch = (typed: string) => typed.trim().length >= 2

/** The contacts that the server finds for the search, in the order of the list. */
export function searchContacts(
    db: Db,
    { text, isPrefix }: ServerSearch,
    { view, isFavorite, bookId }: ContactScope,
    sort: { field: SortField; direction: SortDirection }
) {
    const found = createCollection({
        ...ferrobaseSearch({
            connection: db.connection,
            package: 'contacts',
            collection: schema.contacts,
            text,
            prefix: isPrefix,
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
        // As each collection of Ferrobase: the list reads a search in pages, which needs an index of its order
        autoIndex: 'eager',
        defaultIndexType: BasicIndex<string>,
    })
    // It has the rows of the collection, and the list only reads them
    return found as unknown as Contacts
}
