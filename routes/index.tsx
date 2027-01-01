import { DocumentTitle } from '@tinycld/core/client/components/DocumentTitle'
import { PageHeading } from '@tinycld/core/client/components/PageHeading'
import { View } from 'react-native'

export { AppErrorBoundary as ErrorBoundary } from '@tinycld/core/client/components/AppErrorBoundary'

export default function ContactsPage() {
    return (
        <View className="flex-1 bg-background p-4">
            <DocumentTitle pkg="Contacts" />
            <PageHeading className="text-lg font-semibold text-foreground">Contacts</PageHeading>
        </View>
    )
}
