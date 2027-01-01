import { rowFocusStyle } from '@tinycld/core/client/components/focusable-row'
import { HoverAction } from '@tinycld/core/client/components/HoverAction'
import { LabelDots } from '@tinycld/core/client/components/LabelBadge'
import { RowHoverActions } from '@tinycld/core/client/components/RowHoverActions'
import { StarIcon } from '@tinycld/core/client/components/StarIcon'
import { SuretyGuard } from '@tinycld/core/client/components/SuretyGuard'
import { type SwipeAction, SwipeableRow } from '@tinycld/core/client/components/SwipeableRow'
import { useBreakpoint } from '@tinycld/core/client/components/workspace/use-breakpoint'
import type { Label } from '@tinycld/core/client/lib/labels/use-labels'
import { useThemeColor } from '@tinycld/core/client/lib/use-app-theme'
import { useTouchTarget } from '@tinycld/core/client/lib/use-touch-target'
import { Menu } from '@tinycld/core/client/ui/menu'
import { Edit3, MoreVertical, RotateCcw, Star, Trash2 } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import type { Contact } from '../hooks/use-contacts'
import { openContact } from '../lib/contacts-href'
import { displayNameOf } from '../shared/contact-name'
import { ContactAvatar } from './ContactAvatar'

export interface RowActions {
    toggleFavorite: (contact: Contact) => void
    softDelete: (id: string) => void
    restore: (id: string) => void
    permanentDelete: (id: string) => void
}

interface ContactRowProps {
    contact: Contact
    labels: Label[]
    actions: RowActions
    /** False for a user with read-only access: no control writes. */
    canWrite: boolean
    isFocused: boolean
    isFirst: boolean
}

/** What the controls of a row do. The two deletes ask first. */
interface RowControls {
    name: string
    isDeleted: boolean
    isFavorite: boolean
    onStar: () => void
    onEdit: () => void
    onRestore: () => void
    onDelete: () => void
    onPermanentDelete: () => void
}

export function ContactRow(props: ContactRowProps) {
    const { contact, actions } = props
    const name = displayNameOf(contact)
    return (
        // Outside the row: a press in a dialog must not open the contact
        <SuretyGuard
            title={`Permanently delete "${name}"?`}
            message="This cannot be undone."
            confirmLabel="Delete permanently"
            onConfirmed={() => actions.permanentDelete(contact.id)}
        >
            {onPermanentDelete => (
                // Not the text of `ConfirmTrash`: nothing removes a deleted contact after some time
                <SuretyGuard
                    title={`Delete "${name}"?`}
                    message="It moves to Deleted, where you can restore it."
                    confirmLabel="Delete"
                    onConfirmed={() => actions.softDelete(contact.id)}
                >
                    {onDelete => (
                        <RowBody
                            {...props}
                            controls={{
                                name,
                                isDeleted: Boolean(contact.deleted_at),
                                isFavorite: Boolean(contact.favorite),
                                onStar: () => actions.toggleFavorite(contact),
                                onEdit: () => openContact(contact.id),
                                onRestore: () => actions.restore(contact.id),
                                onDelete,
                                onPermanentDelete,
                            }}
                        />
                    )}
                </SuretyGuard>
            )}
        </SuretyGuard>
    )
}

function RowBody({
    contact,
    labels,
    canWrite,
    isFocused,
    isFirst,
    controls,
}: ContactRowProps & { controls: RowControls }) {
    const [isHovered, setIsHovered] = useState(false)
    const isPhone = useBreakpoint() === 'mobile'
    // A finger has no hover, also in a wide window, so it gets the menu
    const isFinger = useTouchTarget() !== ''
    const borderColor = useThemeColor('border')
    const activeIndicator = useThemeColor('active-indicator')
    const swipeActions = useSwipeActions(controls)

    const hoverWebProps =
        Platform.OS === 'web'
            ? {
                  onMouseEnter: () => setIsHovered(true),
                  onMouseLeave: () => setIsHovered(false),
              }
            : {}
    const focusStyle = rowFocusStyle({ isFocused, isHovered, borderColor, activeIndicator })

    const row = (
        <Pressable
            testID={`contact-row-${contact.id}`}
            aria-current={isFocused ? 'true' : undefined}
            onPress={controls.isDeleted ? undefined : controls.onEdit}
            {...hoverWebProps}
        >
            <View
                className="w-full flex-row items-center gap-2 border-b border-border bg-background py-3 pl-1 pr-1"
                style={focusStyle}
            >
                <View className="w-[52px] items-start">
                    <ContactAvatar
                        id={contact.id}
                        name={controls.name}
                        email={contact.email ?? ''}
                    />
                </View>
                <RowText contact={contact} name={controls.name} labels={labels} isPhone={isPhone} />
                <Trailing
                    isVisible={canWrite}
                    hasMenu={isPhone || isFinger}
                    isHovered={isHovered}
                    isFirst={isFirst}
                    controls={controls}
                />
            </View>
        </Pressable>
    )

    return (
        <SwipeableRow actions={swipeActions} enabled={canWrite && isPhone}>
            {row}
        </SwipeableRow>
    )
}

