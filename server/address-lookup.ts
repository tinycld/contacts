import { db } from 'ferrobase:server'
import { provideAddressLookup } from '@tinycld/core/server/addressbook/registry'
import { packageGrantOf } from '@tinycld/core/server/pkgaccess'

// The most values that `_in` takes. A person can have more books: CardDAV makes them
const IN_AT_ONCE = 100

const BOOKS_PER_PAGE = 1_000

/** One page of the books of the user, by id, after the book `after`. */
function booksAfter(userId: string, after: string | undefined) {
    const owner = { _eq: userId }
    return db.find('contacts/books', {
        where: after === undefined ? { owner } : { owner, id: { _gt: after } },
        orderBy: [{ field: 'id', direction: 'asc' }],
        fields: ['id'],
        limit: BOOKS_PER_PAGE,
    })
}

async function hasContact(bookIds: string[], email: string) {
    for (let start = 0; start < bookIds.length; start += IN_AT_ONCE) {
        // `email` is in lower case, and so is each stored one: see `names.ts`
        const found = await db.find('contacts/contacts', {
            where: {
                book: { _in: bookIds.slice(start, start + IN_AT_ONCE) },
                email: { _eq: email },
                deleted_at: { _is_null: true },
            },
            fields: ['email'],
            limit: 1,
        })
        if (found.length > 0) return true
    }
    return false
}

/**
 * False for a user who reads nothing of contacts. It gives the same answer as `mayReadPackage` of the read rules, and
 * also refuses a user who is disabled or gone.
 */
async function mayReadContacts(userId: string) {
    // Not the level: it is `none` also for a guest with no row, whose grant is `shared` and who reads their own books
    return (await packageGrantOf(db, { id: userId }, 'contacts')) !== 'none'
}

// `db` has full authority, so no read rule holds: the lookup asks the grant, and reads only the books of the user
provideAddressLookup('contacts', async (userId, email) => {
    if (!(await mayReadContacts(userId))) return false
    let after: string | undefined
    do {
        const books = await booksAfter(userId, after)
        const ids = books.map(book => book.id)
        if (await hasContact(ids, email)) return true
        after = ids.length === BOOKS_PER_PAGE ? ids.at(-1) : undefined
    } while (after !== undefined)
    return false
})
