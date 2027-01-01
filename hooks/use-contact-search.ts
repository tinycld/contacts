import { ferrobaseSearch } from '@ferrobase/client'
import { and, eq, isNull, not } from '@ferrobase/client/schema'
import { createCollection, useLiveQuery } from '@tanstack/react-db'
import { useDb } from '@tinycld/core/client/lib/data-context'
import { log } from '@tinycld/core/client/lib/logger'
import { useDebouncedValue } from '@tinycld/core/client/lib/use-debounced-value'
import { useMemo, useState } from 'react'
import { reloadCrashed } from '../lib/reload-crashed'
import { searchTextOf } from '../lib/search-text'
import schema from '../schema'
import type { ContactView } from './use-contacts'

/** One character is filtered on the device: the server would give most of the book. */
export const isServerSearch = (typed: string) => typed.trim().length >= 2

const MOST_FOUND = 200
const DEBOUNCE_MS = 200
/** The server gives a connection 8 live searches. Each text that a person types is one, so an old one must end soon. */
const SEARCH_GC_MS = 100

function useFound(text: string, view: ContactView) {
    const db = useDb()
    if (db === null) throw new Error('The search needs a DataProvider above it')
    const source = useMemo(() => {
        if (text === '') return null
        const search = ferrobaseSearch({
            connection: db.connection,
            package: 'contacts',
            collection: schema.contacts,
            text,
            prefix: true,
            where: row =>
                and(
                    eq(row.kind, 'individual'),
                    view === 'deleted' ? not(isNull(row.deleted_at)) : isNull(row.deleted_at)
                ),
            limit: MOST_FOUND,
        })
        return createCollection({ ...search, gcTime: SEARCH_GC_MS })
    }, [db, text, view])
    const result = useLiveQuery({
        queryKey: ['contact-search', source?.id ?? ''],
        query: q =>
            source === null
                ? null
                : q.from({ found: source }).select(({ found }) => ({ id: found.id })),
    })
    return { ...result, source }
}

/**
 * The contacts that the server finds for the typed text. `ids` is null when the server does not search: then nothing is
 * left out. While a new text is on its way, `ids` has what the text before found.
 */
export function useContactSearch(typed: string, view: ContactView) {
    const isOn = isServerSearch(typed)
    const debounced = useDebouncedValue(typed, DEBOUNCE_MS)
    const text = isOn && isServerSearch(debounced) ? searchTextOf(debounced) : ''
    const { data, isReady, isLoadingError, isCrashed, source, collection } = useFound(text, view)
    const answer = text !== '' && isReady ? data : undefined

    const [last, setLast] = useState<{ view: ContactView; rows: typeof data } | null>(null)
    if (!isOn && last !== null) setLast(null)
    else if (answer !== undefined && last?.rows !== answer) setLast({ view, rows: answer })

    const found = useMemo(
        () => (last?.view === view ? new Set(last.rows?.map(({ id }) => id)) : null),
        [last, view]
    )
    // A text of signs alone has no word, so it finds nothing
    const hasNoWord = isOn && searchTextOf(typed) === ''
    return {
        ids: pickIds(isOn, hasNoWord, found),
        isSearching: isOn && !hasNoWord && (debounced !== typed || answer === undefined),
        isError: text !== '' && (isLoadingError || isCrashed),
        retry: () => {
            reloadCrashed(source, collection).catch(error => log.error('contacts.search', error))
        },
    }
}

function pickIds(isOn: boolean, hasNoWord: boolean, found: ReadonlySet<string> | null) {
    if (!isOn) return null
    if (hasNoWord) return new Set<string>()
    return found
}
