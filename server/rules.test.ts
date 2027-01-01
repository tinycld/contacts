import {
    type AggregateGroup,
    type AggregateQuery,
    newId,
    type Row,
    type SubscriptionQuery,
} from '@ferrobase/client'
import {
    denied,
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
    untilPasses,
    update,
} from '@tinycld/core/server-test-helpers'
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from 'vitest'
import schema from '../schema'

const BOOKS = 'contacts/books'
const CONTACTS = 'contacts/contacts'
const CARD = 'BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Not Mine\r\nEND:VCARD\r\n'

const uidTaken = { code: 'rejected', reason: 'uid_taken' }
const readOnly = { code: 'rejected', reason: 'package_read_only' }
const noAccess = { code: 'rejected', reason: 'package_no_access' }

let server: TestServer
let clients: ReturnType<typeof testClients>
let owner: SignedInClient
let admin: SignedInClient

beforeAll(async () => {
    server = await startWithJobs(() => startCoreServer())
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

/**
 * The id of the default book of a user who is no guest. The hook of the new row makes it after the sign-in, so a test
 * that counts the books asks for it first.
 */
async function openedBook({ connection }: SignedInClient): Promise<string> {
    const { id } = (await connection.call('contacts.openBook', null)) as { id: string }
    return id
}

/** A new member with one book and one contact in it. */
async function memberWithContact() {
    const member = await clients.signIn('member')
    const book = await insert(member, BOOKS, bookOf(member))
    const contact = await insert(member, CONTACTS, contactIn(book))
    return { member, book, contact }
}

/** A second normal user, and the two roles that manage the organization. Each one has no rows at the start. */
const others = async () => [
    await clients.signIn('member'),
    await clients.signIn('owner'),
    await clients.signIn('admin'),
]

/** The first rows of a subscription of the contacts of this user. */
function subscribed({ connection }: SignedInClient, query: SubscriptionQuery): Promise<Row[]> {
    return new Promise((resolve, reject) => {
        const end = connection.subscribe(CONTACTS, query, {
            onSnapshot(rows) {
                resolve(rows)
                queueMicrotask(() => end())
            },
            onDelta() {},
            onInsert() {},
            onUpdate() {},
            onDelete() {},
            onError: reject,
        })
    })
}

/** The ids that an open subscription of `address` holds now. */
function live({ connection }: SignedInClient, address: string) {
    const ids = new Set<string>()
    const add = (rows: Row[]) => {
        for (const row of rows) ids.add(String(row.id))
    }
    const end = connection.subscribe(
        address,
        { where: null },
        {
            onSnapshot(rows) {
                ids.clear()
                add(rows)
            },
            onDelta(rows, deletes) {
                add(rows)
                for (const id of deletes) ids.delete(id)
            },
            onInsert: row => add([row]),
            onUpdate: row => add([row]),
            onDelete: id => {
                ids.delete(id)
            },
        }
    )
    return { ids, end }
}

/** The rows that a search of the contacts gives to this user. */
const found = (user: SignedInClient, text: string) =>
    subscribed(user, {
        where: null,
        search: { text },
        orderBy: [{ field: 'id', direction: 'asc', nulls: 'last' }],
        limit: 50,
    })

const COUNT = [{ fn: 'count' as const, as: 'count' }]

/** The groups that an aggregate of this user gives. */
function aggregated(
    { connection }: SignedInClient,
    address: string,
    query: Pick<AggregateQuery, 'groupBy' | 'measures'>
): Promise<AggregateGroup[]> {
    return new Promise((resolve, reject) => {
        const end = connection.aggregate(
            address,
            { where: null, ...query },
            {
                onSnapshot(groups) {
                    resolve(groups)
                    queueMicrotask(() => end())
                },
                onChange() {},
                onError: reject,
            }
        )
    })
}

/** How many rows of `address` an aggregate of this user counts. */
async function counted(user: SignedInClient, address: string): Promise<number> {
    const groups = await aggregated(user, address, { groupBy: [], measures: COUNT })
    return groups.reduce((sum, group) => sum + Number(group.values.count), 0)
}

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

    test('the search and a count give nothing to another user', async () => {
        const member = await clients.signIn('member')
        await openedBook(member)
        const book = await insert(member, BOOKS, bookOf(member))
        const contact = await insert(member, CONTACTS, {
            ...contactIn(book),
            first_name: 'Quillon',
        })
        expect((await found(member, 'Quillon')).map(row => row.id)).toEqual([contact.id])
        expect(await counted(member, CONTACTS)).toBe(1)
        expect(await counted(member, BOOKS)).toBe(2)
        for (const other of await others()) {
            await openedBook(other)
            expect(await found(other, 'Quillon')).toEqual([])
            expect(await counted(other, CONTACTS)).toBe(0)
            // Only the own default book
            expect(await counted(other, BOOKS)).toBe(1)
        }
    })

    test('no client gets the stored card or its mark, and can still change the contact', async () => {
        const { member, contact } = await memberWithContact()
        await server.records.update(CONTACTS, contact.id, {
            full_name: 'Vesper Carded',
            vcf: CARD,
            vcf_mark: 'mark',
        })
        const expectNoCard = (row: Row | undefined) => {
            expect(row).toMatchObject({ id: contact.id })
            expect(row).not.toHaveProperty('vcf')
            expect(row).not.toHaveProperty('vcf_mark')
        }
        expectNoCard(await storedIn(member, CONTACTS, contact.id))
        expectNoCard((await found(member, 'Vesper'))[0])
        const answer = await member.fetch(`/api/ferrobase/v1/records/${CONTACTS}/${contact.id}`)
        expect(await answer.text()).not.toContain('BEGIN:VCARD')

        const changed: Row[] = []
        const live = Promise.withResolvers<void>()
        const ready = Promise.withResolvers<void>()
        const end = member.connection.subscribe(
            CONTACTS,
            { where: null },
            {
                onSnapshot: () => ready.resolve(),
                onDelta() {},
                onInsert() {},
                onUpdate(row) {
                    changed.push(row)
                    live.resolve()
                },
                onDelete() {},
                onError: ready.reject,
            }
        )
        await ready.promise
        await update(member, CONTACTS, contact.id, { phone: '+1 555 0142' })
        await live.promise
        end()
        expectNoCard(changed[0])
        // The update of the client did not clear the stored card
        expect(await server.records.get(CONTACTS, contact.id)).toMatchObject({
            vcf: CARD,
            vcf_mark: 'mark',
            phone: '+1 555 0142',
        })
        await remove(member, CONTACTS, contact.id)
        expect(await server.records.get(CONTACTS, contact.id)).toBeNull()
    })

    test('no client writes the name of a contact on the DAV server', async () => {
        for (const user of [await clients.signIn('member'), owner, admin]) {
            const book = await insert(user, BOOKS, bookOf(user))
            const contact = await insert(user, CONTACTS, { ...contactIn(book), dav_name: null })
            for (const dav_name of ['a.vcf', '../../other/x.vcf']) {
                await expect(
                    insert(user, CONTACTS, { ...contactIn(book), dav_name })
                ).rejects.toMatchObject(denied)
                await expect(
                    update(user, CONTACTS, contact.id, { dav_name })
                ).rejects.toMatchObject(denied)
            }
            expect(await storedIn(user, CONTACTS, contact.id)).toMatchObject({ dav_name: null })
        }
    })

    test('no client clears a stored card or a DAV name', async () => {
        for (const user of [await clients.signIn('member'), owner, admin]) {
            const book = await insert(user, BOOKS, bookOf(user))
            const contact = await insert(user, CONTACTS, contactIn(book))
            const stored = { vcf: CARD, vcf_mark: 'mark', dav_name: 'ada.vcf' }
            await server.records.update(CONTACTS, contact.id, stored)
            for (const name of Object.keys(stored)) {
                for (const value of [null, '']) {
                    await expect(
                        update(user, CONTACTS, contact.id, { [name]: value })
                    ).rejects.toMatchObject(denied)
                }
            }
            expect(await server.records.get(CONTACTS, contact.id)).toMatchObject(stored)
        }
    })

    test('no client filters, orders or counts by the stored card', async () => {
        const { member, contact } = await memberWithContact()
        await server.records.update(CONTACTS, contact.id, { vcf: CARD, vcf_mark: 'mark' })
        for (const field of ['vcf', 'vcf_mark']) {
            await expect(
                subscribed(member, { where: { eq: [{ field }, { value: 'mark' }] } })
            ).rejects.toMatchObject({ code: 'invalid_expression' })
            await expect(
                subscribed(member, {
                    where: null,
                    orderBy: [{ field, direction: 'asc', nulls: 'last' }],
                    limit: 1,
                })
            ).rejects.toMatchObject({ code: 'invalid_order' })
            await expect(
                aggregated(member, CONTACTS, { groupBy: [field], measures: COUNT })
            ).rejects.toMatchObject({ code: 'invalid_aggregate' })
            await expect(
                aggregated(member, CONTACTS, {
                    groupBy: [],
                    measures: [{ fn: 'max', field, as: 'last' }],
                })
            ).rejects.toMatchObject({ code: 'invalid_aggregate' })
        }
    })

    test('one DAV name is there one time in a book, and can be in two books', async () => {
        const { member, book } = await memberWithContact()
        const second = await insert(member, BOOKS, bookOf(member))
        const named = (in_: { id: string }) => ({ ...contactIn(in_), dav_name: 'ada.vcf' })
        await server.records.create(CONTACTS, named(book))
        // `records` gives the code of the server only in the message
        await expect(server.records.create(CONTACTS, named(book))).rejects.toThrow('"conflict"')
        await server.records.create(CONTACTS, named(second))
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
        await expect(insert(member, CONTACTS, copy)).rejects.toMatchObject(uidTaken)
        // Two contacts of one book with no DAV name: the unique index on it permits this
        await insert(member, CONTACTS, contactIn(book))
        const second = await insert(member, BOOKS, bookOf(member))
        await insert(member, CONTACTS, { ...copy, book: second.id })
        expect(await storedIn(member, CONTACTS, copy.id)).toMatchObject({ uid: contact.uid })
        // Also not by a move into the first book
        await expect(update(member, CONTACTS, copy.id, { book: book.id })).rejects.toMatchObject(
            uidTaken
        )
    })

    test('no client changes the UID of a contact', async () => {
        const { member, contact } = await memberWithContact()
        await expect(
            update(member, CONTACTS, contact.id, { uid: 'changed-by-web' })
        ).rejects.toMatchObject({ code: 'rejected', reason: 'uid_fixed' })
        expect(await storedIn(member, CONTACTS, contact.id)).toMatchObject({ uid: contact.uid })
    })
})

