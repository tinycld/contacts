import { useBreakpoint } from '@tinycld/core/client/components/workspace/use-breakpoint'
import { useTouchTarget } from '@tinycld/core/client/lib/use-touch-target'
import { ConfirmDialog } from '@tinycld/core/client/ui/ConfirmDialog'
import { Menu } from '@tinycld/core/client/ui/menu'
import { Edit3, RotateCcw, Star, Trash2 } from 'lucide-react-native'
import type { Contact } from '../hooks/use-contacts'
import type { ConfirmTarget, MenuTarget } from '../hooks/use-row-overlays'
import { displayNameOf } from '../shared/contact-name'
import { controlsOf, type RowActions, type RowControls } from './row-controls'

interface RowMenuProps {
    target: MenuTarget | null
    contact: Contact | undefined
    actions: RowActions
    canWrite: boolean
    onClose: () => void
}

/** The menu of the row whose button was pressed. */
export function RowMenu({ target, contact, actions, canWrite, onClose }: RowMenuProps) {
    const isPhone = useBreakpoint() === 'mobile'
    const isFinger = useTouchTarget() !== ''
    if (!target || !contact) return null
    const controls = controlsOf(contact, actions)
    // The rows have no menu button without these, so the menu closes too
    const hasMenu = canWrite && (isPhone || isFinger)
    return (
        <Menu
            anchor={target.anchor}
            isOpen={target.isOpen && hasMenu}
            onOpenChange={isOpen => {
                if (!isOpen) onClose()
            }}
            placement="bottom-end"
            title={controls.name}
        >
            <MenuItems controls={controls} />
        </Menu>
    )
}

function MenuItems({ controls }: { controls: RowControls }) {
    if (controls.isDeleted) {
        return (
            <>
                <Menu.Item label="Restore" icon={RotateCcw} onSelect={controls.onRestore} />
                <Menu.Item
                    label="Delete permanently"
                    icon={Trash2}
                    onSelect={controls.onPermanentDelete}
                    isDestructive
                />
            </>
        )
    }
    return (
        <>
            <Menu.Item
                label={controls.isFavorite ? 'Unstar' : 'Star'}
                icon={Star}
                onSelect={controls.onStar}
            />
            <Menu.Item label="Edit" icon={Edit3} onSelect={controls.onEdit} />
            <Menu.Item label="Delete" icon={Trash2} onSelect={controls.onDelete} isDestructive />
        </>
    )
}

interface RowConfirmProps {
    target: ConfirmTarget | null
    contact: Contact | undefined
    onDelete: (id: string) => void
    onPermanentDelete: (id: string) => void
    onClose: () => void
}

/** Asks before a delete of the contact that `target` names. */
export function RowConfirm({
    target,
    contact,
    onDelete,
    onPermanentDelete,
    onClose,
}: RowConfirmProps) {
    if (!target || !contact) return null
    const name = displayNameOf(contact)
    // Not the text of `ConfirmTrash`: nothing removes a deleted contact after some time
    const text = target.isPermanent
        ? {
              title: `Permanently delete "${name}"?`,
              message: 'This cannot be undone.',
              confirmLabel: 'Delete permanently',
              run: onPermanentDelete,
          }
        : {
              title: `Delete "${name}"?`,
              message: 'It moves to Deleted, where you can restore it.',
              confirmLabel: 'Delete',
              run: onDelete,
          }
    return (
        <ConfirmDialog
            isOpen={target.isOpen}
            onClose={onClose}
            onConfirm={() => {
                text.run(contact.id)
                onClose()
            }}
            title={text.title}
            message={text.message}
            confirmLabel={text.confirmLabel}
            isDestructive
        />
    )
}
