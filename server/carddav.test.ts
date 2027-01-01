// The address books over CardDAV, as a phone uses them: HTTP Basic with an app password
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

const BOOKS = 'contacts/books'
const CONTACTS = 'contacts/contacts'
const PHOTO = `PHOTO:data:image/jpeg;base64,${'/9j/4AAQSkZJRgABAQAAAQABAAD'.repeat(8)}`
const SECOND_EMAIL = 'EMAIL;TYPE=home:ada@home.example'

/** A user with a session for the web app and an app password for a phone. */
interface Phone extends SignedInClient {
    book: string
    basic: string
}

let server: TestServer
let clients: ReturnType<typeof testClients>
let owner: Phone
let ada: Phone

beforeAll(async () => {
    server = await startWithJobs(() => startCoreServer())
    clients = testClients(server)
    owner = await newPhone('owner')
    ada = await newPhone('member')
})

afterAll(async () => {
    clients?.close()
    await server?.stop()
})

async function newPhone(role: 'owner' | 'member'): Promise<Phone> {
    const user = await clients.signIn(role)
    await settleJobs(server)
    const made = await user.fetch('/api/auth/app-passwords', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Phone', scopes: ['dav'] }),
    })
    expect(made.status).toBeLessThan(300)
    const { password } = (await made.json()) as { password: string }
    const email = String((await server.records.get('users', user.id))?.email)
    const basic = `Basic ${Buffer.from(`${email}:${password}`).toString('base64')}`
    const book = (await rows(user, BOOKS)).find(row => row.default_for === user.id)
    if (book === undefined) throw new Error(`${user.id} has no default book`)
    return { ...user, basic, book: String(book.id) }
}

async function dav(
    phone: Phone,
    method: string,
    path: string,
    { headers, body }: { headers?: Record<string, string>; body?: string } = {}
) {
    const answer = await server.fetch(path, {
        method,
        headers: { authorization: phone.basic, ...headers },
        body,
        redirect: 'manual',
    })
    return { status: answer.status, etag: answer.headers.get('etag'), text: await answer.text() }
}

const homeOf = (user: { id: string }) => `/dav/card/${user.id}/`
const bookPath = (phone: Phone) => `${homeOf(phone)}contacts/${phone.book}/`

const put = (phone: Phone, path: string, card: string) =>
    dav(phone, 'PUT', path, { headers: { 'content-type': 'text/vcard' }, body: card })

const vcard = (...lines: string[]) =>
    ['BEGIN:VCARD', 'VERSION:4.0', ...lines, 'END:VCARD', ''].join('\r\n')

const adaCard = (uid: string) =>
    vcard(
        `UID:${uid}`,
        'FN:Ada Byron',
        'N:Byron;Ada;;;',
        'EMAIL;PREF=1:Ada@Example.test',
        SECOND_EMAIL,
        'TEL:+44 1',
        'ORG:Analytical Engines',
        'TITLE:Countess',
        'NOTE:A private note',
        PHOTO
    )

/** The property lines of a card, unfolded. */
const linesOf = (card: string) => card.replace(/\r\n[ \t]/g, '').split('\r\n')

/** A new card from the phone: its path, its contact row and its first ETag. */
async function fromPhone(phone: Phone, card = adaCard) {
    const uid = `urn:uuid:${crypto.randomUUID()}`
    const path = `${bookPath(phone)}${newId()}.vcf`
    const answer = await put(phone, path, card(uid))
    expect(answer.status, answer.text).toBe(201)
    const row = (await rows(phone, CONTACTS)).find(found => found.uid === uid)
    if (row === undefined) throw new Error(`no contact has the UID ${uid}`)
    return { uid, path, row, id: String(row.id), etag: answer.etag }
}

const contactOf = async (id: string) => (await server.records.get(CONTACTS, id)) as Row

const webEdit = (phone: Phone, id: string, set: Row) => update(phone, CONTACTS, id, set)

