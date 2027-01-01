import { newId, type Row } from '@ferrobase/client'
import {
    denied,
    insert,
    remove,
    rows,
    type SignedInClient,
    startCoreServer,
    type TestServer,
    taken,
    testClients,
    unseen,
    untilPasses,
    update,
} from '@tinycld/core/server-test-helpers'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const BOOKS = 'contacts/books'
const CONTACTS = 'contacts/contacts'
const CARD = 'BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Not Mine\r\nEND:VCARD\r\n'

const readOnly = { code: 'rejected', reason: 'package_read_only' }
const noAccess = { code: 'rejected', reason: 'package_no_access' }

let server: TestServer
let clients: ReturnType<typeof testClients>
let owner: SignedInClient
let admin: SignedInClient

beforeAll(async () => {
    server = await startCoreServer()
    clients = testClients(server)
    owner = await clients.signIn('owner')
    admin = await clients.signIn('admin')
})

afterAll(async () => {
    clients?.close()
    await server?.stop()
})

const bookOf = (user: { id: string }) => ({ id: newId(), owner: user.id, name: 'Contacts' })

const contactIn = (book: { id: string }) => ({
    id: newId(),
    book: book.id,
    first_name: 'Ada',
    last_name: 'Lovelace',
    uid: newId(),
})

/** A new member with one book and one contact in it. */
async function memberWithContact() {
    const member = await clients.signIn('member')
    const book = await insert(member, BOOKS, bookOf(member))
    const contact = await insert(member, CONTACTS, contactIn(book))
    return { member, book, contact }
}

/** A second normal user, and the two roles that manage the organization. */
const others = async () => [await clients.signIn('member'), owner, admin]

const storedIn = async (user: SignedInClient, address: string, id: string) =>
    (await rows(user, address)).find(row => row.id === id)

describe('contacts', () => {
    test('a user makes, reads, changes and deletes a contact in the own book', async () => {
        const { member, contact } = await memberWithContact()
        // The server gives the values that the client left out
        expect(await storedIn(member, CONTACTS, contact.id)).toMatchObject({
            ...contact,
            kind: 'individual',
            favorite: false,
        })
        await update(member, CONTACTS, contact.id, { phone: '+1 555 0100', favorite: true })
        expect(await storedIn(member, CONTACTS, contact.id)).toMatchObject({
            phone: '+1 555 0100',
            favorite: true,
        })
        await remove(member, CONTACTS, contact.id)
        expect(await storedIn(member, CONTACTS, contact.id)).toBeUndefined()
    })

    test('no other user reads, changes or deletes a contact, also not an owner', async () => {
        const { member, contact } = await memberWithContact()
        for (const other of await others()) {
            expect(await rows(other, CONTACTS)).toEqual([])
            await expect(
                update(other, CONTACTS, contact.id, { first_name: 'Eve' })
            ).rejects.toMatchObject(unseen)
            await expect(remove(other, CONTACTS, contact.id)).rejects.toMatchObject(unseen)
        }
        expect(await storedIn(member, CONTACTS, contact.id)).toMatchObject(contact)
    })

    test('a contact cannot be made in a book of another user', async () => {
        const { member, book, contact } = await memberWithContact()
        for (const other of await others()) {
            await expect(insert(other, CONTACTS, contactIn(book))).rejects.toMatchObject(denied)
        }
        expect((await rows(member, CONTACTS)).map(row => row.id)).toEqual([contact.id])
    })

    test('a contact cannot move into a book of another user', async () => {
        const { book } = await memberWithContact()
        for (const other of await others()) {
            const own = await insert(other, BOOKS, bookOf(other))
            const contact = await insert(other, CONTACTS, contactIn(own))
            await expect(
                update(other, CONTACTS, contact.id, { book: book.id })
            ).rejects.toMatchObject(denied)
            expect(await storedIn(other, CONTACTS, contact.id)).toMatchObject({ book: own.id })
        }
    })

    test('no client writes the stored card or its mark', async () => {
        for (const user of [await clients.signIn('member'), owner, admin]) {
            const book = await insert(user, BOOKS, bookOf(user))
            const contact = await insert(user, CONTACTS, contactIn(book))
            const stored: Row[] = [{ vcf: CARD }, { vcf_mark: 'x' }]
            for (const values of stored) {
                await expect(
                    insert(user, CONTACTS, { ...contactIn(book), ...values })
                ).rejects.toMatchObject(denied)
                await expect(update(user, CONTACTS, contact.id, values)).rejects.toMatchObject(
                    denied
                )
            }
        }
    })

    test('one UID is there one time in a book, and can be in two books', async () => {
        const { member, book, contact } = await memberWithContact()
        const copy = { ...contactIn(book), uid: contact.uid }
        await expect(insert(member, CONTACTS, copy)).rejects.toMatchObject(taken)
        // Two contacts of one book with no DAV name: the unique index on it permits this
        await insert(member, CONTACTS, contactIn(book))
        const second = await insert(member, BOOKS, bookOf(member))
        await insert(member, CONTACTS, { ...copy, book: second.id })
        expect(await storedIn(member, CONTACTS, copy.id)).toMatchObject({ uid: contact.uid })
    })
})

