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
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from 'vitest'

const CONTACTS = 'contacts/contacts'
/** The fields that a rule sees. */
const SEEN = ['company', 'email', 'favorite', 'first_name', 'job_title', 'last_name', 'phone']

let server: TestServer
let clients: ReturnType<typeof testClients>
let owner: Person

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

const orgRule = (author: SignedInClient, trigger_ref: string) => ({
    id: newId(),
    name: 'rule of the organization',
    scope: 'org',
    owner: author.id,
    trigger_ref,
    conditions: NO_CONDITIONS,
    actions: [notify],
})

/** Saves a rule of the organization. The tests share the server, so the rule goes after its test. */
async function makeOrgRule(author: SignedInClient, trigger: string, values: Row = {}) {
    const rule = { ...orgRule(author, `contacts:${trigger}`), ...values }
    await insert(author, 'core/rules', rule)
    onTestFinished(() => server.records.delete('core/rules', rule.id))
    return rule.id
}

/** A rule of the organization sees the contacts of each person, and its run history shows them. */
describe('a rule of the organization', () => {
    test('it starts for the new contact and the changed contact of each person', async () => {
        const added = await makeOrgRule(owner, 'contact-added')
        const changed = await makeOrgRule(owner, 'contact-updated')
        const member = await newUser('member')
        const { id } = await addOf(member, { last_name: 'Byron', email: 'ada@example.test' })
        await update(member, CONTACTS, id, { favorite: true })
        for (const rule of [added, changed]) {
            const runs = await runsOf(owner, rule)
            expect(runs).toMatchObject([
                {
                    record_id: id,
                    matched: true,
                    results: [{ ref: 'core:notify', status: 'ok' }],
                    trigger_summary: {
                        first_name: 'Ada',
                        last_name: 'Byron',
                        email: 'ada@example.test',
                    },
                },
            ])
            expect(Object.keys(runs[0]?.trigger_summary ?? {}).sort()).toEqual(SEEN)
        }
    })

    test('a member cannot make one', async () => {
        const member = await newUser('member')
        const rule = orgRule(member, 'contacts:contact-added')
        await expect(insert(member, 'core/rules', rule)).rejects.toMatchObject({
            code: 'rule_denied',
        })
    })

    test('a member cannot read its runs, also of the own contact', async () => {
        const rule = await makeOrgRule(owner, 'contact-added')
        const member = await newUser('member')
        const other = await newUser('member')
        await addOf(member)
        expect(await runsOf(owner, rule)).toHaveLength(1)
        expect(await runsOf(member, rule)).toEqual([])
        expect(await runsOf(other, rule)).toEqual([])
    })

    test('the action adds the contact to the default book of the owner of the rule', async () => {
        const isAda = { field: 'first_name', op: 'equals', value: 'Ada' }
        const rule = await makeOrgRule(owner, 'contact-added', {
            // Only for the first contact: the copy starts no second copy
            conditions: { match: 'all', groups: [{ match: 'all', conditions: [isAda] }] },
            actions: [addContact({ first_name: 'Copy of {{first_name}}' })],
        })
        const member = await newUser('member')
        const before = (await contactsOf(owner)).map(row => row.id)
        const { id } = await addOf(member)
        const runs = await runsOf(owner, rule)
        expect(runs.find(run => run.record_id === id)).toMatchObject({
            results: [{ status: 'ok' }],
        })
        const added = (await contactsOf(owner)).filter(row => !before.includes(row.id))
        expect(added).toEqual([
            expect.objectContaining({ book: owner.book, first_name: 'Copy of Ada' }),
        ])
        expect(await contactsOf(member)).toHaveLength(1)
    })
})

