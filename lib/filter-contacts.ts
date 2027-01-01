import type { FerrobaseRow } from '@ferrobase/client'
import type schema from '../schema'

type Row = FerrobaseRow<typeof schema.contacts>
type Filtered = Pick<
    Row,
    | 'id'
    | 'book'
    | 'first_name'
    | 'last_name'
    | 'email'
    | 'company'
    | 'favorite'
    | 'deleted_at'
>

export interface ContactFilter<T extends Filtered = Filtered> {
    contacts: readonly T[]
    view?: 'favorites' | 'deleted'
    /** The contacts of the shown label. */
    labelIds?: ReadonlySet<string> | null
    bookId?: string | null
    /** A search of one character, which the server does not run. */
    letter?: string
    /** The contacts that the search of the server found. */
    foundIds?: ReadonlySet<string> | null
}

function hasText(contact: Filtered, text: string) {
    const name = `${contact.first_name ?? ''} ${contact.last_name ?? ''}`
    return [name, contact.email, contact.company].some(value => value?.toLowerCase().includes(text))
}

/** The contacts that the page shows, in the order of `contacts`. */
export function filterContacts<T extends Filtered>(input: ContactFilter<T>): T[] {
    const { view, labelIds, bookId, foundIds } = input
    const letter = input.letter?.trim().toLowerCase()
    return input.contacts.filter(
        contact =>
            (view === 'deleted') === Boolean(contact.deleted_at) &&
            (view !== 'favorites' || contact.favorite) &&
            (!labelIds || labelIds.has(contact.id)) &&
            (!bookId || contact.book === bookId) &&
            (!letter || hasText(contact, letter)) &&
            (!foundIds || foundIds.has(contact.id))
    )
}
