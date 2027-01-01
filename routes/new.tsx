import { DocumentTitle } from '@tinycld/core/client/components/DocumentTitle'
import { EmptyState } from '@tinycld/core/client/components/EmptyState'
import { HelpIcon } from '@tinycld/core/client/components/help/HelpIcon'
import { KeyboardScrollView } from '@tinycld/core/client/components/KeyboardScrollView'
import { PageHeading } from '@tinycld/core/client/components/PageHeading'
import { PageLoading } from '@tinycld/core/client/components/PageLoading'
import { useShortcutScope } from '@tinycld/core/client/lib/shortcuts'
import { usePkgAccessResult } from '@tinycld/core/client/lib/use-pkg-access'
import { ShortcutButton } from '@tinycld/core/client/ui/shortcut-button'
import { View } from 'react-native'
import { ContactForm } from '../components/ContactForm'
import { PageHeader } from '../components/PageHeader'
import { useNewContact } from '../hooks/use-new-contact'
import { SAVE_SHORTCUT } from '../lib/save-shortcut'

export { AppErrorBoundary as ErrorBoundary } from '@tinycld/core/client/components/AppErrorBoundary'

export default function NewContactPage() {
    const { access, isReady } = usePkgAccessResult('contacts')
    if (!isReady) return <PageLoading />
    if (access !== 'full') {
        return <EmptyState message="You can read contacts, but you cannot add one." />
    }
    return <NewContactForm />
}

function NewContactForm() {
    const form = useNewContact()
    const scopeOwner = useShortcutScope('compose')
    const title = (
        <View className="flex-row items-center gap-2">
            <PageHeading className="text-xl font-bold text-foreground md:text-2xl">
                Create Contact
            </PageHeading>
            <HelpIcon topic="contacts:adding-contacts" size={18} />
        </View>
    )
    return (
        <View className="flex-1 bg-background">
            <DocumentTitle pkg="Contacts" title="New contact" />
            {/* Outside the scroll view, as in the form editor of core: Create stays in view above a keyboard */}
            <View className="px-5 pt-5">
                <PageHeader onBack={form.goBack} title={title}>
                    <ShortcutButton
                        label={form.isSaving ? 'Creating...' : 'Create'}
                        shortcut={SAVE_SHORTCUT}
                        scopeOwner={scopeOwner}
                        onPress={form.onSave}
                        isDisabled={form.isSaving}
                        size="sm"
                        serverAction
                    />
                </PageHeader>
            </View>
            <KeyboardScrollView className="flex-1" contentContainerClassName="px-5 pb-5">
                <ContactForm
                    control={form.control}
                    isSubmitted={form.isSubmitted}
                    onNameChange={form.onNameChange}
                    isEditable
                />
            </KeyboardScrollView>
        </View>
    )
}