// The swipe exists on native only
function useSwipeActions(controls: RowControls): SwipeAction[] {
    const warning = useThemeColor('warning')
    const danger = useThemeColor('danger')
    const success = useThemeColor('success')
    const info = useThemeColor('info')
    if (controls.isDeleted) {
        return [
            {
                icon: RotateCcw,
                label: 'Restore',
                onPress: controls.onRestore,
                backgroundColor: success,
            },
            {
                icon: Trash2,
                label: 'Delete',
                onPress: controls.onPermanentDelete,
                backgroundColor: danger,
            },
        ]
    }
    return [
        { icon: Trash2, label: 'Delete', onPress: controls.onDelete, backgroundColor: danger },
        { icon: Edit3, label: 'Edit', onPress: controls.onEdit, backgroundColor: info },
        {
            icon: Star,
            label: controls.isFavorite ? 'Unstar' : 'Star',
            onPress: controls.onStar,
            backgroundColor: warning,
        },
    ]
}

interface RowTextProps {
    contact: Contact
    name: string
    labels: Label[]
    isPhone: boolean
}

function RowText({ contact, name, labels, isPhone }: RowTextProps) {
    if (isPhone) {
        const details = [contact.email, contact.phone].filter(Boolean).join(' · ')
        return (
            <View className="min-w-0 flex-1 flex-row items-center gap-2">
                <View className="min-w-0 flex-1 gap-0.5">
                    <Text className="text-base font-medium text-foreground" numberOfLines={1}>
                        {name}
                    </Text>
                    <Text className="text-xs text-muted-foreground" numberOfLines={1}>
                        {details}
                    </Text>
                </View>
                <RowLabels labels={labels} />
            </View>
        )
    }
    return (
        <>
            <Text
                className="min-w-0 flex-[2] text-base font-medium text-foreground"
                numberOfLines={1}
            >
                {name}
            </Text>
            <Text className="min-w-0 flex-[2] text-sm text-muted-foreground" numberOfLines={1}>
                {contact.email}
            </Text>
            <View className="min-w-0 flex-1 flex-row items-center gap-2">
                <Text className="min-w-0 flex-1 text-sm text-muted-foreground" numberOfLines={1}>
                    {contact.phone}
                </Text>
                <RowLabels labels={labels} />
            </View>
        </>
    )
}

// A dot shows only a color, so the group says the names
function RowLabels({ labels }: { labels: Label[] }) {
    if (labels.length === 0) return null
    const names = labels.map(label => label.name).join(', ')
    return (
        <View role="img" aria-label={`Labels: ${names}`}>
            <LabelDots labels={labels} max={3} />
        </View>
    )
}

interface TrailingProps {
    isVisible: boolean
    hasMenu: boolean
    isHovered: boolean
    isFirst: boolean
    controls: RowControls
}

function Trailing({ isVisible, hasMenu, isHovered, isFirst, controls }: TrailingProps) {
    if (!isVisible) return null
    if (hasMenu) return <MenuTrailing controls={controls} />
    const position = isFirst ? 'below' : 'above'
    const rest: ReactNode = controls.isDeleted ? null : (
        <StarIcon isStarred={controls.isFavorite} size={18} />
    )
    return (
        <RowHoverActions
            isHovered={isHovered}
            rest={rest}
            hover={<HoverActions controls={controls} position={position} />}
        />
    )
}

function HoverActions({
    controls,
    position,
}: {
    controls: RowControls
    position: 'above' | 'below'
}) {
    const warning = useThemeColor('warning')
    if (controls.isDeleted) {
        return (
            <>
                <HoverAction
                    icon={RotateCcw}
                    label="Restore"
                    onPress={controls.onRestore}
                    tooltipPosition={position}
                />
                <HoverAction
                    icon={Trash2}
                    label="Delete permanently"
                    onPress={controls.onPermanentDelete}
                    tooltipPosition={position}
                />
            </>
        )
    }
    return (
        <>
            <HoverAction
                icon={Trash2}
                label="Delete"
                onPress={controls.onDelete}
                tooltipPosition={position}
            />
            <HoverAction
                icon={Edit3}
                label="Edit"
                onPress={controls.onEdit}
                tooltipPosition={position}
            />
            <HoverAction
                icon={Star}
                label={controls.isFavorite ? 'Unstar' : 'Star'}
                onPress={controls.onStar}
                iconColor={warning}
                iconFill={controls.isFavorite ? warning : 'transparent'}
                tooltipPosition={position}
            />
        </>
    )
}

// A phone browser has no hover and no swipe, so the menu has each action
function MenuTrailing({ controls }: { controls: RowControls }) {
    const mutedColor = useThemeColor('muted-foreground')
    const touchTarget = useTouchTarget()
    return (
        <View className="flex-row items-center">
            <StarButton isVisible={!controls.isDeleted} controls={controls} />
            <Menu
                trigger={
                    <Pressable
                        className={`items-center justify-center rounded-full p-1.5 ${touchTarget}`}
                        accessibilityRole="button"
                        accessibilityLabel="More actions"
                    >
                        <MoreVertical size={18} color={mutedColor} />
                    </Pressable>
                }
                placement="bottom-end"
                title={controls.name}
            >
                <MenuItems controls={controls} />
            </Menu>
        </View>
    )
}

function StarButton({ isVisible, controls }: { isVisible: boolean; controls: RowControls }) {
    const touchTarget = useTouchTarget()
    if (!isVisible) return null
    return (
        <Pressable
            className={`items-center justify-center p-1 ${touchTarget}`}
            accessibilityRole="button"
            accessibilityLabel={controls.isFavorite ? 'Unstar' : 'Star'}
            onPress={event => {
                event.stopPropagation()
                controls.onStar()
            }}
        >
            <StarIcon isStarred={controls.isFavorite} size={18} />
        </Pressable>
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