async function sync(phone: Phone, token = '') {
    const body = `<?xml version="1.0"?><D:sync-collection xmlns:D="DAV:"><D:sync-token>${token}</D:sync-token><D:sync-level>1</D:sync-level><D:prop><D:getetag/></D:prop></D:sync-collection>`
    const answer = await dav(phone, 'REPORT', bookPath(phone), {
        headers: { 'content-type': 'application/xml' },
        body,
    })
    expect(answer.status, answer.text).toBe(207)
    const next = /<D:sync-token>([^<]+)<\/D:sync-token>/.exec(answer.text)?.[1]
    if (next === undefined) throw new Error(`no sync token in ${answer.text}`)
    return { token: next, text: answer.text }
}

describe('the addresses', () => {
    test('the page of the package still opens beside the alias', async () => {
        for (const method of ['GET', 'HEAD']) {
            const page = await server.fetch('/contacts', {
                method,
                headers: { accept: 'text/html' },
            })
            expect(page.status).toBe(200)
            expect(page.headers.get('content-type')).toContain('text/html')
        }
        const found = await dav(ada, 'PROPFIND', '/contacts', { headers: { depth: '0' } })
        expect(found.status, found.text).toBe(207)
    })

    test('the address of a phone set-up works', async () => {
        const answer = await server.fetch('/.well-known/carddav', { redirect: 'manual' })
        expect(answer.status).toBe(301)
        expect(answer.headers.get('location')).toBe('/dav/')
    })

    test('the home lists the default book', async () => {
        const answer = await dav(ada, 'PROPFIND', homeOf(ada), { headers: { depth: '1' } })
        expect(answer.status).toBe(207)
        expect(answer.text).toContain('>Contacts<')
        expect(answer.text).toContain(bookPath(ada))
    })

    test('the home of another user is refused', async () => {
        const answer = await dav(ada, 'PROPFIND', homeOf(owner), { headers: { depth: '1' } })
        expect([403, 404]).toContain(answer.status)
        expect(answer.text).not.toContain('Contacts')
        expect(answer.text).not.toContain(owner.book)
    })
})

describe('the cards', () => {
    test('a PUT makes a contact', async () => {
        const { row } = await fromPhone(ada)
        expect(row).toMatchObject({
            book: ada.book,
            first_name: 'Ada',
            last_name: 'Byron',
            full_name: 'Ada Byron',
            email: 'ada@example.test',
            phone: '+44 1',
            company: 'Analytical Engines',
            job_title: 'Countess',
            notes: 'A private note',
        })
    })

    test('a web edit keeps the photo and the second email', async () => {
        const { path, id, etag } = await fromPhone(ada)
        const before = await sync(ada)
        await webEdit(ada, id, { phone: '+44 2' })
        const answer = await dav(ada, 'GET', path)
        expect(answer.status).toBe(200)
        expect(linesOf(answer.text)).toEqual(
            expect.arrayContaining(['TEL:+44 2', SECOND_EMAIL, PHOTO])
        )
        expect(answer.text).not.toContain('+44 1')
        expect(answer.etag).not.toBe(etag)
        const after = await sync(ada, before.token)
        expect(after.token).not.toBe(before.token)
        expect(after.text).toContain(path)
        expect(after.text).toContain((answer.etag ?? '').replaceAll('"', ''))
    })

    test('a new last name changes FN and N', async () => {
        const { path, id } = await fromPhone(ada)
        await webEdit(ada, id, { last_name: 'Lovelace' })
        const lines = linesOf((await dav(ada, 'GET', path)).text)
        expect(lines).toEqual(
            expect.arrayContaining(['FN:Ada Lovelace', 'N:Lovelace;Ada;;;', PHOTO])
        )
        expect(lines.join()).not.toContain('Byron')
    })

    test('a note removed in the web app is gone from the card', async () => {
        const { path, id } = await fromPhone(ada)
        await webEdit(ada, id, { notes: null })
        const answer = await dav(ada, 'GET', path)
        expect(answer.text).not.toContain('NOTE')
        expect(answer.text).not.toContain('A private note')
        expect(linesOf(answer.text)).toEqual(expect.arrayContaining([SECOND_EMAIL, PHOTO]))
    })

    test('each other value removed in the web app is gone from the card', async () => {
        const { path, id } = await fromPhone(ada)
        await webEdit(ada, id, { phone: null, email: null, company: '', job_title: null })
        const lines = linesOf((await dav(ada, 'GET', path)).text)
        const text = lines.join('\n')
        for (const gone of ['+44 1', 'Ada@Example.test', 'Analytical', 'Countess']) {
            expect(text).not.toContain(gone)
        }
        // The web app never showed this one, so the user did not remove it
        expect(lines).toContain(SECOND_EMAIL)
    })

    test('a contact of the web has a urn:uuid UID, and a phone gets its card', async () => {
        const uid = `urn:uuid:${crypto.randomUUID()}`
        const values = { book: ada.book, uid, first_name: 'Grace', notes: 'Navy' }
        const { id } = await insert(ada, CONTACTS, { id: newId(), ...values })
        const listed = await sync(ada)
        const href = new RegExp(`<D:href>([^<]*${id}[^<]*)</D:href>`).exec(listed.text)?.[1]
        if (href === undefined) throw new Error(`the sync does not list ${id}: ${listed.text}`)
        const answer = await dav(ada, 'GET', href)
        expect(linesOf(answer.text)).toEqual(
            expect.arrayContaining([`UID:${uid}`, 'FN:Grace', 'NOTE:Navy'])
        )
        await webEdit(ada, id, { notes: null })
        expect((await dav(ada, 'GET', href)).text).not.toContain('Navy')
    })

    test('a DELETE puts the contact in Deleted', async () => {
        const { path, id } = await fromPhone(ada)
        expect((await dav(ada, 'DELETE', path)).status).toBe(204)
        expect((await contactOf(id)).deleted_at).toEqual(expect.any(Number))
        expect((await dav(ada, 'GET', path)).status).toBe(404)
        expect((await dav(ada, 'GET', path)).status).toBe(404)
    })

    test('a contact that the web restores comes back in the next sync', async () => {
        const { uid, path, id } = await fromPhone(ada)
        await dav(ada, 'DELETE', path)
        const deleted = await sync(ada)
        expect(deleted.text).not.toContain(path)
        await webEdit(ada, id, { deleted_at: null })
        // The delete gave the name of the card free, so the card comes back with the name of its row
        const back = `${bookPath(ada)}${id}.vcf`
        const restored = await sync(ada, deleted.token)
        expect(restored.text).toContain(back)
        expect(linesOf((await dav(ada, 'GET', back)).text)).toContain(`UID:${uid}`)
    })
})

