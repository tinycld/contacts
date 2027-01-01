import { newId, type Row } from '@ferrobase/client'
import {
    insert,
    rows,
    type SignedInClient,
    settleJobs,
    startCoreServer,
    startWithJobs,
    type TestServer,
    testClients,
    update,
} from '@tinycld/core/server-test-helpers'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const CONTACTS = 'contacts/contacts'
/** The fields that a rule sees. */
const SEEN = ['company', 'email', 'favorite', 'first_name', 'job_title', 'last_name', 'phone']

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

interface Person extends SignedInClient {
    book: string
}

async function newUser(role: 'owner' | 'member'): Promise<Person> {
    const user = await clients.signIn(role)
    await settleJobs(server)
    const book = (await rows(user, 'contacts/books')).find(row => row.default_for === user.id)
    if (book === undefined) throw new Error(`${user.id} has no default book`)
    return { ...user, book: String(book.id) }
}

const action = (ref: string, params: Record<string, string> = {}) => ({ uid: 'a', ref, params })
const notify = action('core:notify', { title: 'About {{first_name}}' })
const addContact = (params: Record<string, string>) => action('contacts:add-contact', params)

const NO_CONDITIONS = { match: 'all', groups: [] }

async function makeRule(client: SignedInClient, trigger: string, then = notify) {
    const id = newId()
    await insert(client, 'core/rules', {
        id,
        name: 'rule',
        scope: 'personal',
        owner: client.id,
        trigger_ref: `contacts:${trigger}`,
        conditions: NO_CONDITIONS,
        actions: [then],
    })
    return id
}

const addOf = (person: Person, values: Row = {}) =>
    insert(person, CONTACTS, {
        id: newId(),
        book: person.book,
        first_name: 'Ada',
        uid: newId(),
        ...values,
    })

async function runsOf(client: SignedInClient, rule: string) {
    await settleJobs(server)
    return (await rows(client, 'core/rule_runs')).filter(run => run.rule === rule)
}

const contactsOf = (person: Person) => rows(person, CONTACTS)

describe('the triggers', () => {
    test('a rule of a person starts for the own new contact, and not for one of another person', async () => {
        const member = await newUser('member')
        const other = await newUser('member')
        const rule = await makeRule(member, 'contact-added')
        await addOf(other)
        expect(await runsOf(member, rule)).toEqual([])
        const { id } = await addOf(member, { last_name: 'Byron', notes: 'private' })
        const runs = await runsOf(member, rule)
        expect(runs).toMatchObject([
            { record_id: id, matched: true, results: [{ ref: 'core:notify', status: 'ok' }] },
        ])
        // No note, and nothing of the card
        expect(Object.keys(runs[0]?.trigger_summary ?? {}).sort()).toEqual(SEEN)
    })

    test('a group and a deleted contact start no rule', async () => {
        const member = await newUser('member')
        const rule = await makeRule(member, 'contact-added')
        await addOf(member, { kind: 'group' })
        await addOf(member, { deleted_at: Date.now() })
        expect(await runsOf(member, rule)).toEqual([])
    })

    test('a star starts the rule on a change, and a soft delete does not', async () => {
        const member = await newUser('member')
        const { id } = await addOf(member)
        const rule = await makeRule(member, 'contact-updated')
        await update(member, CONTACTS, id, { favorite: true })
        expect(await runsOf(member, rule)).toHaveLength(1)
        await update(member, CONTACTS, id, { deleted_at: Date.now() })
        expect(await runsOf(member, rule)).toHaveLength(1)
    })

    test('a test of the conditions finds only the own contacts', async () => {
        const member = await newUser('member')
        const { id } = await addOf(member, { email: 'ada@example.test' })
        await addOf(await newUser('member'))
        const answer = await member.connection.call(
            'contacts.automationDryRun' as never,
            {
                trigger: 'contacts:contact-added',
                triggerConfig: {},
                conditions: NO_CONDITIONS,
                scope: 'personal',
            } as never
        )
        expect(answer).toMatchObject({ total: 1, matches: [{ id }] })
    })

    // The card stays with the server: no trigger gives it
    test('a sync of a card from a phone starts the rule on a new contact one time', async () => {
        const member = await newUser('member')
        const rule = await makeRule(member, 'contact-added')
        const send = await phoneOf(member)
        const path = `/dav/card/${member.id}/contacts/${member.book}/${newId()}.vcf`
        const card = [
            'BEGIN:VCARD',
            'VERSION:4.0',
            `UID:urn:uuid:${crypto.randomUUID()}`,
            'FN:Grace Hopper',
            'N:Hopper;Grace;;;',
            'END:VCARD',
            '',
        ].join('\r\n')
        expect(await send(path, card)).toBe(201)
        expect(await runsOf(member, rule)).toHaveLength(1)
        expect(await send(path, card)).toBeLessThan(300)
        const runs = await runsOf(member, rule)
        expect(runs).toHaveLength(1)
        expect(runs[0]?.trigger_summary).toMatchObject({ first_name: 'Grace', last_name: 'Hopper' })
        expect(Object.keys(runs[0]?.trigger_summary ?? {}).sort()).toEqual(SEEN)
    })
})

