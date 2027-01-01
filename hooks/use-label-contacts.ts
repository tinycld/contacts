import { usePackage } from '@ferrobase/client/react'
import { and, eq } from '@tanstack/db'
import { log } from '@tinycld/core/client/lib/logger'
import { useMyLiveQuery } from '@tinycld/core/client/lib/use-my-live-query'
import coreSchema from '@tinycld/core/schema'
import type { ContactScope } from '../lib/list-pages'
import { matchesSearch } from '../lib/match-search'
import { reloadCrashed } from '../lib/reload-crashed'
import schema from '../schema'
import { useContactsUIStore } from '../stores/contacts-ui-store'
import type { ContactSource } from './use-contacts'

/**
 * The contacts of a label. The query reads all assignments of the label and their contacts, so the list has all of them:
 * it has no pages, and it is filtered and searched on the device. The server refuses a label of more than 10,000
 * contacts, and the page then says that the contacts did not load.
 */
export function useLabelContacts(
    { view, isFavorite, bookId }: ContactScope,
    labelId: string,
    typed: string
): ContactSource {
    const assignments = usePackage('core').collection(coreSchema.label_assignments)
    const contacts = usePackage('contacts').collection(schema.contacts)
    const sortField = useContactsUIStore(s => s.sortField)
    const sortDirection = useContactsUIStore(s => s.sortDirection)
    const result = useMyLiveQuery(
        (q, { userId }) =>
            q
                // A `left` join from the assignments reads only their contacts. A join from the contacts reads each
                // contact of the user until it has a page
                .from({ row: assignments })
                .leftJoin({ contact: contacts }, ({ row, contact }) =>
                    eq(contact.id, row.record_id)
                )
                .where(({ row }) =>
                    and(
                        eq(row.user, userId),
                        eq(row.collection, 'contacts/contacts'),
                        eq(row.label, labelId)
                    )
                )
                .orderBy(({ contact }) => contact[sortField], sortDirection)
                .orderBy(({ contact }) => contact.id)
                .select(({ contact }) => ({
                    id: contact.id,
                    book: contact.book,
                    kind: contact.kind,
                    full_name: contact.full_name,
                    email: contact.email,
                    phone: contact.phone,
                    company: contact.company,
                    job_title: contact.job_title,
                    notes: contact.notes,
                    favorite: contact.favorite,
                    deleted_at: contact.deleted_at,
                })),
        { queryKey: ['contacts-of-label', labelId, sortField, sortDirection] }
    )
    const { data, isLoading, isLoadingError, isCrashed, collection } = result

    const rows = (data ?? []).flatMap(contact => {
        const { id, book, kind, deleted_at } = contact
        // An assignment of a contact that is gone has no contact
        if (id === undefined || kind !== 'individual') return []
        const isShown =
            (view === 'deleted') === Boolean(deleted_at) &&
            (!isFavorite || contact.favorite) &&
            (bookId === null || book === bookId) &&
            (!typed.trim() || matchesSearch(contact, typed))
        if (!isShown) return []
        const { full_name, email, phone, company, favorite } = contact
        return [{ id, full_name, email, phone, company, favorite, deleted_at }]
    }) as ContactSource['rows']

    const retry = async () => {
        await reloadCrashed(assignments, undefined)
        await reloadCrashed(contacts, collection)
    }

    return {
        rows,
        isLoading,
        isError: isLoadingError || isCrashed,
        retry: () => {
            retry().catch(error => log.error('contacts.label', error))
        },
        count: rows.length,
        notice: null,
        hasMore: false,
        isLoadingMore: false,
        isNextFailed: false,
        loadMore: () => {},
    }
}