describe('the labels of a contact', () => {
    /** A new member with two contacts of one book, and one label on both. */
    async function labelledContacts() {
        const { member, book, contact } = await memberWithContact()
        const other = await insert(member, CONTACTS, contactIn(book))
        const label = await insert(member, 'core/labels', {
            id: newId(),
            name: 'Work',
            color: '#336699',
            scope: 'personal',
            user: member.id,
        })
        for (const { id } of [contact, other]) {
            await insert(member, 'core/label_assignments', {
                id: newId(),
                label: label.id,
                user: member.id,
                collection: CONTACTS,
                record_id: id,
            })
        }
        return { member, book, contact, other }
    }

    /** The ids of the records with a label, after the work of the server. */
    async function labelled(member: SignedInClient) {
        await settleJobs(server)
        const assigned = await rows(member, 'core/label_assignments')
        return assigned.map(row => row.record_id).sort()
    }

    test('the label count of a contact that is deleted permanently', async () => {
        const { member, contact, other } = await labelledContacts()
        await remove(member, CONTACTS, contact.id)
        expect(await server.records.get(CONTACTS, contact.id)).toBeNull()
        expect(await labelled(member)).toEqual([other.id])
    })

    test('a contact in Deleted keeps its labels, and a restore has them', async () => {
        const { member, contact, other } = await labelledContacts()
        const both = [contact.id, other.id].sort()
        await update(member, CONTACTS, contact.id, { deleted_at: Date.now() })
        expect(await labelled(member)).toEqual(both)
        await update(member, CONTACTS, contact.id, { deleted_at: null })
        expect(await labelled(member)).toEqual(both)
    })

    test('the contacts that go with their book lose their labels', async () => {
        const { member, book, contact, other } = await labelledContacts()
        await remove(member, BOOKS, book.id)
        expect(await server.records.get(CONTACTS, contact.id)).toBeNull()
        expect(await server.records.get(CONTACTS, other.id)).toBeNull()
        expect(await labelled(member)).toEqual([])
    })
})

