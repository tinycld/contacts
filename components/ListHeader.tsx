import { HelpIcon } from '@tinycld/core/client/components/help/HelpIcon'
import { PageHeading } from '@tinycld/core/client/components/PageHeading'
import { SuretyGuard } from '@tinycld/core/client/components/SuretyGuard'
import { useBreakpoint } from '@tinycld/core/client/components/workspace/use-breakpoint'
import { useWorkspaceStore } from '@tinycld/core/client/lib/stores/workspace-store'
import { useThemeColor } from '@tinycld/core/client/lib/use-app-theme'
import { useTouchTarget } from '@tinycld/core/client/lib/use-touch-target'
import { Button, ButtonText } from '@tinycld/core/client/ui/button'
import { Menu } from '@tinycld/core/client/ui/menu'
import { PlainInput } from '@tinycld/core/client/ui/PlainInput'
import { ArrowUpDown, PanelLeft } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import type { ContactList } from '../hooks/use-contact-list'
import { type SortField, useContactsUIStore } from '../stores/contacts-ui-store'

const SORT_OPTIONS: readonly { field: SortField; label: string }[] = [
    { field: 'first_name', label: 'First name' },
    { field: 'last_name', label: 'Last name' },
    { field: 'email', label: 'Email' },
    { field: 'phone', label: 'Phone' },
    { field: 'company', label: 'Company' },
]

// `PlainInput` sets its least height in a style, which wins over a class
const FINGER_HEIGHT = { minHeight: 44 } as const

export function ListHeader({ list }: { list: ContactList }) {
    const isPhone = useBreakpoint() === 'mobile'
    const isFinger = useTouchTarget() !== ''
    const placeholderColor = useThemeColor('field-placeholder')
    const heading = list.isLoading ? list.title : `${list.title} (${list.contacts.length})`

    return (
        <View className="flex-row flex-wrap items-center justify-between gap-2 px-3 py-3 md:px-6">
            <View className="min-w-0 flex-row items-center gap-2">
                <OpenSidebarButton isVisible={isPhone} />
                <PageHeading className="text-xl font-bold text-foreground md:text-2xl">
                    {heading}
                </PageHeading>
                <HelpIcon topic="contacts:getting-started" size={18} />
            </View>
            <View className="min-w-0 grow flex-row items-center justify-end gap-2">
                <DeleteBookButton book={list.deletableBook} onDelete={list.deleteBook} />
                <PlainInput
                    accessibilityLabel="Search contacts"
                    placeholder="Search contacts..."
                    placeholderTextColor={placeholderColor}
                    value={list.typed}
                    onChangeText={list.setTyped}
                    className="min-w-0 grow rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground md:w-[250px] md:grow-0"
                    style={isFinger ? FINGER_HEIGHT : undefined}
                />
                <SortMenu isVisible={isPhone} />
            </View>
        </View>
    )
}

function OpenSidebarButton({ isVisible }: { isVisible: boolean }) {
    const setDrawerOpen = useWorkspaceStore(s => s.setDrawerOpen)
    const color = useThemeColor('foreground')
    if (!isVisible) return null
    return (
        <Button
            variant="ghost"
            size="icon"
            accessibilityLabel="Open sidebar"
            onPress={() => setDrawerOpen(true)}
        >
            <PanelLeft size={18} color={color} />
        </Button>
    )
}

// On a wide window, the head of the table sorts
function SortMenu({ isVisible }: { isVisible: boolean }) {
    const sortField = useContactsUIStore(s => s.sortField)
    const sortDirection = useContactsUIStore(s => s.sortDirection)
    const toggleSort = useContactsUIStore(s => s.toggleSort)
    const color = useThemeColor('muted-foreground')
    const touchTarget = useTouchTarget()
    if (!isVisible) return null

    const items = SORT_OPTIONS.map(({ field, label }) => {
        const isActive = sortField === field
        const arrow = sortDirection === 'asc' ? ' ↑' : ' ↓'
        return (
            <Menu.CheckboxItem
                key={field}
                label={isActive ? `${label}${arrow}` : label}
                isChecked={isActive}
                onToggle={() => toggleSort(field)}
            />
        )
    })
    return (
        <Menu
            trigger={
                <Pressable
                    className={`items-center justify-center p-2 ${touchTarget}`}
                    accessibilityRole="button"
                    accessibilityLabel="Sort contacts"
                >
                    <ArrowUpDown size={18} color={color} />
                </Pressable>
            }
            placement="bottom-end"
            title="Sort by"
        >
            {items}
        </Menu>
    )
}

function DeleteBookButton({
    book,
    onDelete,
}: {
    book: ContactList['deletableBook']
    onDelete: (id: string) => void
}) {
    if (!book) return null
    return (
        <SuretyGuard
            title={`Delete "${book.name}"?`}
            message="Its contacts are deleted too. This cannot be undone."
            confirmLabel="Delete address book"
            onConfirmed={() => onDelete(book.id)}
        >
            {onOpen => (
                <Button variant="outline" size="sm" onPress={onOpen}>
                    <ButtonText>Delete address book</ButtonText>
                </Button>
            )}
        </SuretyGuard>
    )
}
