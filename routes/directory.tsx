import { Avatar } from '@tinycld/core/client/components/Avatar'
import { DocumentTitle } from '@tinycld/core/client/components/DocumentTitle'
import { EmptyState } from '@tinycld/core/client/components/EmptyState'
import { HelpIcon } from '@tinycld/core/client/components/help/HelpIcon'
import { PageHeading } from '@tinycld/core/client/components/PageHeading'
import { PageLoading } from '@tinycld/core/client/components/PageLoading'
import { useBreakpoint } from '@tinycld/core/client/components/workspace/use-breakpoint'
import { useThemeColor } from '@tinycld/core/client/lib/use-app-theme'
import { type Person, usePersons } from '@tinycld/core/client/lib/use-persons'
import { useTouchTarget } from '@tinycld/core/client/lib/use-touch-target'
import { PlainInput } from '@tinycld/core/client/ui/PlainInput'
import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { OpenSidebarButton } from '../components/OpenSidebarButton'

export { AppErrorBoundary as ErrorBoundary } from '@tinycld/core/client/components/AppErrorBoundary'

/** With this many persons or fewer, all show at one time. */
const NO_SEARCH_UP_TO = 5

// `PlainInput` sets its least height in a style, which wins over a class
const FINGER_HEIGHT = { minHeight: 44 } as const

const nameOf = ({ name, email }: Person) => name.trim() || email || 'Unnamed person'

/** The persons with an account who are no guests, and those of them that the search finds. */
function useDirectory() {
    const { persons, isReady, isError, retry } = usePersons()
    const [typed, setTyped] = useState('')
    const members = persons.filter(person => !person.isGuest)
    const isSearchShown = members.length > NO_SEARCH_UP_TO
    const text = isSearchShown ? typed.trim().toLowerCase() : ''
    const found = members.filter(
        person =>
            nameOf(person).toLowerCase().includes(text) ||
            Boolean(person.email?.toLowerCase().includes(text))
    )
    return { found, isReady, isError, retry, typed, setTyped, isSearchShown }
}

type Directory = ReturnType<typeof useDirectory>

export default function DirectoryPage() {
    const directory = useDirectory()
    const isPhone = useBreakpoint() === 'mobile'
    const title = directory.isReady ? `Directory (${directory.found.length})` : 'Directory'
    return (
        <View className="min-h-0 flex-1 bg-background">
            <DocumentTitle pkg="Contacts" title="Directory" />
            <View className="flex-row flex-wrap items-center justify-between gap-2 px-3 py-3 md:px-6">
                <View className="min-w-0 flex-row items-center gap-2">
                    <OpenSidebarButton isVisible={isPhone} />
                    <PageHeading className="text-xl font-bold text-foreground md:text-2xl">
                        {title}
                    </PageHeading>
                    <HelpIcon topic="contacts:directory" size={18} />
                </View>
                <MemberSearch directory={directory} />
            </View>
            <Members directory={directory} />
        </View>
    )
}

function MemberSearch({ directory }: { directory: Directory }) {
    const placeholderColor = useThemeColor('field-placeholder')
    const isFinger = useTouchTarget() !== ''
    if (!directory.isSearchShown) return null
    return (
        <PlainInput
            accessibilityLabel="Search members"
            placeholder="Search members..."
            placeholderTextColor={placeholderColor}
            value={directory.typed}
            onChangeText={directory.setTyped}
            className="min-w-0 grow rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground md:w-[250px] md:grow-0"
            style={isFinger ? FINGER_HEIGHT : undefined}
        />
    )
}

function Members({ directory }: { directory: Directory }) {
    if (directory.isError) {
        return (
            <EmptyState
                message="The directory did not load."
                action={{ label: 'Try again', onPress: directory.retry }}
            />
        )
    }
    if (!directory.isReady) return <PageLoading />
    if (directory.found.length === 0) return <EmptyState message="No members found." />
    const cards = directory.found.map(person => <MemberCard key={person.id} person={person} />)
    return (
        <ScrollView contentContainerClassName="flex-row flex-wrap gap-4 px-3 pb-5 md:px-6">
            {cards}
        </ScrollView>
    )
}

function MemberCard({ person }: { person: Person }) {
    const name = nameOf(person)
    return (
        <View className="w-[220px] items-center gap-3 rounded-lg border border-border bg-background p-3">
            <Avatar user={{ id: person.id, name, email: person.email }} size={56} />
            <View className="w-full items-center gap-1">
                <Text className="text-base font-semibold text-foreground" numberOfLines={1}>
                    {name}
                </Text>
                <MemberEmail email={person.email} />
            </View>
        </View>
    )
}

function MemberEmail({ email }: { email: string | null }) {
    if (!email) return null
    return (
        <Text className="text-xs text-muted-foreground" numberOfLines={1}>
            {email}
        </Text>
    )
}