describe('books', () => {
    test('a book needs a name that is not blank', async () => {
        const member = await clients.signIn('member')
        const book = await insert(member, BOOKS, bookOf(member))
        const blank = { code: 'rejected', reason: 'name_required' }
        await expect(
            insert(member, BOOKS, { ...bookOf(member), name: '   ' })
        ).rejects.toMatchObject(blank)
        await expect(update(member, BOOKS, book.id, { name: ' \t' })).rejects.toMatchObject(blank)
        expect(await storedIn(member, BOOKS, book.id)).toMatchObject({ name: book.name })
    })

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

    test('no client clears or changes the user of a default book', async () => {
        const member = await clients.signIn('member')
        const id = await openedBook(member)
        for (const default_for of [null, owner.id]) {
            await expect(update(member, BOOKS, id, { default_for })).rejects.toMatchObject(denied)
        }
        await update(member, BOOKS, id, { name: 'Renamed' })
        expect(await storedIn(member, BOOKS, id)).toMatchObject({
            name: 'Renamed',
            default_for: member.id,
        })
    })

    test('no client sets the user of a default book', async () => {
        const member = await clients.signIn('member')
        const main = await openedBook(member)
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
        const books = await rows(member, BOOKS)
        expect(books).toHaveLength(4)
        expect(books.filter(row => row.default_for !== null)).toEqual([
            expect.objectContaining({ id: main, default_for: member.id }),
        ])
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

    const recordStatus = async (user: SignedInClient, address: string, id: string) =>
        (await user.fetch(`/api/ferrobase/v1/records/${address}/${id}`)).status

    /** A row of the level `none`, which also an owner or an admin can have: the term lets them pass. */
    const refuse = (user: { id: string }) =>
        server.records.create('core/org_pkg_access', {
            id: newId(),
            user: user.id,
            pkg: 'contacts',
            access: 'none',
        })

    /** The reads of each kind of a user who reads the book and the contact. */
    async function expectReads(
        user: SignedInClient,
        book: { id: string },
        contact: { id: string }
    ) {
        expect(await storedIn(user, BOOKS, book.id)).toBeDefined()
        expect(await storedIn(user, CONTACTS, contact.id)).toBeDefined()
        expect(await recordStatus(user, BOOKS, book.id)).toBe(200)
        expect(await recordStatus(user, CONTACTS, contact.id)).toBe(200)
        expect((await found(user, 'Ada')).map(row => row.id)).toContain(contact.id)
        expect(await counted(user, BOOKS)).toBeGreaterThan(0)
        expect(await counted(user, CONTACTS)).toBeGreaterThan(0)
    }

    async function expectReadsNothing(
        user: SignedInClient,
        book: { id: string },
        contact: { id: string }
    ) {
        expect(await rows(user, BOOKS)).toEqual([])
        expect(await rows(user, CONTACTS)).toEqual([])
        expect(await recordStatus(user, BOOKS, book.id)).toBe(404)
        expect(await recordStatus(user, CONTACTS, contact.id)).toBe(404)
        expect(await found(user, 'Ada')).toEqual([])
        expect(await counted(user, BOOKS)).toBe(0)
        expect(await counted(user, CONTACTS)).toBe(0)
    }

    test('a member with the level none reads nothing and writes nothing', async () => {
        const own = await memberWithContact()
        await expectReads(own.member, own.book, own.contact)
        await setAccess(own.member, 'none')
        await expectNoWrite(own, noAccess)
        await expectReadsNothing(own.member, own.book, own.contact)
    })

    test('a member with no row and with read-only access reads the own rows', async () => {
        const own = await memberWithContact()
        await expectReads(own.member, own.book, own.contact)
        await setAccess(own.member, 'readonly')
        await expectReads(own.member, own.book, own.contact)
    })

    test('a member and a guest with a row of the level full read the own rows', async () => {
        const own = await memberWithContact()
        await setAccess(own.member, 'full')
        await expectReads(own.member, own.book, own.contact)

        const guest = await clients.signIn('guest')
        const book = bookOf(guest)
        const contact = contactIn(book)
        await server.records.create(BOOKS, book)
        await server.records.create(CONTACTS, contact)
        await setAccess(guest, 'full')
        await expectReads(guest, book, contact)
    })

    test('an owner and an admin read the own rows, also with a row of the level none', async () => {
        for (const role of ['owner', 'admin'] as const) {
            const user = await clients.signIn(role)
            const book = await insert(user, BOOKS, bookOf(user))
            const contact = await insert(user, CONTACTS, contactIn(book))
            await refuse(user)
            await expectReads(user, book, contact)
        }
    })

    // A guest can have a book: a person keeps their books when their role becomes guest
    test('a guest reads the own book with no row, and nothing with the level none', async () => {
        const guest = await clients.signIn('guest')
        const book = bookOf(guest)
        const contact = contactIn(book)
        await server.records.create(BOOKS, book)
        await server.records.create(CONTACTS, contact)
        await expectReads(guest, book, contact)
        await refuse(guest)
        await expectReadsNothing(guest, book, contact)
    })

    test('a change of the level reaches an open subscription', async () => {
        const own = await memberWithContact()
        const books = live(own.member, BOOKS)
        const contacts = live(own.member, CONTACTS)
        onTestFinished(() => {
            books.end()
            contacts.end()
        })
        const expectHeld = async (isHeld: boolean) =>
            untilPasses(() => {
                expect(books.ids.has(own.book.id)).toBe(isHeld)
                expect(contacts.ids.has(own.contact.id)).toBe(isHeld)
            })
        await expectHeld(true)
        const row = await refuse(own.member)
        await expectHeld(false)
        await server.records.delete('core/org_pkg_access', String(row.id))
        await expectHeld(true)
    })

    test('the guard refuses each write of a guest, and the guest reads no row of others', async () => {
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
    // A value that no other part of an entry can have
    const textsOf = (mark: string, names: readonly string[]) =>
        Object.fromEntries(names.map(name => [name, `${name}-${mark}`]))

    // Each text of the schema is content. So a new text field that `redact` does not name fails this test
    const textFields = ({ compiled }: { compiled: (typeof schema.contacts)['compiled'] }) =>
        Object.entries(compiled.fields).filter(([, field]) => field.type === 'text')
    // A field with a write rule is one that no client writes
    const CONTACT_TEXTS = textFields(schema.contacts)
    const CLIENT_TEXTS = CONTACT_TEXTS.filter(([, field]) => !('write' in field)).map(([n]) => n)
    const SERVER_TEXTS = CONTACT_TEXTS.filter(([, field]) => 'write' in field).map(([n]) => n)
    const BOOK_TEXTS = textFields(schema.books).map(([name]) => name)

    const entriesOf = async (...ids: string[]) =>
        (await rows(owner, 'core/audit_logs')).filter(entry =>
            ids.includes(String(entry.resource_id))
        )

    const expectNone = (entries: Row[], texts: Record<string, string>[]) => {
        const all = JSON.stringify(entries)
        for (const value of texts.flatMap(Object.values)) expect(all).not.toContain(value)
    }

    test('the audit log has who changed what and when, and no text of a book or a contact', async () => {
        const member = await clients.signIn('member')
        const bookTexts = textsOf('book-made', BOOK_TEXTS)
        const newBookTexts = textsOf('book-changed', BOOK_TEXTS)
        const texts = textsOf('made', CLIENT_TEXTS)
        // A client cannot change the UID
        const changeable = CLIENT_TEXTS.filter(name => name !== 'uid')
        const newTexts = textsOf('changed', changeable)
        const serverTexts = textsOf('server', SERVER_TEXTS)
        const all = [bookTexts, newBookTexts, texts, newTexts, serverTexts]

        const book = await insert(member, BOOKS, { ...bookOf(member), ...bookTexts })
        const contact = await insert(member, CONTACTS, { ...contactIn(book), ...texts })
        const created = await entriesOf(book.id, contact.id)
        expect(created.map(entry => entry.verb)).toEqual(['created', 'created'])
        expectNone(created, all)

        // A write of server code has no user, so it makes no entry
        await server.records.update(CONTACTS, contact.id, serverTexts)
        await update(member, BOOKS, book.id, newBookTexts)
        await update(member, CONTACTS, contact.id, { ...newTexts, favorite: true })
        // The contact goes with its book
        await remove(member, BOOKS, book.id)

        const entries = await entriesOf(book.id, contact.id)
        expectNone(entries, all)
        for (const id of [book.id, contact.id]) {
            const verbs = entries.filter(entry => entry.resource_id === id).map(entry => entry.verb)
            expect(verbs.sort()).toEqual(['created', 'deleted', 'updated'])
        }
        for (const entry of entries) {
            expect(entry).toMatchObject({ actor: member.id, resource_label: null })
            expect(entry.created).toEqual(expect.any(Number))
        }
        const updated = entries.find(
            entry => entry.resource_id === contact.id && entry.verb === 'updated'
        )
        const redacted = { before: '[redacted]', after: '[redacted]', redacted: true }
        expect(updated?.changes).toMatchObject({
            ...Object.fromEntries(changeable.map(name => [name, redacted])),
            favorite: { before: false, after: true },
        })
    })
})
