import { LabelBadge } from '@tinycld/core/client/components/LabelBadge'
import { useLabelMutations } from '@tinycld/core/client/lib/labels/use-label-mutations'
import {
    type Label,
    useLabels,
    useLabelsForRecord,
} from '@tinycld/core/client/lib/labels/use-labels'
import { useThemeColor } from '@tinycld/core/client/lib/use-app-theme'
import { useTouchTarget } from '@tinycld/core/client/lib/use-touch-target'
import { Button, ButtonText } from '@tinycld/core/client/ui/button'
import { PressableChoice } from '@tinycld/core/client/ui/choice'
import { Text, View } from 'react-native'

const COLLECTION = 'contacts/contacts'

/** The labels of a contact. A press puts a label on, or takes it off. */
export function ContactLabels({
    contactId,
    isEditable,
}: {
    contactId: string
    isEditable: boolean
}) {
    const { labels, isError, retry } = useLabels()
    const { labelIds } = useLabelsForRecord(contactId, COLLECTION)
    const { assignLabel, unassignLabel } = useLabelMutations()

    const toggle = (labelId: string) => {
        const target = { labelId, recordId: contactId, collection: COLLECTION }
        if (labelIds.has(labelId)) unassignLabel.mutate(target)
        else assignLabel.mutate(target)
    }
    // With read-only access, only the labels that the contact has
    const shown = isEditable ? labels : labels.filter(label => labelIds.has(label.id))

    if (isError) return <LabelsFailed onRetry={retry} />
    if (shown.length === 0) return null

    const items = shown.map(label => (
        <LabelToggle
            key={label.id}
            label={label}
            isAssigned={labelIds.has(label.id)}
            isEditable={isEditable}
            onPress={() => toggle(label.id)}
        />
    ))
    return (
        <View className="mb-5 gap-2">
            <Text className="text-sm font-semibold text-muted-foreground">Labels</Text>
            <View className="flex-row flex-wrap gap-2">{items}</View>
        </View>
    )
}

interface LabelToggleProps {
    label: Label
    isAssigned: boolean
    isEditable: boolean
    onPress: () => void
}

function LabelToggle({ label, isAssigned, isEditable, onPress }: LabelToggleProps) {
    const mutedColor = useThemeColor('muted-foreground')
    const touchTarget = useTouchTarget()
    const color = isAssigned ? label.color : mutedColor
    if (!isEditable) return <LabelBadge name={label.name} color={color} />
    return (
        <PressableChoice
            kind="checkbox"
            isChecked={isAssigned}
            className={`items-center justify-center ${touchTarget}`}
            accessibilityLabel={label.name}
            onPress={onPress}
        >
            <LabelBadge name={label.name} color={color} />
        </PressableChoice>
    )
}

function LabelsFailed({ onRetry }: { onRetry: () => void }) {
    return (
        <View className="mb-5 flex-row flex-wrap items-center gap-2">
            <Text className="text-sm text-muted-foreground">Labels did not load.</Text>
            <Button variant="outline" size="sm" onPress={onRetry}>
                <ButtonText>Try again</ButtonText>
            </Button>
        </View>
    )
}
