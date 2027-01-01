import { useBreakpoint } from '@tinycld/core/client/components/workspace/use-breakpoint'
import { useTouchTarget } from '@tinycld/core/client/lib/use-touch-target'
import { type RefObject, useMemo, useState } from 'react'
import { Platform, type ViewInstance } from 'react-native'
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

// A target that is closed stays the same object, so a second close draws nothing again
const closed = <Target extends { isOpen: boolean }>(target: Target | null) =>
    target?.isOpen ? { ...target, isOpen: false } : target

/**
 * The menu and the confirm dialog of the list, one of each. They name a contact by its id: a row of the list is used
 * again for another contact when the list scrolls or changes.
 */
export function useRowOverlays({ rows, actions: listActions, canWrite }: ContactList) {
    const [menu, setMenu] = useState<MenuTarget | null>(null)
    const [confirm, setConfirm] = useState<ConfirmTarget | null>(null)
    const menuContact = menu ? rows.find(row => row.id === menu.contactId) : undefined
    const confirmContact = confirm ? rows.find(row => row.id === confirm.contactId) : undefined
    const isPhone = useBreakpoint() === 'mobile'
    const isFinger = useTouchTarget() !== ''

    // A contact that leaves the list takes them with it, so that they do not open again when it comes back
    if (menu && !menuContact) setMenu(null)
    if (confirm && !confirmContact) setConfirm(null)
    // The rows have no menu button without these: a menu that only hides would show again when they come back
    if (menu?.isOpen && !(canWrite && (isPhone || isFinger))) setMenu(closed)

    // The same object in each render, so that a row draws again only when its contact changes
    const actions = useMemo<RowActions>(
        () => ({
            toggleFavorite: listActions.toggleFavorite,
            restore: listActions.restore,
            askDelete: contactId => setConfirm({ contactId, isPermanent: false, isOpen: true }),
            askPermanentDelete: contactId =>
                setConfirm({ contactId, isPermanent: true, isOpen: true }),
            // A second press on the button of the same row closes the menu
            openMenu: (contactId, anchor) =>
                setMenu(current =>
                    current?.isOpen && current.contactId === contactId
                        ? closed(current)
                        : { contactId, anchor, isOpen: true }
                ),
        }),
        [listActions]
    )

    return {
        actions,
        menu: { target: menu, contact: menuContact, onClose: () => setMenu(closed) },
        confirm: { target: confirm, contact: confirmContact, onClose: () => setConfirm(closed) },
        // A popover stays where it opened, beside another row after a scroll. A phone has a sheet with the name
        onListScroll: () => {
            if (isPhone || !menu?.isOpen) return
            focusInPlace(menu.anchor)
            setMenu(closed)
        },
    }
}

/**
 * Gives the focus back to the button of a menu that a scroll closes. The popover would do it with a scroll to the
 * button, which takes the list back from where the person scrolled it. With the focus there already, it does not.
 */
function focusInPlace(anchor: MenuTarget['anchor']) {
    if (Platform.OS !== 'web') return
    const button = anchor.current as unknown as HTMLElement | null
    button?.focus({ preventScroll: true })
}
