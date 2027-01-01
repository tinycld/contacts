import { PageStack } from '@tinycld/core/client/components/PageStack'
import { PackageSidebar } from '@tinycld/core/client/components/workspace/PackageSidebar'
import { ContactsSidebar } from '../components/ContactsSidebar'

export { AppErrorBoundary as ErrorBoundary } from '@tinycld/core/client/components/AppErrorBoundary'

export default function ContactsLayout() {
    return (
        <PackageSidebar sidebar={<ContactsSidebar />}>
            <PageStack />
        </PackageSidebar>
    )
}
