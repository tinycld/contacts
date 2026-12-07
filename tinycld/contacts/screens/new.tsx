import { DocumentTitle } from '@tinycld/core/components/DocumentTitle'
import { HelpIcon } from '@tinycld/core/components/help/HelpIcon'
import { useAuth } from '@tinycld/core/lib/auth'
import { handleMutationErrorsWithForm } from '@tinycld/core/lib/errors'
import { mutation, useMutation } from '@tinycld/core/lib/mutations'
import { useOrgHref } from '@tinycld/core/lib/org-routes'
import { useStore } from '@tinycld/core/lib/pocketbase'
import { useThemeColor } from '@tinycld/core/lib/use-app-theme'
import { useNavigateBack } from '@tinycld/core/lib/use-navigate-back'
import { ButtonText, ServerActionButton } from '@tinycld/core/ui/button'
import { useForm, zodResolver } from '@tinycld/core/ui/form'
import { ArrowLeft } from 'lucide-react-native'
import { newRecordId } from 'pbtsdb/core'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { ContactForm } from '../components/ContactForm'
import { type ContactFormValues, contactSchema } from '../components/contactSchema'

export default function NewContactScreen() {
    const { user } = useAuth({ throwIfAnon: false })
    const [contactsCollection] = useStore('contacts')
    const fgColor = useThemeColor('foreground')
    const orgHref = useOrgHref()
    const navigateBack = useNavigateBack(() => orgHref('contacts'))

    const {
        control,
        handleSubmit,
        setError,
        getValues,
        formState: { errors, isSubmitted },
    } = useForm({
        mode: 'onChange',
        resolver: zodResolver(contactSchema),
        defaultValues: {
            first_name: '',
            last_name: '',
            email: '',
            phone: '',
            company: '',
            job_title: '',
            notes: '',
        },
    })

    const createContact = useMutation({
        mutationFn: mutation(function* (data: ContactFormValues) {
            if (!user) throw new Error('Not signed in')
            yield contactsCollection.insert({
                id: newRecordId(),
                first_name: data.first_name,
                last_name: data.last_name,
                email: data.email,
                phone: data.phone,
                company: data.company,
                job_title: data.job_title,
                notes: data.notes,
                // New contacts start un-favorited; favoriting is done afterward
                // via the star on the contact row or detail header.
                favorite: false,
                owner: user.id,
                // The urn:uuid: form RFC 6350 recommends, the same form the
                // server stamps on every other create path.
                vcard_uid: `urn:uuid:${crypto.randomUUID()}`,
            })
        }),
        onSuccess: navigateBack,
        onError: handleMutationErrorsWithForm({ setError, getValues }),
    })

    const onSubmit = () => void handleSubmit(data => createContact.mutate(data))()
    const canSubmit = !createContact.isPending && !!user

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            className="flex-1 bg-background"
        >
            <DocumentTitle pkg="Contacts" title="New contact" />
            <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
                <View className="flex-1 p-5">
                    <View className="flex-row justify-between items-center mb-5">
                        <View className="flex-row gap-3 items-center">
                            <Pressable onPress={navigateBack}>
                                <ArrowLeft size={24} color={fgColor} />
                            </Pressable>
                            <Text className="text-2xl font-bold text-foreground">
                                Create Contact
                            </Text>
                            <HelpIcon topic="contacts:adding-contacts" size={18} />
                        </View>
                        <ServerActionButton onPress={onSubmit} isDisabled={!canSubmit} size="sm">
                            <ButtonText>
                                {createContact.isPending ? 'Creating...' : 'Create'}
                            </ButtonText>
                        </ServerActionButton>
                    </View>

                    <ContactForm control={control} errors={errors} isSubmitted={isSubmitted} />
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    )
}
