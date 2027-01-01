import { usePackage } from '@ferrobase/client/react'
import { and, eq, isNull, not } from '@tanstack/db'
import { useLiveQuery } from '@tanstack/react-db'
import { log } from '@tinycld/core/client/lib/logger'
import { reloadCrashed } from '../lib/reload-crashed'
import schema from '../schema'
import { useContactsUIStore } from '../stores/contacts-ui-store'

export type ContactView = 'live' | 'deleted'

/**
 * All contacts of the user, or all deleted ones, in the chosen order. The rules give only the own ones. The server
 * refuses a list of more than 10,000 rows, and the page then says that it did not load.
 */
export function useContacts(view: ContactView) {
    const contacts = usePackage('contacts').collection(schema.contacts)
    const sortField = useContactsUIStore(s => s.sortField)
    const sortDirection = useContactsUIStore(s => s.sortDirection)
    const result = useLiveQuery({
        queryKey: ['contacts', view, sortField, sortDirection],
        query: q =>
            q
                .from({ contact: contacts })
                .where(({ contact }) =>
                    and(
                        eq(contact.kind, 'individual'),
                        view === 'deleted'
                            ? not(isNull(contact.deleted_at))
                            : isNull(contact.deleted_at)
                    )
                )
                .orderBy(({ contact }) => contact[sortField], sortDirection)
                .orderBy(({ contact }) => contact.id),
    })
    const { data, isLoading, isLoadingError, isCrashed, collection } = result
    return {
        contacts: data ?? [],
        isLoading,
        isError: isLoadingError || isCrashed,
        retry: () => {
            reloadCrashed(contacts, collection).catch(error => log.error('contacts.list', error))
        },
    }
}

export type Contact = ReturnType<typeof useContacts>['contacts'][number]
