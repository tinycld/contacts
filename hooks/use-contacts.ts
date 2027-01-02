import { usePackage } from '@ferrobase/client/react'
import { eq, isNull, not } from '@tanstack/db'
import { useLiveInfiniteQuery } from '@tanstack/react-db'
import { useDb } from '@tinycld/core/client/lib/data-context'
import { log } from '@tinycld/core/client/lib/logger'
import { useDebouncedValue } from '@tinycld/core/client/lib/use-debounced-value'
import { useNextPageWait } from '@tinycld/core/client/lib/use-next-page-wait'
import { useMemo, useState } from 'react'
import {
    type ContactScope,
    DEBOUNCE_MS,
    isPageFailed,
    isTooWide,
    MOST_FOUND,
    noticeOf,
    PAGE_SIZE,
} from '../lib/list-pages'
import { matchesSearch } from '../lib/match-search'
import { reloadCrashed } from '../lib/reload-crashed'
import { searchTextOf, serverSearchOf } from '../lib/search-text'
import { nameOrderOf } from '../lib/sort'
import schema from '../schema'
import { useContactsUIStore } from '../stores/contacts-ui-store'
import { isServerSearch, searchContacts } from './use-contact-search'

/**
 * The contacts of a view, in the chosen order, in pages. The server filters and orders them. With a search text, the
 * rows are those that the server finds. The rules give only the own contacts.
 */
export function useContactPages({ view, isFavorite, bookId }: ContactScope, typed: string) {
    const db = useDb()
    if (db === null) throw new Error('The contact list needs a DataProvider above it')
    const all = usePackage('contacts').collection(schema.contacts)
    const sortField = useContactsUIStore(s => s.sortField)
    const sortDirection = useContactsUIStore(s => s.sortDirection)

    const isSearch = isServerSearch(typed)
    const debounced = useDebouncedValue(typed, DEBOUNCE_MS)
    const { text, isPrefix } = serverSearchOf(
        isSearch && isServerSearch(debounced) ? debounced : ''
    )
    const source = useMemo(
        () =>
            text === ''
                ? all
                : searchContacts(
                      db,
                      { text, isPrefix },
                      { view, isFavorite, bookId },
                      { field: sortField, direction: sortDirection }
                  ),
        [db, all, text, isPrefix, view, isFavorite, bookId, sortField, sortDirection]
    )

    const pages = useLiveInfiniteQuery(
        q => {
            let query = q
                .from({ contact: source })
                .where(({ contact }) => eq(contact.kind, 'individual'))
                .where(({ contact }) =>
                    view === 'deleted'
                        ? not(isNull(contact.deleted_at))
                        : isNull(contact.deleted_at)
                )
            if (isFavorite) query = query.where(({ contact }) => eq(contact.favorite, true))
            if (bookId !== null) query = query.where(({ contact }) => eq(contact.book, bookId))
            return (
                query
                    .orderBy(({ contact }) => contact[sortField], nameOrderOf(sortDirection))
                    .orderBy(({ contact }) => contact.id)
                    // A row does not show the job title and the notes, but one letter searches them, so each row has them (G122)
                    .select(({ contact }) => ({
                        id: contact.id,
                        full_name: contact.full_name,
                        email: contact.email,
                        phone: contact.phone,
                        company: contact.company,
                        job_title: contact.job_title,
                        notes: contact.notes,
                        favorite: contact.favorite,
                        deleted_at: contact.deleted_at,
                    }))
            )
        },
        {
            queryKey: ['contacts', source.id, view, isFavorite, bookId, sortField, sortDirection],
            // The server sends all results of a search at the start, so a search is one page
            pageSize: text === '' ? PAGE_SIZE : MOST_FOUND,
        }
    )

    // While the search for a new text is on its way, the rows of the text before stay
    const scopeKey = JSON.stringify([view, isFavorite, bookId, sortField, sortDirection])
    const answer = text !== '' && pages.isReady ? pages.data : undefined
    const isAnswerCut = source.size > MOST_FOUND
    // The text with a letter that the server did not get, so the rows are filtered with it here
    const answerRest = isPrefix ? null : debounced
    const [last, setLast] = useState<{
        key: string
        rows: typeof pages.data
        isCut: boolean
        rest: string | null
    } | null>(null)
    if (!isSearch && last !== null) setLast(null)
    else if (
        answer !== undefined &&
        (last?.rows !== answer || last.isCut !== isAnswerCut || last.rest !== answerRest)
    ) {
        setLast({ key: scopeKey, rows: answer, isCut: isAnswerCut, rest: answerRest })
    }
    const found = last?.key === scopeKey ? last : null

    const [asked, setAsked] = useState({ list: pages.collection, pages: 1 })
    const isNextFailed = isPageFailed(asked, pages)
    const nextPageWait = useNextPageWait(pages.isFetchingNextPage)

    // A text of signs alone has no word, so it finds nothing
    const hasNoWord = isSearch && searchTextOf(typed) === ''
    const isLetter = typed.trim().length === 1
    // One letter narrows only a list that is all on the device: a part of a list would lose matches
    const isAllHere = !pages.isLoading && !pages.hasNextPage
    const listed = isSearch ? (found?.rows ?? []) : pages.data
    const rest = isSearch ? (found?.rest ?? null) : null
    const onDevice = isLetter && isAllHere ? typed : rest
    const rows = rowsOf(listed, { hasNoWord, typed: onDevice })
    const isNarrowed = isSearch || (isLetter && isAllHere)

    return {
        rows,
        isLoading: isSearch ? !hasNoWord && found === null : pages.isLoading,
        isError: pages.isLoadingError || pages.isCrashed,
        retry: () => {
            reloadCrashed(source, pages.collection).catch(error =>
                log.error('contacts.list', error)
            )
        },
        /** The number of rows of a narrowed list. Null when the server counts the view. */
        count: isNarrowed ? rows.length : null,
        notice: noticeOf({
            isSearchCut: isSearch && rest === null && Boolean(found?.isCut),
            isSearchPart: rest !== null && Boolean(found?.isCut),
            isLetterLeft: isLetter && !isAllHere && !pages.isLoading,
        }),
        isTooWide: isTooWide(source.health.error ?? undefined, text !== ''),
        hasMore: !isSearch && pages.hasNextPage,
        isLoadingMore: pages.isFetchingNextPage,
        isNextFailed,
        /** The text for the end of the list while its next page waits for the server, else null. */
        nextPageWait,
        loadMore: () => {
            setAsked({ list: pages.collection, pages: pages.pages.length + 1 })
            void pages.fetchNextPage()
        },
    }
}

function rowsOf<Row extends Parameters<typeof matchesSearch>[0]>(
    rows: Row[],
    { hasNoWord, typed }: { hasNoWord: boolean; typed: string | null }
) {
    if (hasNoWord) return []
    return typed === null ? rows : rows.filter(row => matchesSearch(row, typed))
}

export type ContactSource = ReturnType<typeof useContactPages>
export type Contact = ContactSource['rows'][number]
