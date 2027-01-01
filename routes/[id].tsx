import { DocumentTitle } from '@tinycld/core/client/components/DocumentTitle'
import { EmptyState } from '@tinycld/core/client/components/EmptyState'
import { KeyboardScrollView } from '@tinycld/core/client/components/KeyboardScrollView'
import { PageHeading } from '@tinycld/core/client/components/PageHeading'
import { PageLoading } from '@tinycld/core/client/components/PageLoading'
import { StarIcon } from '@tinycld/core/client/components/StarIcon'
import { packageHref } from '@tinycld/core/client/lib/org-routes'
import { useShortcutScope } from '@tinycld/core/client/lib/shortcuts'
import { useNavigateBack } from '@tinycld/core/client/lib/use-navigate-back'
import { usePkgAccessResult } from '@tinycld/core/client/lib/use-pkg-access'
import { Button } from '@tinycld/core/client/ui/button'
import { ShortcutButton } from '@tinycld/core/client/ui/shortcut-button'
import { useParams } from 'one'
import { Text, View } from 'react-native'
import { ContactAvatar } from '../components/ContactAvatar'
import { ContactForm } from '../components/ContactForm'
import { ContactLabels } from '../components/ContactLabels'
import { PageHeader } from '../components/PageHeader'
import { useContactMutations } from '../hooks/use-contact-mutations'
import { type EditContact, useEditContact } from '../hooks/use-edit-contact'
import { openList } from '../lib/contacts-href'
import { SAVE_SHORTCUT } from '../lib/save-shortcut'
import { displayNameOf } from '../shared/contact-name'

export { AppErrorBoundary as ErrorBoundary } from '@tinycld/core/client/components/AppErrorBoundary'

type Contact = NonNullable<EditContact['contact']>

const GONE = 'This contact is not there any more'

export default function ContactPage() {
    const { id = '' } = useParams<{ id: string }>()
    // A new form for another contact
    return <ContactDetail key={id} id={id} />
}

function ContactDetail({ id }: { id: string }) {
    const edit = useEditContact(id)
    const { access, isReady } = usePkgAccessResult('contacts')

    if (edit.isError) {
        return (
            <EmptyState
                message="The contact did not load."
                action={{ label: 'Try again', onPress: edit.retry }}
            />
        )
    }
    if (edit.isLoading || !isReady) return <PageLoading />
    // What the user typed stays on the screen when another device deletes the contact
    if (!edit.contact && !edit.isDirty) {
        return (
            <View className="flex-1 bg-background">
                <DocumentTitle pkg="Contacts" />
                <EmptyState
                    message={GONE}
                    action={{ label: 'Back to contacts', onPress: () => openList() }}
                />
            </View>
        )
    }
    return <ContactBody id={id} edit={edit} canWrite={access === 'full'} />
}

interface ContactBodyProps {
    id: string
    edit: EditContact
    canWrite: boolean
}

function ContactBody({ id, edit, canWrite }: ContactBodyProps) {
    const goBack = useNavigateBack(() => packageHref('contacts'))
    return (
        <View className="flex-1 bg-background">
            <DocumentTitle pkg="Contacts" title={edit.contact && displayNameOf(edit.contact)} />
            {/* Outside the scroll view, as on the page of a new contact: Save stays in view above a keyboard */}
            <View className="px-5 pt-5">
                <PageHeader onBack={goBack}>
                    <Actions edit={edit} isVisible={canWrite} />
                </PageHeader>
            </View>
            <KeyboardScrollView className="flex-1" contentContainerClassName="px-5 pb-5">
                <ContactTitle contact={edit.contact} />
                <ContactLabels contactId={id} isEditable={canWrite} />
                <ContactForm
                    control={edit.control}
                    isSubmitted={edit.isSubmitted}
                    onNameChange={edit.onNameChange}
                    isEditable={canWrite}
                />
            </KeyboardScrollView>
        </View>
    )
}

function Actions({ edit, isVisible }: { edit: EditContact; isVisible: boolean }) {
    const { toggleFavorite } = useContactMutations()
    const scopeOwner = useShortcutScope('compose')
    const { contact } = edit
    if (!isVisible) return null
    return (
        <>
            <StarToggle
                contact={contact}
                onPress={(id, favorite) => toggleFavorite.mutate({ id, favorite })}
            />
            <ShortcutButton
                label={edit.isSaving ? 'Saving...' : 'Save'}
                shortcut={SAVE_SHORTCUT}
                scopeOwner={scopeOwner}
                onPress={edit.onSave}
                isDisabled={edit.isSaving}
                size="sm"
                serverAction
            />
        </>
    )
}

function StarToggle({
    contact,
    onPress,
}: {
    contact: Contact | undefined
    onPress: (id: string, favorite: boolean) => void
}) {
    if (!contact) return null
    const isFavorite = Boolean(contact.favorite)
    return (
        <Button
            variant="ghost"
            size="icon"
            accessibilityLabel={isFavorite ? 'Unstar' : 'Star'}
            onPress={() => onPress(contact.id, isFavorite)}
        >
            <StarIcon isStarred={isFavorite} size={24} />
        </Button>
    )
}

/** The picture and the name, or the text that the contact is gone. */
function ContactTitle({ contact }: { contact: Contact | undefined }) {
    if (!contact) {
        return (
            <Text accessibilityRole="alert" className="mb-5 text-center text-sm text-destructive">
                {GONE}
            </Text>
        )
    }
    const name = displayNameOf(contact)
    return (
        <View className="mb-5 items-center gap-2">
            <ContactAvatar id={contact.id} name={name} email={contact.email ?? ''} size={80} />
            <PageHeading className="text-center text-2xl font-bold text-foreground">
                {name}
            </PageHeading>
            <Email email={contact.email} />
        </View>
    )
}

function Email({ email }: { email: string | null | undefined }) {
    if (!email) return null
    return <Text className="text-sm text-muted-foreground">{email}</Text>
}
