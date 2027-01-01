import {
    type Shortcut,
    useRegisterShortcuts,
    useShortcutScope,
} from '@tinycld/core/client/lib/shortcuts'
import { useMemo } from 'react'
import { openContact, openNewContact } from '../lib/contacts-href'
import { useContactsUIStore } from '../stores/contacts-ui-store'

interface Args {
    contacts: readonly { id: string }[]
    /** The focus starts again in another list. */
    listKey: string
    canWrite: boolean
    /** False in Deleted, where a contact has no page. */
    canOpen: boolean
    /** Brings the row at this place into view. */
    showRow: (index: number) => void
}

/** `j` and `k` move the focus in the list, `Enter` opens the contact, `c` makes one. */
export function useContactsShortcuts({ contacts, listKey, canWrite, canOpen, showRow }: Args) {
    const focus = useContactsUIStore(s => s.focus)
    const setFocus = useContactsUIStore(s => s.setFocus)
    const scopeOwner = useShortcutScope('list')

    const last = contacts.length - 1
    const index = focus?.listKey === listKey ? Math.min(focus.index, last) : null
    const focusedId = index === null ? null : (contacts[index]?.id ?? null)

    const shortcuts = useMemo<Shortcut[]>(() => {
        const move = (step: number) => {
            if (last < 0) return
            // From the store: a fast press can come before the list is drawn again
            const now = useContactsUIStore.getState().focus
            // The first press goes to the first row
            const next =
                now?.listKey === listKey ? Math.max(0, Math.min(now.index + step, last)) : 0
            setFocus({ listKey, index: next })
            showRow(next)
        }
        const shared = { scope: 'list', group: 'Contacts' } as const
        return [
            {
                ...shared,
                id: 'contacts.list.next',
                keys: 'j',
                description: 'Next contact',
                run: () => move(1),
            },
            {
                ...shared,
                id: 'contacts.list.prev',
                keys: 'k',
                description: 'Previous contact',
                run: () => move(-1),
            },
            {
                ...shared,
                id: 'contacts.list.open',
                keys: 'Enter',
                description: 'Open contact',
                when: () => canOpen && focusedId !== null,
                run: () => {
                    if (focusedId) openContact(focusedId)
                },
            },
            {
                ...shared,
                id: 'contacts.list.new',
                keys: 'c',
                description: 'New contact',
                when: () => canWrite,
                run: openNewContact,
            },
        ]
    }, [last, listKey, focusedId, canWrite, canOpen, setFocus, showRow])

    useRegisterShortcuts(shortcuts, scopeOwner)

    return focusedId
}
