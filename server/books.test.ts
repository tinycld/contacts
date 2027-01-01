import { newId, type Row, type WriteOp } from '@ferrobase/client'
import {
    insert,
    remove,
    rows,
    type SignedInClient,
    settleJobs,
    startCoreServer,
    startWithJobs,
    type TestServer,
    testClients,
    unseen,
    update,
} from '@tinycld/core/server-test-helpers'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const BOOKS = 'contacts/books'
const CONTACTS = 'contacts/contacts'

const defaultBook = { code: 'rejected', reason: 'default_book' }

let server: TestServer
let clients: ReturnType<typeof testClients>
let owner: SignedInClient

beforeAll(async () => {
    server = await startWithJobs(() => startCoreServer())
    clients = testClients(server)
    owner = await newUser('owner')
})

afterAll(async () => {
    clients?.close()
    await server?.stop()
})

/** A new user, after the work of the server for the new row. */
async function newUser(role: 'owner' | 'admin' | 'member' | 'guest') {
    const user = await clients.signIn(role)
    await settleJobs(server)
    return user
}

const openBook = ({ connection }: SignedInClient) => connection.call('contacts.openBook', null)

const booksOf = (user: SignedInClient) => rows(user, BOOKS)

async function defaultBookOf(user: SignedInClient) {
    const book = (await booksOf(user)).find(row => row.default_for === user.id)
    if (book === undefined) throw new Error(`${user.id} has no default book`)
    return book
}

const bookOf = (user: { id: string }, name: string) => ({ id: newId(), owner: user.id, name })

const contactIn = (book: Row) => ({
    id: newId(),
    book: book.id,
    first_name: 'Ada',
    uid: newId(),
})

const setAccess = (user: { id: string }, access: string) =>
    insert(owner, 'core/org_pkg_access', {
        id: newId(),
        user: user.id,
        pkg: 'contacts',
        access,
    })

