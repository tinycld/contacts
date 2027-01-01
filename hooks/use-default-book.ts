import type { Connection } from '@ferrobase/client'
import { useFerrobase } from '@ferrobase/client/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Rpc } from '../ferrobase-rpc'

/**
 * Asks the server for the address book of the user, which makes it when there is none. It asks at the first screen of
 * the package, so that a CardDAV client finds the book of a user who is older than the package. It gives a function for
 * the id of the book. The id is null for a user with read-only access who has no book.
 */
export function useDefaultBook() {
    const { connection, userId } = useFerrobase()
    const queryClient = useQueryClient()
    const options = {
        queryKey: ['contacts-default-book', userId],
        queryFn: () => (connection as Connection<Rpc>).call('contacts.openBook', null),
        staleTime: Number.POSITIVE_INFINITY,
    }
    useQuery(options)
    // Waits for the call that runs, and asks again after one that failed
    return async () => (await queryClient.ensureQueryData(options)).id
}
