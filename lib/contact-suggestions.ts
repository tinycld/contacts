// The search of the contact suggestions. It is here, and not in `hooks/`, so that Vitest runs its test
import { type FerrobaseCollection, ferrobaseSearch } from '@ferrobase/client'
import { and, eq, isNull, not } from '@ferrobase/client/schema'
import { BasicIndex, createCollection, type InitialQueryBuilder } from '@tanstack/react-db'
import type { Db } from '@tinycld/core/client/lib/data'
import schema from '../schema'
import { matchesSearch, type Searchable } from './match-search'
import type { ServerSearch } from './search-text'
import { nameOrderOf } from './sort'

/** The server gives a connection 8 live searches. Each text that a person types is one, so an old one must end soon. */
export const SEARCH_GC_MS = 100

export type Contacts = FerrobaseCollection<typeof schema.contacts>

/** The most suggestions of a recipient field. */
export const MOST_SUGGESTIONS = 8

// The most rows that the server gives to one search
const MOST_ASKED = 1000

/**
 * The contacts with an email that the server finds for the search, by name.
 *
 * Interim for G200: a last term of one letter is not a prefix for the server, so the device reads it. The server cuts
 * by name before that, so the search asks for the most rows that it can. A match behind the first 1,000 rows of the
 * other terms is not suggested, and nothing says so. This goes at the pin that has the fix
 */
export function searchSuggestions(db: Db, { text, isPrefix }: ServerSearch) {
    const found = createCollection({
        ...ferrobaseSearch({
            connection: db.connection,
            package: 'contacts',
            collection: schema.contacts,
            text,
            prefix: isPrefix,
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
            // With a letter for the device, some of the first rows do not have it
            limit: isPrefix ? MOST_SUGGESTIONS : MOST_ASKED,
        }),
        gcTime: SEARCH_GC_MS,
        autoIndex: 'eager',
        defaultIndexType: BasicIndex<string>,
    })
    return found as unknown as Contacts
}

/** The rows of a search of suggestions, in the order that the recipient field shows them. */
export function suggestionRows(q: InitialQueryBuilder, source: Contacts) {
    return q
        .from({ contact: source })
        .orderBy(({ contact }) => contact.first_name, nameOrderOf('asc'))
        .orderBy(({ contact }) => contact.id)
}

/** The suggestions of the rows of a search: those that have each term of the typed text, at most 8. */
export function suggestionsOf<Row extends Searchable>(rows: Row[], typed: string) {
    return rows
        .filter(({ full_name, email }) => matchesSearch({ full_name, email }, typed))
        .slice(0, MOST_SUGGESTIONS)
}
