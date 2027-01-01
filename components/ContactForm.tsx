import {
    type Control,
    type FieldErrors,
    FormErrorSummary,
    TextAreaInput,
    TextInput,
    useFormErrors,
} from '@tinycld/core/client/ui/form'
import { Building2, FileText, Mail, Phone, User } from 'lucide-react-native'
import { View } from 'react-native'
import type { ContactValues } from '../lib/contact-schema'

interface ContactFormProps {
    control: Control<ContactValues>
    isSubmitted: boolean
    /** False for a user with read-only access. */
    isEditable: boolean
    /** The last name or the company changed. */
    onNameChange: () => void
}

export function ContactForm(props: ContactFormProps) {
    const { control, isSubmitted, isEditable, onNameChange } = props
    // A refusal can come after the submit, which compiled code sees only through this hook
    const { root, ...others } = useFormErrors({ control })
    const refusal: FieldErrors<ContactValues> = { root }
    const fieldErrors: FieldErrors<ContactValues> = others
    return (
        <View className="gap-1">
            {/* A refusal of no field also shows with no submit: a contact that is gone has none */}
            <FormErrorSummary errors={refusal} title={null} variant="destructive" isEnabled />
            <FormErrorSummary errors={fieldErrors} isEnabled={isSubmitted} showFieldNames={false} />

            <View className="flex-row gap-2">
                <View className="min-w-0 flex-1">
                    <TextInput
                        name="first_name"
                        control={control}
                        label="First name"
                        labelIcon={User}
                        placeholder="First name"
                        editable={isEditable}
                        autoFocus={isEditable}
                    />
                </View>
                <View className="min-w-0 flex-1">
                    <TextInput
                        name="last_name"
                        control={control}
                        label="Last name"
                        placeholder="Last name"
                        editable={isEditable}
                        onValueChange={onNameChange}
                    />
                </View>
            </View>

            <TextInput
                name="company"
                control={control}
                label="Company"
                labelIcon={Building2}
                placeholder="Company"
                editable={isEditable}
                onValueChange={onNameChange}
            />

            <TextInput
                name="job_title"
                control={control}
                label="Job title"
                placeholder="Job title"
                editable={isEditable}
            />

            <TextInput
                name="email"
                control={control}
                label="Email"
                labelIcon={Mail}
                placeholder="email@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                editable={isEditable}
            />

            <TextInput
                name="phone"
                control={control}
                label="Phone"
                labelIcon={Phone}
                placeholder="Phone number"
                keyboardType="phone-pad"
                editable={isEditable}
            />

            <TextAreaInput
                name="notes"
                control={control}
                label="Notes"
                labelIcon={FileText}
                placeholder="Optional notes..."
                numberOfLines={3}
                editable={isEditable}
            />
        </View>
    )
}
