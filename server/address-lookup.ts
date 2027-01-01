import { db } from 'ferrobase:server'
import { provideAddressLookup } from '@tinycld/core/server/addressbook/registry'

// `db` has full authority, so the lookup reads only the books of the user
provideAddressLookup('contacts', async (userId, email) => {
    const books = await db.find('contacts/books', {
        where: { owner: { _eq: userId } },
        fields: ['id'],
        limit: 1_000,
    })
    if (books.length === 0) return false
    // `email` is in lower case, and so is each stored one: see `names.ts`
    const found = await db.find('contacts/contacts', {
        where: {
            book: { _in: books.map(book => book.id) },
            email: { _eq: email },
            deleted_at: { _is_null: true },
        },
        fields: ['email'],
        limit: 1,
    })
    return found.length > 0
})
