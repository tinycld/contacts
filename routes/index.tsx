import { DocumentTitle } from '@tinycld/core/client/components/DocumentTitle'
import { useParams } from 'one'
import { useState } from 'react'
import { View } from 'react-native'
import { ContactListBody } from '../components/ContactListBody'
import { ListHeader } from '../components/ListHeader'
import { type SearchField, scopeOf, useContactList } from '../hooks/use-contact-list'
import { type ContactSource, useContactPages } from '../hooks/use-contacts'
import { useLabelContacts } from '../hooks/use-label-contacts'
import type { ListParams } from '../lib/contacts-href'

export { AppErrorBoundary as ErrorBoundary } from '@tinycld/core/client/components/AppErrorBoundary'

interface PageProps {
    params: ListParams
    search: SearchField
}

export default function ContactsPage() {
    const params = useParams<Record<keyof ListParams, string>>() as ListParams
    const [typed, setTyped] = useState('')
    const search = { typed, setTyped }
    // A label reads its contacts in another way than the other views
    const Page = params.label ? LabelPage : ViewPage
    return <Page params={params} search={search} />
}

function ViewPage({ params, search }: PageProps) {
    const source = useContactPages(scopeOf(params), search.typed)
    return <ListPage params={params} search={search} source={source} />
}

function LabelPage({ params, search }: PageProps) {
    const source = useLabelContacts(scopeOf(params), params.label ?? '', search.typed)
    return <ListPage params={params} search={search} source={source} />
}

function ListPage({ params, search, source }: PageProps & { source: ContactSource }) {
    const list = useContactList(params, search, source)
    const leaf = list.title === 'Contacts' ? undefined : list.title
    return (
        <View className="flex-1 bg-background">
            <DocumentTitle pkg="Contacts" title={leaf} />
            <ListHeader list={list} />
            <ContactListBody list={list} />
        </View>
    )
}
