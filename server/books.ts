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

hooks.before('contacts/books', 'delete', ({ record, authority }) => {
    if (authority === 'user' && record.default_for !== null) {
        throw reject('default_book', 'Your main address book cannot be deleted.')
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
