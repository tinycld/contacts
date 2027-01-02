import type { FlashListRef } from '@shopify/flash-list'
import { type Label, useLabels } from '@tinycld/core/client/lib/labels/use-labels'
import { log } from '@tinycld/core/client/lib/logger'
import { usePkgAccess } from '@tinycld/core/client/lib/use-pkg-access'
import { useMemo, useRef, useState } from 'react'
import { type ListParams, openList } from '../lib/contacts-href'
import { type ContactScope, countOf, PAGE_SIZE } from '../lib/list-pages'
import { useContactsUIStore } from '../stores/contacts-ui-store'
import { useBooks } from './use-books'
import { useContactCounts } from './use-contact-counts'
import { useContactMutations } from './use-contact-mutations'
import type { Contact, ContactSource } from './use-contacts'
import { useContactsShortcuts } from './use-contacts-shortcuts'
import { useLabelAssignments } from './use-label-assignments'

const EMPTY_TEXT = {
    all: 'No contacts yet.',
    deleted: 'Deleted is empty.',
    favorites: 'No favorite contacts.',
    search: 'No contacts match your search.',
} as const

const NO_CHIPS: Label[] = []

/** What the address narrows the list to, without the label. */
export function scopeOf({ filter, book }: ListParams): ContactScope {
    return {
        view: filter === 'deleted' ? 'deleted' : 'live',
        isFavorite: filter === 'favorites',
        bookId: book ?? null,
    }
}

export interface SearchField {
    typed: string
    setTyped: (typed: string) => void
}

/** The state of the list page: the rows of `source`, and what a person can do with them. */
export function useContactList(
    params: ListParams,
    { typed, setTyped }: SearchField,
    source: ContactSource
) {
    const { filter, label: labelId, book: bookId } = params
    const scope = scopeOf(params)
    const books = useBooks()
    const counts = useContactCounts()
    const { labelMap, labelsForIds, isError: areLabelsFailed } = useLabels()
    // The page of the first shown row: the chips are read near it
    const [shownPage, setShownPage] = useState(0)
    const { byContact, notice: labelsNotice } = useLabelAssignments(
        source.rows,
        shownPage,
        areLabelsFailed
    )
    const canWrite = usePkgAccess('contacts') === 'full'
    const sortKey = useContactsUIStore(s => `${s.sortField}:${s.sortDirection}`)
    const mutations = useContactMutations()
    // A row draws again only when its chips or its actions change, so they stay the same objects between renders
    const chips = useMemo(
        () => new Map([...byContact].map(([id, ids]) => [id, labelsForIds(ids)])),
        [byContact, labelsForIds]
    )
    const actions = useRowWrites(mutations)
    const listRef = useRef<FlashListRef<Contact>>(null)

    const label = labelId ? labelMap.get(labelId) : undefined
    const book = books.find(entry => entry.id === bookId)
    const title = label?.name ?? book?.name ?? titleOfFilter(filter)
    const total = countOf(scope.view === 'deleted' ? counts.deleted : counts.live, scope)

    const focusedId = useContactsShortcuts({
        contacts: source.rows,
        listKey: `${filter ?? ''}:${labelId ?? ''}:${bookId ?? ''}:${typed}`,
        canWrite,
        canOpen: scope.view === 'live',
        showRow: index => {
            listRef.current
                ?.scrollToIndex({ index, animated: false, viewPosition: 0.5 })
                // The list can go away before it reaches the row
                ?.catch(error => log.warn('contacts.list', 'the list did not scroll', { error }))
        },
    })

    return {
        ...source,
        typed,
        setTyped,
        title,
        /** The number in the heading. Undefined while it is not known. */
        total: source.isLoading ? undefined : (source.count ?? total),
        canWrite,
        focusedId,
        listRef,
        /** A change of the order draws the list again from the top. */
        sortKey,
        emptyText: emptyTextOf({ typed, filter, labelName: label?.name }),
        /** Only an empty list with nothing that narrows it offers a new contact. */
        isNewOffered: canWrite && !typed && !filter && !labelId,
        labelsOf: (id: string) => chips.get(id) ?? NO_CHIPS,
        labelsNotice,
        /** The list shows the row `index` as its first one. */
        showFrom: (index: number) => setShownPage(Math.floor(index / PAGE_SIZE)),
        actions,
        /** The shown book, when the user can delete it. */
        deletableBook: canWrite && book && !book.default_for ? book : null,
        deleteBook: (id: string) => {
            // Before the delete: the page of a book that is gone shows nothing
            openList()
            mutations.deleteBook.mutate(id)
        },
    }
}

/** The writes of one contact. The same object in each render: each `mutate` of TanStack Query stays the same. */
function useRowWrites(mutations: ReturnType<typeof useContactMutations>) {
    const { mutate: toggle } = mutations.toggleFavorite
    const { mutate: softDelete } = mutations.softDelete
    const { mutate: restore } = mutations.restore
    const { mutate: permanentDelete } = mutations.permanentDelete
    return useMemo(
        () => ({
            toggleFavorite: (contact: { id: string; favorite?: boolean | null }) =>
                toggle({ id: contact.id, favorite: Boolean(contact.favorite) }),
            softDelete: (id: string) => softDelete(id),
            restore: (id: string) => restore(id),
            permanentDelete: (id: string) => permanentDelete(id),
        }),
        [toggle, softDelete, restore, permanentDelete]
    )
}

export type ContactList = ReturnType<typeof useContactList>

function titleOfFilter(filter: ListParams['filter']) {
    if (filter === 'deleted') return 'Deleted'
    return filter === 'favorites' ? 'Favorites' : 'Contacts'
}

function emptyTextOf({
    typed,
    filter,
    labelName,
}: {
    typed: string
    filter: ListParams['filter']
    labelName: string | undefined
}) {
    if (typed.trim()) return EMPTY_TEXT.search
    if (labelName) return `No contacts with label "${labelName}".`
    return EMPTY_TEXT[filter ?? 'all']
}
