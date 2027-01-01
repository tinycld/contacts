import { usePackage } from '@ferrobase/client/react'
import { eq } from '@tanstack/db'
import { useLiveQuery } from '@tanstack/react-db'
import { log } from '@tinycld/core/client/lib/logger'
import { useMutation } from '@tinycld/core/client/lib/mutations'
import { useLiveForm } from '@tinycld/core/client/ui/forms'
import { type ContactValues, columnsOf, contactSchema, valuesOf } from '../lib/contact-schema'
import { reloadCrashed } from '../lib/reload-crashed'
import schema from '../schema'

/** One contact, live, and the state of the form that changes it. */
export function useEditContact(id: string) {
    const contacts = usePackage('contacts').collection(schema.contacts)
    const { data, isLoading, isLoadingError, isCrashed, collection } = useLiveQuery({
        queryKey: ['contact', id],
        query: q =>
            q
                .from({ contact: contacts })
                .where(({ contact }) => eq(contact.id, id))
                .findOne(),
    })
    // A contact in Deleted has no page
    const contact = data && !data.deleted_at ? data : undefined

    const live = useLiveForm({
        schema: contactSchema,
        name: id,
        values: contact && valuesOf(contact),
        collection: 'contacts/contacts',
        rootMessage: true,
    })
    const { errors, isSubmitted } = live.form.formState

    const save = useMutation({
        mutationFn: function* (changes: Partial<ContactValues>) {
            yield contacts.update(id, draft => {
                Object.assign(draft, columnsOf(changes))
            })
        },
        onSuccess: (_saved, changes) => live.markSaved(changes),
        onError: live.onError,
    })
    const isSaving = save.isPending || live.isReading
    const onSave = async () => {
        const changes = await live.changes()
        if (changes && Object.keys(changes).length > 0) save.mutate(changes)
    }
    const retry = () => {
        reloadCrashed(contacts, collection).catch(error => log.error('contacts.detail', error))
    }

    return {
        contact,
        isLoading,
        isError: isLoadingError || isCrashed,
        retry,
        /** True when the user typed something that is not saved. The page then stays, also with no contact. */
        isDirty: live.isDirty,
        control: live.form.control,
        errors,
        isSubmitted,
        isSaving,
        onSave: () => void onSave(),
        onNameChange: () => {
            if (errors.first_name) void live.form.trigger('first_name')
        },
    }
}

export type EditContact = ReturnType<typeof useEditContact>
