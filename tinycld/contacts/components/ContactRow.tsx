import { useRecyclingState } from '@shopify/flash-list'
import { rowFocusStyle } from '@tinycld/core/components/focusable-row'
import { HoverAction } from '@tinycld/core/components/HoverAction'
import { LabelDots } from '@tinycld/core/components/LabelBadge'
import { RowHoverActions } from '@tinycld/core/components/RowHoverActions'
import { StarIcon } from '@tinycld/core/components/StarIcon'
import { SuretyGuard } from '@tinycld/core/components/SuretyGuard'
import { SwipeableRow } from '@tinycld/core/components/SwipeableRow'
import { useBreakpoint } from '@tinycld/core/components/workspace/useBreakpoint'
import { useOrgHref } from '@tinycld/core/lib/org-routes'
import { useThemeColor } from '@tinycld/core/lib/use-app-theme'
import { Menu } from '@tinycld/core/ui/menu'
import { useRouter } from 'expo-router'
import { Edit3, MoreVertical, RotateCcw, Star, Trash2 } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { ContactAvatar } from './ContactAvatar'

// The "starred" gold accent for the favorite hover-action. There is no
// semantic gold/amber theme token, so this mirrors the single source of
// truth in core's StarIcon (STARRED_COLOR) rather than repeating a bare
// hex literal inline — keeping the two star affordances in this row
// visually identical.
const STARRED_COLOR = '#facc15'

interface ContactRowProps {
    contact: {
        id: string
        first_name: string
        last_name: string
        email: string
        phone: string
        favorite: boolean
    }
    labels: { id: string; name: string; color: string }[]
    onToggleFavorite: () => void
    onDelete: () => void
    onRestore?: () => void
    onPermanentDelete?: () => void
    index?: number
    isFocused?: boolean
}

