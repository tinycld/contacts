import { db } from 'ferrobase:server'
import { provideAddressLookup } from '@tinycld/core/server/addressbook/registry'
import { packageAccessOf } from '@tinycld/core/server/pkgaccess'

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
    if ((await packageAccessOf(db, { id: userId }, 'contacts')) !== 'none') return true
    // `none` is also the level of a guest with no row, who reads what the read rules give
    const account = await db.get('users', userId, { fields: ['role', 'disabled'] })
    if (account?.disabled !== false || account.role !== 'guest') return false
    const rows = await db.find('core/org_pkg_access', {
        where: { user: { _eq: userId }, pkg: { _eq: 'contacts' } },
        fields: ['access'],
        limit: 1,
    })
    return rows.length === 0
}

// `db` has full authority, so no read rule holds: the lookup asks the level, and reads only the books of the user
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