describe('the access', () => {
    test('read-only access refuses a PUT and a DELETE', async () => {
        const member = await newPhone('member')
        const { uid, path, id } = await fromPhone(member)
        await insert(owner, 'core/org_pkg_access', {
            id: newId(),
            user: member.id,
            pkg: 'contacts',
            access: 'readonly',
        })
        const changed = await put(member, path, adaCard(uid).replace('+44 1', '+44 9'))
        expect(changed.status, changed.text).toBe(403)
        const added = await put(member, `${bookPath(member)}new.vcf`, adaCard(`urn:uuid:${id}`))
        expect(added.status, added.text).toBe(403)
        const removed = await dav(member, 'DELETE', path)
        expect(removed.status, removed.text).toBe(403)
        expect(await contactOf(id)).toMatchObject({ phone: '+44 1', deleted_at: null })
        expect((await dav(member, 'GET', path)).status).toBe(200)
    })

    test('a hook that refuses a write gives the phone a refusal', async () => {
        const member = await newPhone('member')
        const answer = await dav(member, 'DELETE', bookPath(member))
        expect(answer.status, answer.text).toBe(403)
        // `dav` gives the phone this code, not the reason of the hook
        expect(answer.text).toContain('<F:code>rule_denied</F:code>')
        expect(await server.records.get(BOOKS, member.book)).not.toBeNull()
    })

    test('the audit entry of a write has the user', async () => {
        const { id } = await fromPhone(ada)
        const entries = await rows(owner, 'core/audit_logs')
        expect(entries.filter(entry => entry.resource_id === id)).toEqual([
            expect.objectContaining({ actor: ada.id, via: null, resource_label: null }),
        ])
    })

    test('a disabled user gets no access', async () => {
        const member = await newPhone('member')
        const { path } = await fromPhone(member)
        const disabled = await owner.fetch(`/api/auth/admin/users/${member.id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ disabled: true }),
        })
        expect(disabled.status).toBe(200)
        expect((await dav(member, 'GET', path)).status).toBe(401)
        expect((await dav(member, 'PROPFIND', homeOf(member))).status).toBe(401)
    })
})
