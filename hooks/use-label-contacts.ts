import { usePackage } from '@ferrobase/client/react'
import { and, eq } from '@tanstack/db'
import { log } from '@tinycld/core/client/lib/logger'
import { useMyLiveQuery } from '@tinycld/core/client/lib/use-my-live-query'
import coreSchema from '@tinycld/core/schema'
import { type ContactScope, cutLabel, MOST_ROWS, noticeOf } from '../lib/list-pages'
import { matchesSearch } from '../lib/match-search'
import { reloadCrashed } from '../lib/reload-crashed'
import schema from '../schema'
import { useContactsUIStore } from '../stores/contacts-ui-store'
import type { ContactSource } from './use-contacts'

/**
 * The contacts of a label, up to `MOST_ROWS` of them, filtered and searched on the device. It has no pages. The label is
 * on the assignment, which the server cannot filter contacts by. So a `left` join from the contacts reads page after page
 * of all contacts, and an ordered read stops at 1,000 rows: a limit of Ferrobase (ordered read, see the lane ledger).
 * So the query reads the first assignments by id, and one more. The order by name is only among these rows.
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
                .from({
                    row: q
                        .from({ assignment: assignments })
                        .where(({ assignment }) =>
                            and(
                                eq(assignment.user, userId),
                                eq(assignment.collection, 'contacts/contacts'),
                                eq(assignment.label, labelId)
                            )
                        )
                        // The id has no ties, so the server reads only these rows
                        .orderBy(({ assignment }) => assignment.id)
                        .limit(MOST_ROWS + 1),
                })
                // A `left` join from the assignments reads only their contacts, by id
                .leftJoin({ contact: contacts }, ({ row, contact }) =>
                    eq(contact.id, row.record_id)
                )
                .orderBy(({ contact }) => contact[sortField], sortDirection)
                .orderBy(({ contact }) => contact.id)
                .select(({ row, contact }) => ({
                    assignment: row.id,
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

    const label = cutLabel(data ?? [])
    const rows = label.rows.flatMap(contact => {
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
        notice: noticeOf({ isLabelCut: label.isCut }),
        isTooWide: false,
        hasMore: false,
        isLoadingMore: false,
        isNextFailed: false,
        loadMore: () => {},
    }
}
