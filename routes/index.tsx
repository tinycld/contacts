import { DocumentTitle } from '@tinycld/core/client/components/DocumentTitle'
import { useParams } from 'one'
import { View } from 'react-native'
import { ContactListBody } from '../components/ContactListBody'
import { ListHeader } from '../components/ListHeader'
import { useContactList } from '../hooks/use-contact-list'
import type { ListParams } from '../lib/contacts-href'

export { AppErrorBoundary as ErrorBoundary } from '@tinycld/core/client/components/AppErrorBoundary'

export default function ContactsPage() {
    const list = useContactList(useParams<Record<keyof ListParams, string>>() as ListParams)
    const leaf = list.title === 'Contacts' ? undefined : list.title
    return (
        <View className="flex-1 bg-background">
            <DocumentTitle pkg="Contacts" title={leaf} />
            <ListHeader list={list} />
            <ContactListBody list={list} />
        </View>
    )
}
