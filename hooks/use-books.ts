import { usePackage } from '@ferrobase/client/react'
import { eq } from '@tanstack/db'
import { useMyLiveQuery } from '@tinycld/core/client/lib/use-my-live-query'
import schema from '../schema'

export function useBooks() {
    const books = usePackage('contacts').collection(schema.books)
    const { data } = useMyLiveQuery(
        (q, { userId }) =>
            q
                .from({ book: books })
                .where(({ book }) => eq(book.owner, userId))
                .orderBy(({ book }) => book.name),
        { queryKey: ['contact-books'] }
    )
    return data ?? []
}