/** A PUT of a card with an app password of `user`, as a phone sends it. It gives the status. */
async function phoneOf(user: SignedInClient) {
    const made = await user.fetch('/api/auth/app-passwords', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Phone', scopes: ['dav'] }),
    })
    const { password } = (await made.json()) as { password: string }
    const email = String((await server.records.get('users', user.id))?.email)
    const basic = `Basic ${Buffer.from(`${email}:${password}`).toString('base64')}`
    return async (path: string, card: string) => {
        const answer = await server.fetch(path, {
            method: 'PUT',
            headers: { authorization: basic, 'content-type': 'text/vcard' },
            body: card,
        })
        return answer.status
    }
}

describe('the action that adds a contact', () => {
    test('the action adds a contact to the default book of the owner of the rule', async () => {
        const member = await newUser('member')
        const rule = await makeRule(
            member,
            'contact-added',
            addContact({
                first_name: 'Copy of {{first_name}}',
                email: 'Copy@Example.test',
                company: 'Engines',
            })
        )
        const { id } = await addOf(member)
        expect(await runsOf(member, rule)).toMatchObject([{ results: [{ status: 'ok' }] }])
        const added = (await contactsOf(member)).filter(row => row.id !== id)
        expect(added).toEqual([
            expect.objectContaining({
                book: member.book,
                first_name: 'Copy of Ada',
                full_name: 'Copy of Ada',
                email: 'copy@example.test',
                company: 'Engines',
                kind: 'individual',
                uid: expect.stringMatching(/^urn:uuid:/),
            }),
        ])
    })

    test('the action with no name is skipped', async () => {
        const member = await newUser('member')
        const then = addContact({ first_name: ' ', email: 'nobody@example.test' })
        const rule = await makeRule(member, 'contact-added', then)
        await addOf(member)
        expect(await runsOf(member, rule)).toMatchObject([
            { results: [{ status: 'skipped', message: 'The contact has no name.' }] },
        ])
        expect(await contactsOf(member)).toHaveLength(1)
    })

    test('a person with read-only access gets no contact and no book', async () => {
        const member = await newUser('member')
        const rule = await makeRule(member, 'contact-added', addContact({ company: 'Engines' }))
        const work = { id: newId(), owner: member.id, name: 'Work' }
        await insert(member, 'contacts/books', work)
        await server.records.delete('contacts/books', member.book)
        await insert(owner, 'core/org_pkg_access', {
            id: newId(),
            user: member.id,
            pkg: 'contacts',
            access: 'readonly',
        })
        // Only the server can add the contact of the event now
        const values = { book: work.id, first_name: 'Ada', uid: newId() }
        await server.records.create(CONTACTS, values)
        expect(await runsOf(member, rule)).toMatchObject([{ results: [{ status: 'error' }] }])
        expect(await contactsOf(member)).toHaveLength(1)
        expect((await rows(member, 'contacts/books')).map(row => row.id)).toEqual([work.id])
    })
})