describe('books', () => {
    test('no other user reads, changes, deletes or takes a book', async () => {
        const { member, book } = await memberWithContact()
        for (const other of await others()) {
            expect((await rows(other, BOOKS)).map(row => row.id)).not.toContain(book.id)
            await expect(update(other, BOOKS, book.id, { owner: other.id })).rejects.toMatchObject(
                unseen
            )
            await expect(remove(other, BOOKS, book.id)).rejects.toMatchObject(unseen)
            await expect(insert(other, BOOKS, bookOf(member))).rejects.toMatchObject(denied)
            await expect(update(member, BOOKS, book.id, { owner: other.id })).rejects.toMatchObject(
                denied
            )
        }
        expect(await storedIn(member, BOOKS, book.id)).toMatchObject(book)
    })

    test('no client sets the user of a default book', async () => {
        const member = await clients.signIn('member')
        for (const user of [member, owner, admin]) {
            for (const target of [user, member]) {
                await expect(
                    insert(user, BOOKS, { ...bookOf(user), default_for: target.id })
                ).rejects.toMatchObject(denied)
            }
            const book = await insert(user, BOOKS, bookOf(user))
            await expect(
                update(user, BOOKS, book.id, { default_for: user.id })
            ).rejects.toMatchObject(denied)
        }
        // Many books have no default user, and the unique index permits this
        await insert(member, BOOKS, bookOf(member))
        await insert(member, BOOKS, bookOf(member))
        expect((await rows(member, BOOKS)).map(row => row.default_for)).toEqual([null, null, null])
    })
})

describe('package access', () => {
    const setAccess = (user: { id: string }, access: string) =>
        insert(owner, 'core/org_pkg_access', {
            id: newId(),
            user: user.id,
            pkg: 'contacts',
            access,
        })

    async function expectNoWrite(
        { member, book, contact }: Awaited<ReturnType<typeof memberWithContact>>,
        refusal: Row
    ) {
        const writes = [
            () => insert(member, BOOKS, bookOf(member)),
            () => update(member, BOOKS, book.id, { name: 'Other' }),
            () => remove(member, BOOKS, book.id),
            () => insert(member, CONTACTS, contactIn(book)),
            () => update(member, CONTACTS, contact.id, { first_name: 'Other' }),
            () => remove(member, CONTACTS, contact.id),
        ]
        for (const write of writes) await expect(write()).rejects.toMatchObject(refusal)
    }

    test('read-only access refuses each write', async () => {
        const own = await memberWithContact()
        await setAccess(own.member, 'readonly')
        await expectNoWrite(own, readOnly)
        expect(await storedIn(own.member, CONTACTS, own.contact.id)).toMatchObject(own.contact)
        expect(await storedIn(own.member, BOOKS, own.book.id)).toMatchObject(own.book)
    })

    test('a guest with no package access reads nothing of others and writes nothing', async () => {
        const { book, contact } = await memberWithContact()
        const guest = await clients.signIn('guest')
        expect(await rows(guest, BOOKS)).toEqual([])
        expect(await rows(guest, CONTACTS)).toEqual([])
        await expect(insert(guest, BOOKS, bookOf(guest))).rejects.toMatchObject(noAccess)
        await expect(insert(guest, CONTACTS, contactIn(book))).rejects.toMatchObject(noAccess)
        await expect(
            update(guest, CONTACTS, contact.id, { first_name: 'Eve' })
        ).rejects.toMatchObject(noAccess)
        await expect(remove(guest, CONTACTS, contact.id)).rejects.toMatchObject(noAccess)
    })
})

describe('a disabled user', () => {
    test('a disabled user loses the connection and reads nothing', async () => {
        const { member, contact } = await memberWithContact()
        const read = () => member.fetch(`/api/ferrobase/v1/records/${CONTACTS}/${contact.id}`)
        expect((await read()).status).toBe(200)

        const answer = await owner.fetch(`/api/auth/admin/users/${member.id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ disabled: true }),
        })
        expect(answer.status).toBe(200)

        await untilPasses(() => expect(member.connection.status()).not.toBe('open'))
        expect((await read()).status).toBe(401)
    })
})

describe('the audit log', () => {
    test('the audit log has the change and not the email, the phone, the notes or the card', async () => {
        const member = await clients.signIn('member')
        const book = await insert(member, BOOKS, bookOf(member))
        const secrets = ['ada@secret.test', '+1 555 0199', 'a private note', 'other@secret.test']
        const [email, phone, notes, newEmail] = secrets
        const contact = await insert(member, CONTACTS, {
            ...contactIn(book),
            full_name: 'Ada Lovelace',
            email,
            phone,
            notes,
        })
        await update(member, CONTACTS, contact.id, {
            email: newEmail,
            phone: '+1 555 0111',
            notes: 'more private',
            company: 'Engines',
        })
        await remove(member, CONTACTS, contact.id)

        const entries = (await rows(owner, 'core/audit_logs')).filter(
            entry => entry.resource_id === contact.id
        )
        const redacted = { before: '[redacted]', after: '[redacted]', redacted: true }
        expect(entries.map(entry => entry.verb).sort()).toEqual(['created', 'deleted', 'updated'])
        for (const entry of entries) expect(entry.resource_label).toBe('Ada Lovelace')
        expect(entries.find(entry => entry.verb === 'updated')?.changes).toMatchObject({
            email: redacted,
            phone: redacted,
            notes: redacted,
            company: { after: 'Engines' },
        })
        const text = JSON.stringify(entries)
        for (const secret of [...secrets, '+1 555 0111', 'more private']) {
            expect(text).not.toContain(secret)
        }
        // A book is in the log too
        expect((await rows(owner, 'core/audit_logs')).map(entry => entry.resource_id)).toContain(
            book.id
        )
    })
})
