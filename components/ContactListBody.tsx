import { FlashList } from '@shopify/flash-list'
import { DataTableHeader } from '@tinycld/core/client/components/DataTableHeader'
import { EmptyState } from '@tinycld/core/client/components/EmptyState'
import { PageLoading } from '@tinycld/core/client/components/PageLoading'
import { SwipeableRowProvider } from '@tinycld/core/client/components/SwipeableRow'
import { useBreakpoint } from '@tinycld/core/client/components/workspace/use-breakpoint'
import { Button, ButtonText } from '@tinycld/core/client/ui/button'
import { Platform, Text, View } from 'react-native'
import type { ContactList } from '../hooks/use-contact-list'
import { useRowOverlays } from '../hooks/use-row-overlays'
import { openNewContact } from '../lib/contacts-href'
import type { SortField } from '../lib/sort'
import { useContactsUIStore } from '../stores/contacts-ui-store'
import { ContactRow } from './ContactRow'
import { RowConfirm, RowMenu } from './RowOverlays'

const COLUMNS: { label: string; flex: number; sortField?: SortField }[] = [
    { label: 'Name', flex: 2, sortField: 'first_name' },
    { label: 'Email', flex: 2 },
    { label: 'Phone', flex: 1 },
]

// Interim for G233: above 10,000 contacts "Try again" does not always help, see the long list limits in README
const WAY_OUT =
    Platform.OS === 'web'
        ? 'If this does not help, reload the page.'
        : 'If this does not help, close the app and open it again.'
const LIST_FAILED = `Your contacts did not load. ${WAY_OUT}`
const NEXT_PAGE_FAILED = `More contacts did not load. ${WAY_OUT}`

export function ContactListBody({ list }: { list: ContactList }) {
    if (list.isTooWide) return <EmptyState message="Type more to narrow the search." />
    if (list.isError) {
        return (
            <EmptyState
                message={LIST_FAILED}
                action={{ label: 'Try again', onPress: list.retry }}
            />
        )
    }
    if (list.isLoading) return <PageLoading />
    if (list.rows.length === 0) {
        const action = list.isNewOffered
            ? { label: '+ Add contact', onPress: openNewContact }
            : undefined
        // A list that is cut says so also when no row of it is shown
        return (
            <View className="min-h-0 flex-1">
                <Notice text={list.notice} />
                <EmptyState message={list.emptyText} action={action} />
            </View>
        )
    }
    return (
        <View className="min-h-0 flex-1">
            <Notice text={list.notice} />
            <Notice text={list.labelsNotice} />
            <TableHead />
            <Rows list={list} />
        </View>
    )
}

function Notice({ text }: { text: string | null }) {
    if (text === null) return null
    return <Text className="px-3 pb-2 text-sm text-muted-foreground md:px-6">{text}</Text>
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
    const overlays = useRowOverlays(list)
    const loadNextPage = () => {
        // After a failure, only the button asks again: the footer changes the height, which ends the list again
        if (list.hasMore && !list.isLoadingMore && !list.isNextFailed) list.loadMore()
    }
    const showShown = ({ viewableItems }: { viewableItems: { index: number | null }[] }) => {
        const first = viewableItems[0]?.index
        if (typeof first === 'number') list.showFrom(first)
    }
    return (
        <SwipeableRowProvider>
            <FlashList
                ref={list.listRef}
                // A new order of the same rows does not always move the recycled rows. And the list keeps its place, so
                // a short answer of a search could show only its end. So it mounts again
                key={`${list.sortKey}:${list.typed}`}
                data={list.rows}
                keyExtractor={contact => contact.id}
                contentContainerStyle={{ paddingHorizontal: isPhone ? 12 : 24 }}
                onScroll={overlays.onListScroll}
                onEndReached={loadNextPage}
                onEndReachedThreshold={1}
                onViewableItemsChanged={showShown}
                ListFooterComponent={<ListEnd list={list} />}
                // No `key` on the row: the list uses a row again for another contact, and a key would mount it again
                renderItem={({ item, index }) => (
                    <ContactRow
                        contact={item}
                        labels={list.labelsOf(item.id)}
                        actions={overlays.actions}
                        canWrite={list.canWrite}
                        isFocused={item.id === list.focusedId}
                        isFirst={index === 0}
                    />
                )}
            />
            <RowMenu {...overlays.menu} actions={overlays.actions} />
            <RowConfirm
                {...overlays.confirm}
                onDelete={list.actions.softDelete}
                onPermanentDelete={list.actions.permanentDelete}
            />
        </SwipeableRowProvider>
    )
}

// A page that waits for the server has no error, so it offers no "Try again"
function ListEnd({ list }: { list: ContactList }) {
    if (list.nextPageWait !== null) {
        return (
            <Text className="py-3 text-center text-sm text-muted-foreground">
                {list.nextPageWait}
            </Text>
        )
    }
    if (!list.isNextFailed) return null
    return (
        <View className="flex-row flex-wrap items-center justify-center gap-2 py-3">
            <Text className="text-sm text-muted-foreground">{NEXT_PAGE_FAILED}</Text>
            <Button variant="outline" size="sm" onPress={list.loadMore}>
                <ButtonText>Try again</ButtonText>
            </Button>
        </View>
    )
}
