import { PageStack } from '@tinycld/core/client/components/PageStack'
import { PackageSidebar } from '@tinycld/core/client/components/workspace/PackageSidebar'
import { ContactsSidebar } from '../components/ContactsSidebar'
import { useDefaultBook } from '../hooks/use-default-book'

export { AppErrorBoundary as ErrorBoundary } from '@tinycld/core/client/components/AppErrorBoundary'

export default function ContactsLayout() {
    useDefaultBook()
    return (
        <PackageSidebar sidebar={<ContactsSidebar />}>
            <PageStack />
        </PackageSidebar>
    )
}
