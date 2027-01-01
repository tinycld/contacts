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
}

/** `j` and `k` move the focus in the list, `Enter` opens the contact, `c` makes one. */
export function useContactsShortcuts({ contacts, listKey, canWrite, canOpen }: Args) {
    const focus = useContactsUIStore(s => s.focus)
    const setFocus = useContactsUIStore(s => s.setFocus)
    const scopeOwner = useShortcutScope('list')

    const last = contacts.length - 1
    const index = focus?.listKey === listKey ? Math.min(focus.index, last) : null
    const focusedId = index === null ? null : (contacts[index]?.id ?? null)

    const shortcuts = useMemo<Shortcut[]>(() => {
        const move = (step: number) => {
            if (last < 0) return
            // The first press goes to the first row
            const next = index === null ? 0 : Math.max(0, Math.min(index + step, last))
            setFocus({ listKey, index: next })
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
    }, [index, last, listKey, focusedId, canWrite, canOpen, setFocus])

    useRegisterShortcuts(shortcuts, scopeOwner)

    return focusedId
}
