import type { RefObject } from 'react'
import type { ViewInstance } from 'react-native'
import type { Contact } from '../hooks/use-contacts'
import { openContact } from '../lib/contacts-href'
import { displayNameOf } from '../shared/contact-name'

/** What a row can ask of the list. The list draws the menu and the dialogs, because a row is used again. */
export interface RowActions {
    toggleFavorite: (contact: Contact) => void
    restore: (id: string) => void
    askDelete: (id: string) => void
    askPermanentDelete: (id: string) => void
    openMenu: (id: string, anchor: RefObject<ViewInstance | null>) => void
}

/** The controls of one contact, for its row and for its menu. The two deletes ask first. */
export function controlsOf(contact: Contact, actions: RowActions) {
    return {
        name: displayNameOf(contact),
        isDeleted: Boolean(contact.deleted_at),
        isFavorite: Boolean(contact.favorite),
        onStar: () => actions.toggleFavorite(contact),
        onEdit: () => openContact(contact.id),
        onRestore: () => actions.restore(contact.id),
        onDelete: () => actions.askDelete(contact.id),
        onPermanentDelete: () => actions.askPermanentDelete(contact.id),
    }
}

export type RowControls = ReturnType<typeof controlsOf>
