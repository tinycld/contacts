import { usePackage } from '@ferrobase/client/react'
import { useMutation } from '@tinycld/core/client/lib/mutations'
import schema from '../schema'

// A failed write shows the message of the server, such as `uid_taken` for a restore
export function useContactMutations() {
    const contactsPackage = usePackage('contacts')
    const contacts = contactsPackage.collection(schema.contacts)
    const books = contactsPackage.collection(schema.books)

    const toggleFavorite = useMutation({
        mutationFn: function* ({ id, favorite }: { id: string; favorite: boolean }) {
            yield contacts.update(id, draft => {
                draft.favorite = !favorite
            })
        },
    })
    const softDelete = useMutation({
        mutationFn: function* (id: string) {
            yield contacts.update(id, draft => {
                draft.deleted_at = Date.now()
            })
        },
    })
    const restore = useMutation({
        mutationFn: function* (id: string) {
            yield contacts.update(id, draft => {
                draft.deleted_at = null
            })
        },
    })
    const permanentDelete = useMutation({
        mutationFn: function* (id: string) {
            yield contacts.delete(id)
        },
    })
    const deleteBook = useMutation({
        mutationFn: function* (id: string) {
            yield books.delete(id)
        },
    })
    return { toggleFavorite, softDelete, restore, permanentDelete, deleteBook }
}