export function ContactRow({
    contact,
    labels,
    onToggleFavorite,
    onDelete,
    onRestore,
    onPermanentDelete,
    index,
    isFocused,
}: ContactRowProps) {
    const router = useRouter()
    const orgHref = useOrgHref()
    const [isHovered, setIsHovered] = useRecyclingState(false, [contact.id])
    const borderColor = useThemeColor('border')
    const activeIndicator = useThemeColor('active-indicator')
    const warningColor = useThemeColor('warning')
    const dangerColor = useThemeColor('danger')
    const successColor = useThemeColor('success')
    const infoColor = useThemeColor('info')

    const displayName = [contact.first_name, contact.last_name].filter(Boolean).join(' ')

    const hoverWebProps =
        Platform.OS === 'web'
            ? {
                  onMouseEnter: () => setIsHovered(true),
                  onMouseLeave: () => setIsHovered(false),
              }
            : {}

    const tooltipPosition = index === 0 ? ('below' as const) : ('above' as const)

    const navigateToContact = onRestore
        ? undefined
        : () => router.push(orgHref('contacts/[id]', { id: contact.id }))

    const isCompact = useBreakpoint() === 'mobile'

    const isTrashView = Boolean(onRestore)

    // The phone's swipe Delete in the Deleted view opens the same confirm as
    // the desktop hover action: a permanent delete cannot be undone.
    const swipeActions = (openPermanentDelete: () => void) =>
        isTrashView
            ? [
                  {
                      icon: RotateCcw,
                      label: 'Restore',
                      onPress: () => onRestore?.(),
                      backgroundColor: successColor,
                  },
                  {
                      icon: Trash2,
                      label: 'Delete',
                      onPress: openPermanentDelete,
                      backgroundColor: dangerColor,
                  },
              ]
            : [
                  {
                      icon: Trash2,
                      label: 'Delete',
                      onPress: onDelete,
                      backgroundColor: dangerColor,
                  },
                  {
                      icon: Edit3,
                      label: 'Edit',
                      onPress: () => navigateToContact?.(),
                      backgroundColor: infoColor,
                  },
                  {
                      icon: Star,
                      label: contact.favorite ? 'Unstar' : 'Star',
                      onPress: onToggleFavorite,
                      backgroundColor: warningColor,
                  },
              ]

    const effectStyle = rowFocusStyle({ isFocused, isHovered, borderColor, activeIndicator })

    const renderRow = (openPermanentDelete: () => void) => (
        <Pressable
            onPress={navigateToContact}
            {...hoverWebProps}
            style={{ width: '100%' }}
            testID={index !== undefined ? `contact-row-${index}` : undefined}
        >
            <View
                className="flex-row items-center pr-1 py-3 gap-2 border-b border-border bg-background"
                style={[
                    {
                        width: '100%',
                        paddingLeft: isCompact ? 4 : 12,
                    },
                    effectStyle,
                ]}
            >
                {/* Avatar lives in a fixed-width leading column on both
                    breakpoints so the flex-tracked columns (which the header
                    also uses) start at the same offset for header and row. */}
                <View style={{ width: 52, alignItems: 'flex-start' }}>
                    <ContactAvatar name={displayName} email={contact.email} colorKey={contact.id} />
                </View>
                {isCompact ? (
                    <View className="flex-1 flex-row items-center gap-2 min-w-0">
                        <View className="flex-1 gap-0.5 min-w-0">
                            <Text
                                className="text-base font-medium text-foreground"
                                numberOfLines={1}
                            >
                                {displayName}
                            </Text>
                            <Text className="text-xs text-muted-foreground" numberOfLines={1}>
                                {[contact.email, contact.phone].filter(Boolean).join(' · ')}
                            </Text>
                        </View>
                        {labels.length > 0 ? <LabelDots labels={labels} max={3} /> : null}
                    </View>
                ) : (
                    <>
                        <Text
                            className="text-base font-medium text-foreground"
                            style={{ flex: 2, flexBasis: 0, minWidth: 0 }}
                            numberOfLines={1}
                        >
                            {displayName}
                        </Text>
                        <Text
                            className="text-sm text-muted-foreground"
                            style={{ flex: 2, flexBasis: 0, minWidth: 0 }}
                            numberOfLines={1}
                        >
                            {contact.email}
                        </Text>
                        <View
                            className="flex-row items-center gap-2"
                            style={{ flex: 1, flexBasis: 0, minWidth: 0 }}
                        >
                            <Text
                                className="text-sm text-muted-foreground"
                                style={{ flex: 1, minWidth: 0 }}
                                numberOfLines={1}
                            >
                                {contact.phone}
                            </Text>
                            {labels.length > 0 ? <LabelDots labels={labels} max={3} /> : null}
                        </View>
                    </>
                )}
                {isCompact ? (
                    <CompactTrailing
                        isTrashView={isTrashView}
                        isFavorite={contact.favorite}
                        displayName={displayName}
                        onToggleFavorite={onToggleFavorite}
                        onRestore={() => onRestore?.()}
                        onOpenPermanentDelete={openPermanentDelete}
                    />
                ) : (
                    <RowHoverActions
                        isHovered={isHovered}
                        rest={
                            onRestore ? null : (
                                <Pressable
                                    className="p-1"
                                    onPress={e => {
                                        e.stopPropagation()
                                        onToggleFavorite()
                                    }}
                                >
                                    <StarIcon isStarred={contact.favorite} size={18} />
                                </Pressable>
                            )
                        }
                        hover={
                            onRestore && onPermanentDelete ? (
                                <>
                                    <HoverAction
                                        icon={RotateCcw}
                                        label="Restore"
                                        onPress={onRestore}
                                        tooltipPosition={tooltipPosition}
                                    />
                                    <HoverAction
                                        icon={Trash2}
                                        label="Delete permanently"
                                        onPress={openPermanentDelete}
                                        tooltipPosition={tooltipPosition}
                                    />
                                </>
                            ) : (
                                <>
                                    <ConfirmSoftDelete
                                        itemName={displayName}
                                        onConfirmed={onDelete}
                                    >
                                        {onOpen => (
                                            <HoverAction
                                                icon={Trash2}
                                                label="Delete"
                                                onPress={onOpen}
                                                tooltipPosition={tooltipPosition}
                                            />
                                        )}
                                    </ConfirmSoftDelete>
                                    <HoverAction
                                        icon={Edit3}
                                        label="Edit"
                                        onPress={() => navigateToContact?.()}
                                        tooltipPosition={tooltipPosition}
                                    />
                                    <HoverAction
                                        icon={Star}
                                        label={contact.favorite ? 'Unstar' : 'Star'}
                                        onPress={onToggleFavorite}
                                        iconColor={STARRED_COLOR}
                                        iconFill={contact.favorite ? STARRED_COLOR : 'transparent'}
                                        tooltipPosition={tooltipPosition}
                                    />
                                </>
                            )
                        }
                    />
                )}
            </View>
        </Pressable>
    )

    // One confirm serves every permanent-delete action of the row: the desktop
    // hover action, the phone's ⋯ menu, and the native swipe action.
    const renderFramedRow = (openPermanentDelete: () => void) => {
        const row = renderRow(openPermanentDelete)
        if (!isCompact) return row
        return <SwipeableRow actions={swipeActions(openPermanentDelete)}>{row}</SwipeableRow>
    }

    return (
        <ConfirmPermanentDelete itemName={displayName} onConfirmed={() => onPermanentDelete?.()}>
            {renderFramedRow}
        </ConfirmPermanentDelete>
    )
}

