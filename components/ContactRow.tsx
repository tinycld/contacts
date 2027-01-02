import { rowFocusStyle } from '@tinycld/core/client/components/focusable-row'
import { HoverAction } from '@tinycld/core/client/components/HoverAction'
import { LabelDots } from '@tinycld/core/client/components/LabelBadge'
import { RowHoverActions } from '@tinycld/core/client/components/RowHoverActions'
import { StarIcon } from '@tinycld/core/client/components/StarIcon'
import { type SwipeAction, SwipeableRow } from '@tinycld/core/client/components/SwipeableRow'
import { useBreakpoint } from '@tinycld/core/client/components/workspace/use-breakpoint'
import type { Label } from '@tinycld/core/client/lib/labels/use-labels'
import { useThemeColor } from '@tinycld/core/client/lib/use-app-theme'
import { useTouchTarget } from '@tinycld/core/client/lib/use-touch-target'
import { Edit3, MoreVertical, RotateCcw, Star, Trash2 } from 'lucide-react-native'
import { memo, type ReactNode, type RefObject, useRef, useState } from 'react'
import { Platform, Pressable, Text, View, type ViewInstance } from 'react-native'
import type { Contact } from '../hooks/use-contacts'
import { ContactAvatar } from './ContactAvatar'
import { controlsOf, type RowActions, type RowControls } from './row-controls'

interface ContactRowProps {
    contact: Contact
    labels: Label[]
    actions: RowActions
    /** False for a user with read-only access: no control writes. */
    canWrite: boolean
    isFocused: boolean
    isFirst: boolean
}

/**
 * One row. The list uses it again for another contact, so it keeps no state of a contact: its menu and its dialogs are
 * of the list.
 */
export const ContactRow = memo(function ContactRow({
    contact,
    labels,
    actions,
    canWrite,
    isFocused,
    isFirst,
}: ContactRowProps) {
    const controls = controlsOf(contact, actions)
    // The id, not a flag: a row that the pointer left without an event must not show its hover for the next contact
    const [hoveredId, setHoveredId] = useState<string | null>(null)
    const isHovered = hoveredId === contact.id
    const isPhone = useBreakpoint() === 'mobile'
    // A finger has no hover, also in a wide window, so it gets the menu
    const isFinger = useTouchTarget() !== ''
    const borderColor = useThemeColor('border')
    const activeIndicator = useThemeColor('active-indicator')
    const swipeActions = useSwipeActions(controls)

    const hoverWebProps =
        Platform.OS === 'web'
            ? {
                  onMouseEnter: () => setHoveredId(contact.id),
                  onMouseLeave: () => setHoveredId(null),
              }
            : {}
    const focusStyle = rowFocusStyle({ isFocused, isHovered, borderColor, activeIndicator })
    // A browser keeps the focus on a button that the next contact uses again, and Enter there writes to that contact. So
    // the buttons mount again for each contact. Only on web: in the native app, each mount of a part of a row costs memory
    const controlsKey = Platform.OS === 'web' ? contact.id : undefined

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
                    key={controlsKey}
                    isVisible={canWrite}
                    hasMenu={isPhone || isFinger}
                    isHovered={isHovered}
                    isFirst={isFirst}
                    controls={controls}
                    onOpenMenu={anchor => actions.openMenu(contact.id, anchor)}
                />
            </View>
        </Pressable>
    )

    return (
        <SwipeableRow rowId={contact.id} actions={swipeActions} enabled={canWrite && isPhone}>
            {row}
        </SwipeableRow>
    )
})

// The swipe exists on native only
function useSwipeActions(controls: RowControls): SwipeAction[] {
    if (controls.isDeleted) {
        return [
            { icon: RotateCcw, label: 'Restore', onPress: controls.onRestore, tone: 'success' },
            { icon: Trash2, label: 'Delete', onPress: controls.onPermanentDelete, tone: 'danger' },
        ]
    }
    return [
        { icon: Trash2, label: 'Delete', onPress: controls.onDelete, tone: 'danger' },
        { icon: Edit3, label: 'Edit', onPress: controls.onEdit, tone: 'info' },
        {
            icon: Star,
            label: controls.isFavorite ? 'Unstar' : 'Star',
            onPress: controls.onStar,
            tone: 'warning',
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
    onOpenMenu: RowMenuButtonProps['onOpenMenu']
}

function Trailing({ isVisible, hasMenu, isHovered, isFirst, controls, onOpenMenu }: TrailingProps) {
    if (!isVisible) return null
    if (hasMenu) return <MenuTrailing controls={controls} onOpenMenu={onOpenMenu} />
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
function MenuTrailing({ controls, onOpenMenu }: { controls: RowControls } & RowMenuButtonProps) {
    return (
        <View className="flex-row items-center">
            <StarButton isVisible={!controls.isDeleted} controls={controls} />
            <RowMenuButton onOpenMenu={onOpenMenu} />
        </View>
    )
}

interface RowMenuButtonProps {
    /** The menu of the list opens beside `anchor`. */
    onOpenMenu: (anchor: RefObject<ViewInstance | null>) => void
}

function RowMenuButton({ onOpenMenu }: RowMenuButtonProps) {
    const mutedColor = useThemeColor('muted-foreground')
    const touchTarget = useTouchTarget()
    const anchor = useRef<ViewInstance>(null)
    return (
        <Pressable
            ref={anchor}
            className={`items-center justify-center rounded-full p-1.5 ${touchTarget}`}
            accessibilityRole="button"
            accessibilityLabel="More actions"
            onPress={() => onOpenMenu(anchor)}
        >
            <MoreVertical size={18} color={mutedColor} />
        </Pressable>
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
