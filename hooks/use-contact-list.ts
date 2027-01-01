import { useLabels } from '@tinycld/core/client/lib/labels/use-labels'
import { usePkgAccess } from '@tinycld/core/client/lib/use-pkg-access'
import { useState } from 'react'
import { type ListParams, openList } from '../lib/contacts-href'
import { filterContacts } from '../lib/filter-contacts'
import { useContactsUIStore } from '../stores/contacts-ui-store'
import { useBooks } from './use-books'
import { useContactMutations } from './use-contact-mutations'
import { isServerSearch, useContactSearch } from './use-contact-search'
import { useContacts } from './use-contacts'
import { useContactsShortcuts } from './use-contacts-shortcuts'
import { useLabelAssignments } from './use-label-assignments'

const EMPTY_TEXT = {
    all: 'No contacts yet.',
    deleted: 'Deleted is empty.',
    favorites: 'No favorite contacts.',
    search: 'No contacts match your search.',
} as const

/** The state of the list page: what the address shows, narrowed by the search field. */
export function useContactList({ filter, label: labelId, book: bookId }: ListParams) {
    const [typed, setTyped] = useState('')
    const view = filter === 'deleted' ? 'deleted' : 'live'
    const list = useContacts(view)
    const search = useContactSearch(typed, view)
    const books = useBooks()
    const { labelMap, labelsForIds } = useLabels()
    const { byContact, byLabel } = useLabelAssignments()
    const canWrite = usePkgAccess('contacts') === 'full'
    const sortKey = useContactsUIStore(s => `${s.sortField}:${s.sortDirection}`)
    const mutations = useContactMutations()

    const contacts = filterContacts({
        contacts: list.contacts,
        view: filter,
        bookId,
        labelIds: labelId ? (byLabel.get(labelId) ?? new Set<string>()) : null,
        letter: isServerSearch(typed) ? '' : typed,
        foundIds: search.ids,
    })

    const label = labelId ? labelMap.get(labelId) : undefined
    const book = books.find(entry => entry.id === bookId)
    const title = label?.name ?? book?.name ?? titleOfFilter(filter)

    const focusedId = useContactsShortcuts({
        contacts,
        listKey: `${filter ?? ''}:${labelId ?? ''}:${bookId ?? ''}:${typed}`,
        canWrite,
        canOpen: view === 'live',
    })

    return {
        typed,
        setTyped,
        title,
        contacts,
        canWrite,
        focusedId,
        /** A change of the order draws the list again from the top. */
        sortKey,
        isLoading: list.isLoading,
        isError: list.isError || search.isError,
        retry: search.isError ? search.retry : list.retry,
        emptyText: emptyTextOf({ typed, filter, labelName: label?.name }),
        /** Only an empty list with nothing that narrows it offers a new contact. */
        isNewOffered: canWrite && !typed && !filter && !labelId,
        labelsOf: (id: string) => labelsForIds(byContact.get(id) ?? []),
        actions: {
            toggleFavorite: (contact: { id: string; favorite: boolean | null }) =>
                mutations.toggleFavorite.mutate({
                    id: contact.id,
                    favorite: Boolean(contact.favorite),
                }),
            softDelete: (id: string) => mutations.softDelete.mutate(id),
            restore: (id: string) => mutations.restore.mutate(id),
            permanentDelete: (id: string) => mutations.permanentDelete.mutate(id),
        },
        /** The shown book, when the user can delete it. */
        deletableBook: canWrite && book && !book.default_for ? book : null,
        deleteBook: (id: string) => {
            // Before the delete: the page of a book that is gone shows nothing
            openList()
            mutations.deleteBook.mutate(id)
        },
    }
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
