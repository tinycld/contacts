import { newId, type Row } from '@ferrobase/client'
import {
    insert,
    rows,
    type SignedInClient,
    startCoreServer,
    type TestServer,
    testClients,
    update,
} from '@tinycld/core/server-test-helpers'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const BOOKS = 'contacts/books'
const CONTACTS = 'contacts/contacts'
const CARD = 'BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Countess of Lovelace\r\nEND:VCARD\r\n'

const noUid = { code: 'rejected', reason: 'uid_required', field: 'uid' }

let server: TestServer
let clients: ReturnType<typeof testClients>
let member: SignedInClient
let book: Row

beforeAll(async () => {
    server = await startCoreServer()
    clients = testClients(server)
    member = await clients.signIn('member')
    book = await insert(member, BOOKS, { id: newId(), owner: member.id, name: 'Work' })
})

afterAll(async () => {
    clients?.close()
    await server?.stop()
})

const contact = (values: Row = {}) => ({ id: newId(), book: book.id, uid: newId(), ...values })

const stored = async (id: string) => (await rows(member, CONTACTS)).find(row => row.id === id)

describe('the full name', () => {
    test('a changed last name changes the full name', async () => {
        const { id } = await insert(
            member,
            CONTACTS,
            contact({ first_name: 'Ada', last_name: 'Byron', full_name: 'Sent By A Client' })
        )
        expect(await stored(id)).toMatchObject({ full_name: 'Ada Byron' })
        await update(member, CONTACTS, id, { last_name: 'Lovelace' })
        expect(await stored(id)).toMatchObject({ full_name: 'Ada Lovelace' })
        await update(member, CONTACTS, id, { first_name: '', last_name: '' })
        expect(await stored(id)).toMatchObject({ full_name: null })
    })

    test('a company alone gives the full name', async () => {
        const { id } = await insert(member, CONTACTS, contact({ company: 'Analytical Engines' }))
        expect(await stored(id)).toMatchObject({ full_name: 'Analytical Engines' })
        await update(member, CONTACTS, id, { company: 'Difference Engines' })
        expect(await stored(id)).toMatchObject({ full_name: 'Difference Engines' })
    })

    test('the full name of a card stays', async () => {
        const values = { first_name: 'Ada', full_name: 'Countess of Lovelace', vcf: CARD }
        const made = contact(values)
        await server.records.create(CONTACTS, made)
        expect(await stored(made.id)).toMatchObject({ full_name: 'Countess of Lovelace' })
        // A write that changes no name keeps it
        await update(member, CONTACTS, made.id, { phone: '+1 555 0100' })
        expect(await stored(made.id)).toMatchObject({ full_name: 'Countess of Lovelace' })
        // A new card gives its own full name
        await server.records.update(CONTACTS, made.id, {
            last_name: 'King',
            full_name: 'Lady King',
            vcf: CARD.replace('Countess of Lovelace', 'Lady King'),
        })
        expect(await stored(made.id)).toMatchObject({ full_name: 'Lady King' })
        // A web edit of a name does not keep the name of the card
        await update(member, CONTACTS, made.id, { last_name: 'Byron' })
        expect(await stored(made.id)).toMatchObject({ full_name: 'Ada Byron' })
    })
})

describe('each write of a contact', () => {
    test('the server gives the time of the write', async () => {
        const start = Date.now()
        const { id } = await insert(member, CONTACTS, contact({ updated: 1 }))
        const made = Number((await stored(id))?.updated)
        expect(made).toBeGreaterThanOrEqual(start)
        await update(member, CONTACTS, id, { favorite: true, updated: 1 })
        expect(Number((await stored(id))?.updated)).toBeGreaterThanOrEqual(made)
    })

    test('a contact has a UID', async () => {
        const { id, uid } = await insert(member, CONTACTS, contact())
        for (const empty of ['', '  ']) {
            await expect(insert(member, CONTACTS, contact({ uid: empty }))).rejects.toMatchObject(
                noUid
            )
            await expect(update(member, CONTACTS, id, { uid: empty })).rejects.toMatchObject(noUid)
        }
        expect(await stored(id)).toMatchObject({ uid })
    })
})

describe('a full name that a client sends', () => {
    test('a client cannot set the full name alone', async () => {
        const { id } = await insert(member, CONTACTS, contact({ first_name: 'Ada' }))
        await update(member, CONTACTS, id, { full_name: 'Mallory' })
        expect(await stored(id)).toMatchObject({ full_name: 'Ada' })
    })

    test('a create with no name part gets no full name', async () => {
        const { id } = await insert(member, CONTACTS, contact({ full_name: 'Mallory' }))
        expect(await stored(id)).toMatchObject({ full_name: null })
    })

    test('the full name of a phone card stays after a web edit of another field', async () => {
        const values = {
            first_name: 'Ada',
            last_name: 'Lovelace',
            full_name: 'Dr. Ada Lovelace',
            vcf: CARD,
        }
        const made = contact(values)
        await server.records.create(CONTACTS, made)
        await update(member, CONTACTS, made.id, { phone: '+1 555 0100' })
        await update(member, CONTACTS, made.id, { favorite: true })
        expect(await stored(made.id)).toMatchObject({ full_name: 'Dr. Ada Lovelace' })
    })

    test('a company that the web adds to a person keeps the full name of the card', async () => {
        const values = {
            first_name: 'Ada',
            last_name: 'Byron',
            full_name: 'Ada Augusta Byron',
            vcf: CARD,
        }
        const made = contact(values)
        await server.records.create(CONTACTS, made)
        await update(member, CONTACTS, made.id, { company: 'Acme' })
        expect(await stored(made.id)).toMatchObject({
            company: 'Acme',
            full_name: 'Ada Augusta Byron',
        })
    })
})
