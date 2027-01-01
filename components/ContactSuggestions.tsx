// The entry of the slot `core.contactSuggestions`: the contacts that fit what a user types in a recipient field
import { useLiveQuery } from '@tanstack/react-db'
import type {
    ContactSuggestion,
    ContactSuggestionsProps,
} from '@tinycld/core/client/lib/contact-suggestions/types'
import { useDb } from '@tinycld/core/client/lib/data-context'
import { log } from '@tinycld/core/client/lib/logger'
import { useDebouncedValue } from '@tinycld/core/client/lib/use-debounced-value'
import { useEffect, useMemo } from 'react'
import { isServerSearch } from '../hooks/use-contact-search'
import { searchSuggestions, suggestionsOf } from '../lib/contact-suggestions'
import { serverSearchOf } from '../lib/search-text'
import { displayNameOf } from '../shared/contact-name'

const DEBOUNCE_MS = 200

function useContactSuggestions(typed: string): readonly ContactSuggestion[] {
    const db = useDb()
    const debounced = useDebouncedValue(typed, DEBOUNCE_MS)
    const isSearch = isServerSearch(typed) && isServerSearch(debounced)
    const { text, isPrefix } = serverSearchOf(isSearch ? debounced : '')
    const source = useMemo(
        () => (db === null || text === '' ? null : searchSuggestions(db, { text, isPrefix })),
        [db, text, isPrefix]
    )
    const { data, isLoadingError, isCrashed } = useLiveQuery({
        queryKey: ['contact-suggestions', source?.id ?? ''],
        query: q =>
            source === null
                ? null
                : q
                      .from({ contact: source })
                      .orderBy(({ contact }) => contact.first_name)
                      .orderBy(({ contact }) => contact.id),
    })
    // A field with no suggestions is still usable, so a failure only goes to the log
    const isFailed = isLoadingError || isCrashed
    useEffect(() => {
        if (!isFailed) return
        const error = source?.health.error ?? new Error('the contact suggestions did not load')
        log.error('contacts.suggestions', error)
    }, [isFailed, source])

    return suggestionsOf(data ?? [], debounced).map(contact => ({
        id: contact.id,
        name: displayNameOf(contact),
        email: contact.email ?? '',
    }))
}

export default function ContactSuggestions({ text, children }: ContactSuggestionsProps) {
    return children(useContactSuggestions(text))
}
