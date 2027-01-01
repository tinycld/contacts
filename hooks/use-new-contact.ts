import { usePackage } from '@ferrobase/client/react'
import { handleMutationErrorsWithForm } from '@tinycld/core/client/lib/errors'
import { useMutation } from '@tinycld/core/client/lib/mutations'
import { saveNewRecord, useNewRecordId } from '@tinycld/core/client/lib/new-record'
import { packageHref } from '@tinycld/core/client/lib/org-routes'
import { useNavigateBack } from '@tinycld/core/client/lib/use-navigate-back'
import { UserError } from '@tinycld/core/client/lib/user-error'
import { useForm, zodResolver } from '@tinycld/core/client/ui/form'
import { type ContactValues, columnsOf, contactSchema, EMPTY_CONTACT } from '../lib/contact-schema'
import schema from '../schema'
import { useDefaultBook } from './use-default-book'

/** The state of the form that makes a contact. */
export function useNewContact() {
    const contacts = usePackage('contacts').collection(schema.contacts)
    const defaultBook = useDefaultBook()
    const record = useNewRecordId()
    const goBack = useNavigateBack(() => packageHref('contacts'))
    const { control, handleSubmit, setError, getValues, trigger, formState } = useForm({
        mode: 'onChange',
        resolver: zodResolver(contactSchema),
        defaultValues: EMPTY_CONTACT,
    })
    const { errors, isSubmitted } = formState

    const create = useMutation({
        mutationFn: async (values: ContactValues) => {
            const book = await defaultBook()
            if (book === null) throw new UserError('You cannot add contacts.')
            const columns = columnsOf(values)
            await saveNewRecord(contacts, record, {
                values: columns,
                insert: id =>
                    contacts.insert({
                        id,
                        ...columns,
                        book,
                        uid: `urn:uuid:${crypto.randomUUID()}`,
                        kind: 'individual',
                        favorite: false,
                    }),
                change: (id, changed) =>
                    contacts.update(id, draft => {
                        Object.assign(draft, changed)
                    }),
            })
        },
        onSuccess: goBack,
        onError: handleMutationErrorsWithForm({
            setError,
            getValues,
            rootMessage: true,
            operation: 'create contact',
        }),
    })

    return {
        control,
        errors,
        isSubmitted,
        isSaving: create.isPending,
        goBack,
        onSave: () => void handleSubmit(values => create.mutate(values))(),
        // The error of the first name is about the three names, so another name can end it
        onNameChange: () => {
            if (errors.first_name) void trigger('first_name')
        },
    }
}