describe('the triggers', () => {
    test('a rule of a person starts for the own new contact, and not for one of another person', async () => {
        const member = await newUser('member')
        const other = await newUser('member')
        const rule = await makeRule(member, 'contact-added')
        await addOf(other)
        await addOf(owner)
        expect(await runsOf(member, rule)).toEqual([])
        const { id } = await addOf(member, { last_name: 'Byron', notes: 'private' })
        const runs = await runsOf(member, rule)
        expect(runs).toMatchObject([
            { record_id: id, matched: true, results: [{ ref: 'core:notify', status: 'ok' }] },
        ])
        // No note, and nothing of the card
        expect(Object.keys(runs[0]?.trigger_summary ?? {}).sort()).toEqual(SEEN)
    })

    test('a person cannot read the runs of a rule of another person', async () => {
        const member = await newUser('member')
        const other = await newUser('member')
        const rule = await makeRule(member, 'contact-added')
        await addOf(member)
        expect(await runsOf(member, rule)).toHaveLength(1)
        expect(await runsOf(other, rule)).toEqual([])
        expect(await runsOf(owner, rule)).toEqual([])
    })

    test('a person with the level none opens no book, and a test of the conditions gives no contact', async () => {
        const member = await newUser('member')
        const { id } = await addOf(member, { first_name: 'Hidden', email: 'ada@example.test' })
        const open = () => member.connection.call('contacts.openBook' as never, null as never)
        const dryRun = () =>
            member.connection.call(
                'contacts.automationDryRun' as never,
                {
                    trigger: 'contacts:contact-added',
                    triggerConfig: {},
                    conditions: NO_CONDITIONS,
                    scope: 'personal',
                } as never
            )
        expect(await open()).toEqual({ id: member.book })
        expect(await dryRun()).toMatchObject({ total: 1, matches: [{ id }] })
        await insert(owner, 'core/org_pkg_access', {
            id: newId(),
            user: member.id,
            pkg: 'contacts',
            access: 'none',
        })
        // The refusal of `openBook` is from the write guard, `requirePackageWrite`. The dry run reads, and gives a
        // contact only if the read rules of both `books` and `contacts` lose the term of the level
        await expect(open()).rejects.toMatchObject({
            code: 'rejected',
            reason: 'package_no_access',
        })
        expect(await dryRun()).toMatchObject({ total: 0, matches: [] })
    })

    // Guards the automation of core: a run for a person with `none` records no value and sends nothing. It is not a
    // proof of the read rules of this package
    test('a rule of a person with the level none gets no value of a contact', async () => {
        const member = await newUser('member')
        const rule = await makeRule(member, 'contact-added')
        await insert(owner, 'core/org_pkg_access', {
            id: newId(),
            user: member.id,
            pkg: 'contacts',
            access: 'none',
        })
        // Only the server can add a contact of this person now
        const values = { book: member.book, first_name: 'Hidden', uid: newId() }
        await server.records.create(CONTACTS, values)
        const runs = await runsOf(member, rule)
        expect(runs).toHaveLength(1)
        expect(JSON.stringify(runs)).not.toContain('Hidden')
        expect(await rows(member, 'core/notifications')).toEqual([])
    })

    // A guest has no access to contacts, and core gives a guest no rule
    test('a guest has no book and cannot make a rule', async () => {
        const guest = await clients.signIn('guest')
        await settleJobs(server)
        expect(await rows(guest, 'contacts/books')).toEqual([])
        const rule = {
            ...orgRule(guest, 'contacts:contact-added'),
            scope: 'personal',
        }
        await expect(insert(guest, 'core/rules', rule)).rejects.toMatchObject({
            code: 'rule_denied',
        })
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

    test('the action trims the values and stores null for an empty one', async () => {
        const member = await newUser('member')
        const rule = await makeRule(
            member,
            'contact-added',
            addContact({ first_name: '  Grace ', last_name: ' ', company: ' Engines ' })
        )
        const { id } = await addOf(member)
        expect(await runsOf(member, rule)).toMatchObject([{ results: [{ status: 'ok' }] }])
        const added = (await contactsOf(member)).filter(row => row.id !== id)
        expect(added).toEqual([
            expect.objectContaining({
                first_name: 'Grace',
                last_name: null,
                email: null,
                company: 'Engines',
                full_name: 'Grace',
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