interface CompactTrailingProps {
    isTrashView: boolean
    isFavorite: boolean
    displayName: string
    onToggleFavorite: () => void
    onRestore: () => void
    onOpenPermanentDelete: () => void
}

// At phone width a live row shows its star. A row in the Deleted view shows a
// ⋯ menu with Restore and Delete permanently: swipe actions exist on native
// only, and a phone browser has no hover, so without the menu a phone browser
// could not restore or delete a contact at all.
function CompactTrailing({
    isTrashView,
    isFavorite,
    displayName,
    onToggleFavorite,
    onRestore,
    onOpenPermanentDelete,
}: CompactTrailingProps) {
    const mutedColor = useThemeColor('muted-foreground')

    if (!isTrashView) {
        return (
            <Pressable
                className="p-1"
                onPress={e => {
                    e.stopPropagation()
                    onToggleFavorite()
                }}
            >
                <StarIcon isStarred={isFavorite} size={18} />
            </Pressable>
        )
    }

    return (
        <Menu
            trigger={
                <Pressable className="p-1.5 rounded-full" accessibilityLabel="More actions">
                    <MoreVertical size={18} color={mutedColor} />
                </Pressable>
            }
            placement="bottom-end"
            title={displayName}
        >
            <Menu.Item label="Restore" icon={RotateCcw} onSelect={onRestore} />
            <Menu.Item
                label="Delete permanently"
                icon={Trash2}
                onSelect={onOpenPermanentDelete}
                isDestructive
            />
        </Menu>
    )
}

interface ConfirmDeleteProps {
    children: (onOpen: () => void) => ReactNode
    itemName: string
    onConfirmed: () => void
}

// Not core's ConfirmTrash: its text says the item is removed after 30 days,
// and nothing purges deleted contacts. They stay in Deleted until the user
// restores them or deletes them permanently.
function ConfirmSoftDelete({ children, itemName, onConfirmed }: ConfirmDeleteProps) {
    return (
        <SuretyGuard
            title={`Delete "${itemName}"?`}
            message="It moves to Deleted, where you can restore it."
            confirmLabel="Delete"
            onConfirmed={onConfirmed}
        >
            {children}
        </SuretyGuard>
    )
}

// Not ConfirmTrash: that asks to move an item to the trash, and this row is
// already in the Deleted view, so the confirm must say the delete is final.
function ConfirmPermanentDelete({ children, itemName, onConfirmed }: ConfirmDeleteProps) {
    return (
        <SuretyGuard
            title={`Permanently delete "${itemName}"?`}
            message="This cannot be undone."
            confirmLabel="Delete permanently"
            onConfirmed={onConfirmed}
        >
            {children}
        </SuretyGuard>
    )
}
