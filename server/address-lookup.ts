import { db } from 'ferrobase:server'
import { provideAddressLookup } from '@tinycld/core/server/addressbook/registry'

// The most values that `_in` takes. A person can have more books: CardDAV makes them
const IN_AT_ONCE = 100

// `db` has full authority, so the lookup reads only the books of the user
provideAddressLookup('contacts', async (userId, email) => {
    const books = await db.find('contacts/books', {
        where: { owner: { _eq: userId } },
        fields: ['id'],
        limit: 1_000,
    })
    for (let start = 0; start < books.length; start += IN_AT_ONCE) {
        // `email` is in lower case, and so is each stored one: see `names.ts`
        const found = await db.find('contacts/contacts', {
            where: {
                book: { _in: books.slice(start, start + IN_AT_ONCE).map(book => book.id) },
                email: { _eq: email },
                deleted_at: { _is_null: true },
            },
            fields: ['email'],
            limit: 1,
        })
        if (found.length > 0) return true
    }
    return false
})
