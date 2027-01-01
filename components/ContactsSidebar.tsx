import { LabelManagerDialog } from '@tinycld/core/client/components/LabelManagerDialog'
import {
    SidebarActionButton,
    SidebarDivider,
    SidebarHeading,
    SidebarItem,
    SidebarNav,
} from '@tinycld/core/client/components/sidebar-primitives'
import { openHelp, openHelpPackage } from '@tinycld/core/client/lib/help/open-help'
import { useLabels } from '@tinycld/core/client/lib/labels/use-labels'
import { packageHref } from '@tinycld/core/client/lib/org-routes'
import { useThemeColor } from '@tinycld/core/client/lib/use-app-theme'
import { usePkgAccess } from '@tinycld/core/client/lib/use-pkg-access'
import { useTouchTarget } from '@tinycld/core/client/lib/use-touch-target'
import { useUrl } from '@tinycld/core/client/lib/use-url'
import {
    Book,
    Building2,
    HelpCircle,
    Laptop,
    Settings,
    Star,
    Trash2,
    Users,
} from 'lucide-react-native'
import { useState } from 'react'
import { Pressable } from 'react-native'
import { useBooks } from '../hooks/use-books'
import { useContactCounts } from '../hooks/use-contact-counts'
import { type ListParams, openDirectory, openList, openNewContact } from '../lib/contacts-href'
import { countOf } from '../lib/list-pages'

/** The list that the address shows, or null on another page of the package. */
function useShownList(): ListParams | null {
    const { pathname, params } = useUrl<ListParams>()
    const home = packageHref('contacts') as string
    return pathname === home || pathname === `${home}/` ? params : null
}

export function ContactsSidebar() {
    const canWrite = usePkgAccess('contacts') === 'full'
    return (
        <SidebarNav>
            <CreateButton isVisible={canWrite} />
            <ViewItems />
            <BookItems />
            <SidebarDivider />
            <LabelItems />
            <SidebarDivider />
            <SidebarItem
                label="Connect a device"
                icon={Laptop}
                closesDrawer
                onPress={() => openHelp('contacts:carddav')}
            />
            <SidebarItem
                label="Help"
                icon={HelpCircle}
                closesDrawer
                onPress={() => openHelpPackage('contacts')}
            />
        </SidebarNav>
    )
}

function CreateButton({ isVisible }: { isVisible: boolean }) {
    if (!isVisible) return null
    return <SidebarActionButton label="+ Create contact" onPress={openNewContact} />
}

function ViewItems() {
    const shown = useShownList()
    const { live, deleted } = useContactCounts()
    const everyBook = { isFavorite: false, bookId: null }
    return (
        <>
            <SidebarItem
                label="Contacts"
                icon={Users}
                badge={countOf(live, everyBook)}
                isActive={shown !== null && !shown.filter && !shown.label && !shown.book}
                closesDrawer
                onPress={() => openList()}
            />
            <SidebarItem
                label="Favorites"
                icon={Star}
                badge={countOf(live, { isFavorite: true, bookId: null })}
                isActive={shown?.filter === 'favorites'}
                closesDrawer
                onPress={() => openList({ filter: 'favorites' })}
            />
            <DirectoryItem />
            <SidebarItem
                label="Deleted"
                icon={Trash2}
                badge={countOf(deleted, everyBook) || undefined}
                isActive={shown?.filter === 'deleted'}
                closesDrawer
                onPress={() => openList({ filter: 'deleted' })}
            />
        </>
    )
}

function DirectoryItem() {
    const { pathname } = useUrl()
    return (
        <SidebarItem
            label="Directory"
            icon={Building2}
            isActive={pathname.startsWith(`${packageHref('contacts')}/directory`)}
            closesDrawer
            onPress={openDirectory}
        />
    )
}

function BookItems() {
    const shown = useShownList()
    const books = useBooks()
    // One book is all contacts
    if (books.length < 2) return null
    const items = books.map(book => (
        <SidebarItem
            key={book.id}
            label={book.name}
            icon={Book}
            isActive={shown?.book === book.id}
            closesDrawer
            onPress={() => openList({ book: book.id })}
        />
    ))
    return (
        <>
            <SidebarDivider />
            <SidebarHeading>Address books</SidebarHeading>
            {items}
        </>
    )
}

function LabelItems() {
    const shown = useShownList()
    const { labels } = useLabels()
    const { byLabel } = useContactCounts()
    const [isManaging, setIsManaging] = useState(false)
    const mutedColor = useThemeColor('muted-foreground')
    const touchTarget = useTouchTarget()

    const items = labels.map(label => (
        <SidebarItem
            key={label.id}
            label={label.name}
            colorDot={label.color}
            badge={byLabel.get(label.id)}
            isActive={shown?.label === label.id}
            closesDrawer
            onPress={() => openList({ label: label.id })}
        />
    ))
    const manage = (
        <Pressable
            className={`items-center justify-center p-1.5 ${touchTarget}`}
            accessibilityRole="button"
            accessibilityLabel="Manage labels"
            onPress={() => setIsManaging(true)}
        >
            <Settings size={14} color={mutedColor} />
        </Pressable>
    )
    return (
        <>
            <SidebarHeading action={manage}>Labels</SidebarHeading>
            {items}
            <LabelManagerDialog isVisible={isManaging} onClose={() => setIsManaging(false)} />
        </>
    )
}
