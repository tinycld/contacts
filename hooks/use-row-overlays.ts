import { type RefObject, useMemo, useState } from 'react'
import type { ViewInstance } from 'react-native'
import type { RowActions } from '../components/row-controls'
import type { ContactList } from './use-contact-list'

export interface MenuTarget {
    contactId: string
    anchor: RefObject<ViewInstance | null>
    /** False while the menu closes: it keeps its title until it is gone. */
    isOpen: boolean
}

export interface ConfirmTarget {
    contactId: string
    isPermanent: boolean
    isOpen: boolean
}

const closed = <Target extends { isOpen: boolean }>(target: Target | null) =>
    target && { ...target, isOpen: false }

/**
 * The menu and the confirm dialog of the list, one of each. They name a contact by its id: a row of the list is used
 * again for another contact when the list scrolls or changes.
 */
export function useRowOverlays({ rows, actions: listActions }: ContactList) {
    const [menu, setMenu] = useState<MenuTarget | null>(null)
    const [confirm, setConfirm] = useState<ConfirmTarget | null>(null)
    const menuContact = menu ? rows.find(row => row.id === menu.contactId) : undefined
    const confirmContact = confirm ? rows.find(row => row.id === confirm.contactId) : undefined

    // A contact that leaves the list takes them with it, so that they do not open again when it comes back
    if (menu && !menuContact) setMenu(null)
    if (confirm && !confirmContact) setConfirm(null)

    // The same object in each render, so that a row draws again only when its contact changes
    const actions = useMemo<RowActions>(
        () => ({
            toggleFavorite: listActions.toggleFavorite,
            restore: listActions.restore,
            askDelete: contactId => setConfirm({ contactId, isPermanent: false, isOpen: true }),
            askPermanentDelete: contactId =>
                setConfirm({ contactId, isPermanent: true, isOpen: true }),
            openMenu: (contactId, anchor) => setMenu({ contactId, anchor, isOpen: true }),
        }),
        [listActions]
    )

    return {
        actions,
        menu: { target: menu, contact: menuContact, onClose: () => setMenu(closed) },
        confirm: { target: confirm, contact: confirmContact, onClose: () => setConfirm(closed) },
    }
}
