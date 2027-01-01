// The default address book of a user: new contacts go there
import { hooks, reject, type Tx } from 'ferrobase:server'
import { packageAccessOf } from '@tinycld/core/server/pkgaccess'

const BOOKS = 'contacts/books'
const DEFAULT_NAME = 'Contacts'

export async function findDefaultBook(
    db: Pick<Tx, 'find'>,
    userId: string
): Promise<string | null> {
    const [book] = await db.find(BOOKS, {
        where: { default_for: { _eq: userId } },
        fields: ['id'],
        limit: 1,
    })
    return book?.id ?? null
}

// The unique index on `default_for`: another call made the book between the read and the write of this one
const isTaken = (error: unknown) =>
    error instanceof Error &&
    'code' in error &&
    error.code === 'conflict' &&
    'field' in error &&
    error.field === 'default_for'

/** The id of the default book, which it makes when there is none. `db` has full authority: no client writes `default_for`. */
export async function defaultBookOf(db: Pick<Tx, 'find' | 'create'>, userId: string) {
    const found = await findDefaultBook(db, userId)
    if (found !== null) return found
    try {
        const book = { owner: userId, default_for: userId, name: DEFAULT_NAME }
        return (await db.create(BOOKS, book)).id
    } catch (error) {
        if (!isTaken(error)) throw error
        const other = await findDefaultBook(db, userId)
        if (other === null) throw error
        return other
    }
}

hooks.after('users', 'create', async ({ record, db }) => {
    // This run can be late, so the user can be gone or disabled by now. A guest gets the book at the first call of
    // `contacts.openBook` after an admin raises the access
    await db.transaction(async tx => {
        if ((await packageAccessOf(tx, record, 'contacts')) !== 'full') return
        await defaultBookOf(tx, record.id)
    })
})

// The format characters, such as a space of no width or a soft hyphen. They show nothing, and `trim` keeps most
const NO_WIDTH = /\p{Cf}/gu

// `required` permits a text of white space, and CardDAV gives an empty text too
function requireName(name: string) {
    if (name.replace(NO_WIDTH, '').trim() === '') {
        throw reject('name_required', 'An address book needs a name.', { field: 'name' })
    }
}

hooks.before(BOOKS, 'create', ({ record }) => requireName(record.name))
hooks.before(BOOKS, 'update', ({ record }) => requireName(record.name))

// Interim for G199: the delete of a book removes its contacts in one transaction, and the audit hook of core runs for
// all of them under one CPU limit. Above about 1,000 contacts the delete fails. This goes at the pin that has the fix
const MOST_DELETED_WITH_BOOK = 250

hooks.before('contacts/books', 'delete', async ({ record, authority, db }) => {
    if (authority !== 'user') return
    if (record.default_for !== null) {
        throw reject('default_book', 'Your main address book cannot be deleted.')
    }
    // A contact in Deleted counts too: its row goes with the book
    const held = await db.find('contacts/contacts', {
        where: { book: { _eq: record.id } },
        fields: ['id'],
        limit: MOST_DELETED_WITH_BOOK + 1,
    })
    if (held.length > MOST_DELETED_WITH_BOOK) {
        throw reject(
            'book_too_large',
            `This address book has more than ${MOST_DELETED_WITH_BOOK} contacts. Delete contacts permanently first.`
        )
    }
})

// The new owner already has each book of the leaver here. The default book of the leaver becomes a usual book: the new
// owner keeps one default book of their own
hooks.offboard(async ({ user, to, db }) => {
    if (to === null) return
    const book = await findDefaultBook(db, user.id)
    if (book === null) return
    const leaver = user.name.trim() || user.email || 'a removed person'
    const changes = { default_for: null, name: `Contacts of ${leaver}` }
    await db.update(BOOKS, book, changes, { record: false })
})
