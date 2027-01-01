import type { Connection } from '@ferrobase/client'
import { useFerrobase, usePackage } from '@ferrobase/client/react'
import { eq } from '@tanstack/db'
import { useQuery } from '@tanstack/react-query'
import { useMyLiveQuery } from '@tinycld/core/client/lib/use-my-live-query'
import { usePkgAccessResult } from '@tinycld/core/client/lib/use-pkg-access'
import type { Rpc } from '../ferrobase-rpc'
import schema from '../schema'

/**
 * The address book for new contacts, live. The server makes it at the first screen of the package, so that a CardDAV
 * client finds the book of a user who is older than the package, and also when the access becomes full later. It gives a
 * function for the id of the book, which is null for a user who may not write and has no book.
 */
export function useDefaultBook() {
    const { connection, userId } = useFerrobase()
    const books = usePackage('contacts').collection(schema.books)
    const { access } = usePkgAccessResult('contacts')
    const { data, isReady } = useMyLiveQuery(
        (q, { userId }) =>
            q
                .from({ book: books })
                .where(({ book }) => eq(book.default_for, userId))
                .findOne(),
        { queryKey: ['contact-default-book'] }
    )
    const open = () => (connection as Connection<Rpc>).call('contacts.openBook', null)
    useQuery({
        queryKey: ['contacts-default-book', userId],
        queryFn: open,
        enabled: access === 'full' && isReady && !data,
    })
    // The server decides for a book that did not come yet, and no answer of before is kept
    return async () => data?.id ?? (await open()).id
}
