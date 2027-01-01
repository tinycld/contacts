import { FlashList } from '@shopify/flash-list'
import { DataTableHeader } from '@tinycld/core/client/components/DataTableHeader'
import { EmptyState } from '@tinycld/core/client/components/EmptyState'
import { PageLoading } from '@tinycld/core/client/components/PageLoading'
import { SwipeableRowProvider } from '@tinycld/core/client/components/SwipeableRow'
import { useBreakpoint } from '@tinycld/core/client/components/workspace/use-breakpoint'
import { View } from 'react-native'
import type { ContactList } from '../hooks/use-contact-list'
import { openNewContact } from '../lib/contacts-href'
import { type SortField, useContactsUIStore } from '../stores/contacts-ui-store'
import { ContactRow } from './ContactRow'

const COLUMNS: { label: string; flex: number; sortField: SortField }[] = [
    { label: 'Name', flex: 2, sortField: 'first_name' },
    { label: 'Email', flex: 2, sortField: 'email' },
    { label: 'Phone', flex: 1, sortField: 'phone' },
]

export function ContactListBody({ list }: { list: ContactList }) {
    if (list.isError) {
        return (
            <EmptyState
                message="Your contacts did not load."
                action={{ label: 'Try again', onPress: list.retry }}
            />
        )
    }
    if (list.isLoading) return <PageLoading />
    if (list.contacts.length === 0) {
        const action = list.isNewOffered
            ? { label: '+ Add contact', onPress: openNewContact }
            : undefined
        return <EmptyState message={list.emptyText} action={action} />
    }
    return (
        <View className="min-h-0 flex-1">
            <TableHead />
            <Rows list={list} />
        </View>
    )
}

function TableHead() {
    const sortField = useContactsUIStore(s => s.sortField)
    const sortDirection = useContactsUIStore(s => s.sortDirection)
    const toggleSort = useContactsUIStore(s => s.toggleSort)
    if (useBreakpoint() === 'mobile') return null
    return (
        <View className="px-6">
            <DataTableHeader
                columns={COLUMNS}
                leadingWidth={52}
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={toggleSort}
            />
        </View>
    )
}

function Rows({ list }: { list: ContactList }) {
    const isPhone = useBreakpoint() === 'mobile'
    return (
        <SwipeableRowProvider>
            <FlashList
                // A new order of the same rows does not always move the recycled rows. And the list keeps its place, so
                // a short answer of a search could show only its end. So it mounts again
                key={`${list.sortKey}:${list.typed}`}
                data={list.contacts}
                keyExtractor={contact => contact.id}
                contentContainerStyle={{ paddingHorizontal: isPhone ? 12 : 24 }}
                renderItem={({ item, index }) => (
                    <ContactRow
                        // A recycled row would keep an open dialog for another contact
                        key={item.id}
                        contact={item}
                        labels={list.labelsOf(item.id)}
                        actions={list.actions}
                        canWrite={list.canWrite}
                        isFocused={item.id === list.focusedId}
                        isFirst={index === 0}
                    />
                )}
            />
        </SwipeableRowProvider>
    )
}
