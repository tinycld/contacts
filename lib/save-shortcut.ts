import type { ButtonShortcut } from '@tinycld/core/client/ui/shortcut-button'

/** ⌘↵ saves the form of a contact, also from a field. */
export const SAVE_SHORTCUT: ButtonShortcut = {
    keys: '$mod+Enter',
    scope: 'compose',
    allowInInputs: true,
}