/** With `transferTo`, the work of the removed person goes to that user. */
function askToRemove(leaver: SignedInClient, transferTo?: SignedInClient) {
    const query = transferTo === undefined ? '' : `?transferTo=${transferTo.id}`
    return owner.fetch(`/api/auth/admin/users/${leaver.id}${query}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: '{}',
    })
}

async function removeUser(leaver: SignedInClient, transferTo?: SignedInClient) {
    const answer = await askToRemove(leaver, transferTo)
    expect(answer.status).toBe(200)
    await settleJobs(server)
}

async function leaverWithContact() {
    const leaver = await newUser('member')
    const book = await defaultBookOf(leaver)
    const contact = await insert(leaver, CONTACTS, contactIn(book))
    // A test user has no name
    const name = 'Lee Leaver'
    await server.records.update('users', leaver.id, { name })
    return { leaver, book, contact, name }
}

/** The number of cards in each book of a seeded user, as a phone sees them. */
async function davBooksOf(email: string) {
    const user = await server.signInAs(email)
    const made = await user.fetch('/api/auth/app-passwords', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Phone', scopes: ['dav'] }),
    })
    const { password } = (await made.json()) as { password: string }
    const authorization = `Basic ${Buffer.from(`${email}:${password}`).toString('base64')}`
    const list = async (path: string) => {
        const answer = await server.fetch(path, {
            method: 'PROPFIND',
            headers: { authorization, depth: '1' },
        })
        const text = await answer.text()
        // Only the address of each answer: a property can have an address too
        const answers = text.matchAll(/<D:response><D:href>([^<]+)<\/D:href>/g)
        const found = [...answers].map(match => match[1] ?? '')
        // The first one is the asked collection itself
        return found.filter(href => href !== path)
    }
    const books = await list(`/dav/card/${user.id}/`)
    return Promise.all(books.map(async book => (await list(book)).length))
}

describe('the default book', () => {
    test('a new user gets one default book', async () => {
        for (const role of ['member', 'owner', 'admin'] as const) {
            const user = await newUser(role)
            const books = await booksOf(user)
            expect(books).toEqual([
                expect.objectContaining({
                    owner: user.id,
                    default_for: user.id,
                    name: 'Contacts',
                }),
            ])
            expect(await openBook(user)).toEqual({ id: books[0]?.id })
        }
    })

    // The hook of a new user runs after the seed, which makes the book of two of them itself
    test('a seeded user has one book', async () => {
        await settleJobs(server)
        // The seed makes no book for the admin, so the hook ran
        const expected = { user: 19, collaborator: 2, admin: 0 }
        for (const [name, contacts] of Object.entries(expected)) {
            const books = await davBooksOf(`${name}@tinycld.org`)
            expect(books, name).toEqual([contacts])
        }
    })

    test('the call takes no input', async () => {
        const member = await newUser('member')
        const input = { id: 'x' } as unknown as null
        await expect(member.connection.call('contacts.openBook', input)).rejects.toMatchObject({
            code: 'rejected',
            reason: 'bad_arguments',
        })
    })

    test('two calls at one time make one default book', async () => {
        const member = await newUser('member')
        await server.records.delete(BOOKS, String((await defaultBookOf(member)).id))
        const [first, second] = await Promise.all([openBook(member), openBook(member)])
        expect(second).toEqual(first)
        expect(await booksOf(member)).toEqual([expect.objectContaining(first as Row)])
    })

    test('a user from before the package gets a book at the first call', async () => {
        const member = await newUser('member')
        const old = await defaultBookOf(member)
        await server.records.delete(BOOKS, String(old.id))
        expect(await booksOf(member)).toEqual([])
        const opened = await openBook(member)
        expect(opened).not.toEqual({ id: old.id })
        expect(opened).toEqual({ id: (await defaultBookOf(member)).id })
    })

    test('a guest gets no book, and gets one after an admin raises the access', async () => {
        const guest = await newUser('guest')
        expect(await booksOf(guest)).toEqual([])
        await expect(openBook(guest)).rejects.toMatchObject({
            code: 'rejected',
            reason: 'package_no_access',
        })
        expect(await booksOf(guest)).toEqual([])
        await setAccess(guest, 'full')
        expect(await openBook(guest)).toEqual({ id: (await defaultBookOf(guest)).id })
    })

    test('read-only access gives the book that is there, and makes none', async () => {
        const member = await newUser('member')
        const book = await defaultBookOf(member)
        await setAccess(member, 'readonly')
        expect(await openBook(member)).toEqual({ id: book.id })
        await server.records.delete(BOOKS, String(book.id))
        expect(await openBook(member)).toEqual({ id: null })
        expect(await booksOf(member)).toEqual([])
    })

    test('nobody deletes the default book, and another book goes with its contacts', async () => {
        for (const user of [await newUser('member'), await newUser('admin')]) {
            const main = await defaultBookOf(user)
            await expect(remove(user, BOOKS, String(main.id))).rejects.toMatchObject(defaultBook)
            await expect(remove(owner, BOOKS, String(main.id))).rejects.toMatchObject(unseen)

            const other = await insert(user, BOOKS, bookOf(user, 'Work'))
            const contact = await insert(user, CONTACTS, contactIn(other))
            await update(user, BOOKS, other.id, { name: 'Old work' })
            await remove(user, BOOKS, other.id)
            expect(await server.records.get(CONTACTS, contact.id)).toBeNull()
            expect(await booksOf(user)).toEqual([main])
        }
    })
})

/** `count` contacts in `book`. The first `deleted` of them are in Deleted. */
async function fill(user: SignedInClient, book: Row, count: number, deleted = 0) {
    const ops: WriteOp[] = Array.from({ length: count }, (_, index) => ({
        op: 'insert',
        collection: CONTACTS,
        row: { ...contactIn(book), ...(index < deleted ? { deleted_at: Date.now() } : {}) },
    }))
    for (let first = 0; first < ops.length; first += 100) {
        await user.connection.write(ops.slice(first, first + 100))
    }
}

const contactsOf = async (user: SignedInClient, book: Row) =>
    (await rows(user, CONTACTS)).filter(row => row.book === book.id).length

const tooMany = {
    code: 'rejected',
    reason: 'book_too_large',
    message: 'This address book has more than 250 contacts. Delete contacts permanently first.',
}

describe('the delete of a large book', () => {
    test('a book with 250 contacts is deleted, and its contacts go', async () => {
        const member = await newUser('member')
        const book = await insert(member, BOOKS, bookOf(member, 'Work'))
        await fill(member, book, 250, 10)
        await remove(member, BOOKS, String(book.id))
        expect(await server.records.get(BOOKS, String(book.id))).toBeNull()
        expect(await contactsOf(member, book)).toBe(0)
    })

    // A contact in Deleted counts: the delete of the book removes its row too
    test('a book with 251 contacts stays, with each of them', async () => {
        const member = await newUser('member')
        const book = await insert(member, BOOKS, bookOf(member, 'Work'))
        await fill(member, book, 251, 51)
        await expect(remove(member, BOOKS, String(book.id))).rejects.toMatchObject(tooMany)
        expect(await server.records.get(BOOKS, String(book.id))).not.toBeNull()
        expect(await contactsOf(member, book)).toBe(251)
    })

    test('the default book is protected by its own rule', async () => {
        const member = await newUser('member')
        const main = await defaultBookOf(member)
        await fill(member, main, 251)
        await expect(remove(member, BOOKS, String(main.id))).rejects.toMatchObject(defaultBook)
    })
})

describe('the removal of a person', () => {
    test('the address book of a removed person goes to the new owner', async () => {
        const { leaver, book, contact } = await leaverWithContact()
        const heir = await newUser('member')
        const other = await newUser('member')
        await removeUser(leaver, heir)
        expect((await rows(heir, CONTACTS)).map(row => row.id)).toEqual([contact.id])
        expect((await booksOf(heir)).map(row => row.id)).toContain(book.id)
        for (const user of [other, owner]) {
            expect((await rows(user, CONTACTS)).map(row => row.id)).not.toContain(contact.id)
            expect((await booksOf(user)).map(row => row.id)).not.toContain(book.id)
        }
    })

    test('the new owner keeps one default book, and the other book has the name of the leaver', async () => {
        const { leaver, book, name } = await leaverWithContact()
        const heir = await newUser('member')
        const main = await defaultBookOf(heir)
        await removeUser(leaver, heir)
        const books = await booksOf(heir)
        expect(books).toHaveLength(2)
        expect(books).toContainEqual(main)
        expect(books).toContainEqual(
            expect.objectContaining({
                id: book.id,
                owner: heir.id,
                default_for: null,
                name: `Contacts of ${name}`,
            })
        )
        expect(await openBook(heir)).toEqual({ id: main.id })
    })

    test('the book of a leaver with no name has the email in its name', async () => {
        const { leaver, book } = await leaverWithContact()
        const heir = await newUser('member')
        await server.records.update('users', leaver.id, { name: '  ' })
        const email = String((await server.records.get('users', leaver.id))?.email)
        await removeUser(leaver, heir)
        expect(await server.records.get(BOOKS, String(book.id))).toMatchObject({
            name: `Contacts of ${email}`,
        })
    })

    test('with no new owner the book stays, and nobody reads it', async () => {
        const { leaver, book, contact } = await leaverWithContact()
        await removeUser(leaver)
        expect(await server.records.get(BOOKS, String(book.id))).toMatchObject({
            owner: leaver.id,
            default_for: leaver.id,
            name: 'Contacts',
        })
        expect(await server.records.get(CONTACTS, contact.id)).toMatchObject({ book: book.id })
        for (const user of [owner, await newUser('admin'), await newUser('member')]) {
            expect((await booksOf(user)).map(row => row.id)).not.toContain(book.id)
            expect((await rows(user, CONTACTS)).map(row => row.id)).not.toContain(contact.id)
        }
    })

    test('a guest cannot be the new owner, and the book stays with the leaver', async () => {
        const { leaver, book, contact } = await leaverWithContact()
        const guest = await newUser('guest')
        const bookBefore = await server.records.get(BOOKS, String(book.id))
        const contactBefore = await server.records.get(CONTACTS, contact.id)

        const answer = await askToRemove(leaver, guest)
        expect(answer.status).toBe(409)
        expect(await answer.json()).toMatchObject({
            error: {
                code: 'offboard_refused',
                detail: { package: 'core', reason: 'offboard_guest_heir' },
            },
        })
        await settleJobs(server)

        expect(bookBefore).toMatchObject({
            owner: leaver.id,
            default_for: leaver.id,
            name: 'Contacts',
        })
        expect(await server.records.get(BOOKS, String(book.id))).toEqual(bookBefore)
        expect(contactBefore).toMatchObject({ book: book.id })
        expect(await server.records.get(CONTACTS, contact.id)).toEqual(contactBefore)
        // Not removed: a removed person has no session
        expect((await leaver.fetch('/api/auth/sessions')).status).toBe(200)
        expect(await booksOf(guest)).toEqual([])
        expect(await rows(guest, CONTACTS)).toEqual([])
    })
})
