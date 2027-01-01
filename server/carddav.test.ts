// The address books over CardDAV, as a phone uses them: HTTP Basic with an app password
import { newId, type Row, type WriteOp } from '@ferrobase/client'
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

/** The `authorization` header of a new app password of `user` for `scope`. */
async function appPassword(user: SignedInClient, scope: 'dav' | 'mail') {
    const made = await user.fetch('/api/auth/app-passwords', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Phone', scopes: [scope] }),
    })
    expect(made.status).toBeLessThan(300)
    const { password } = (await made.json()) as { password: string }
    const email = String((await server.records.get('users', user.id))?.email)
    return `Basic ${Buffer.from(`${email}:${password}`).toString('base64')}`
}

async function newPhone(role: 'owner' | 'member'): Promise<Phone> {
    const user = await clients.signIn(role)
    await settleJobs(server)
    const basic = await appPassword(user, 'dav')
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

const xml = (phone: Phone, method: string, path: string, body: string) =>
    dav(phone, method, path, { headers: { 'content-type': 'application/xml' }, body })

const NS = 'xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:carddav"'

const renameBook = (phone: Phone, path: string, name: string) =>
    xml(
        phone,
        'PROPPATCH',
        path,
        `<D:propertyupdate ${NS}><D:set><D:prop><D:displayname>${name}</D:displayname></D:prop></D:set></D:propertyupdate>`
    )

const newBookPath = (phone: Phone) => `${homeOf(phone)}contacts/${newId()}/`

const makeBook = (phone: Phone, path: string, name: string) =>
    xml(
        phone,
        'MKCOL',
        path,
        `<D:mkcol ${NS}><D:set><D:prop><D:resourcetype><D:collection/><C:addressbook/></D:resourcetype><D:displayname>${name}</D:displayname></D:prop></D:set></D:mkcol>`
    )

const multiget = (phone: Phone, path: string, href: string) =>
    xml(
        phone,
        'REPORT',
        path,
        `<C:addressbook-multiget ${NS}><D:prop><D:getetag/><C:address-data/></D:prop><D:href>${href}</D:href></C:addressbook-multiget>`
    )

/** The requests with which a phone finds books and cards: by the principal, by the home, by the alias and by a query. */
async function discovery(phone: Phone) {
    const list = { headers: { depth: '1' } }
    const alias = `/contacts/card/${phone.id}/`
    return {
        principal: await dav(phone, 'PROPFIND', `/dav/principals/${phone.id}/`, {
            headers: { depth: '0', 'content-type': 'application/xml' },
            body: `<D:propfind ${NS}><D:prop><D:displayname/><C:addressbook-home-set/></D:prop></D:propfind>`,
        }),
        home: await dav(phone, 'PROPFIND', homeOf(phone), list),
        aliasHome: await dav(phone, 'PROPFIND', alias, list),
        aliasBook: await dav(phone, 'PROPFIND', `${alias}contacts/${phone.book}/`, list),
        // Without `depth: 1`, a query asks about the book itself and gives no card
        query: await dav(phone, 'REPORT', bookPath(phone), {
            headers: { depth: '1', 'content-type': 'application/xml' },
            body: `<C:addressbook-query ${NS}><D:prop><D:getetag/><C:address-data/></D:prop><C:filter><C:prop-filter name="FN"/></C:filter></C:addressbook-query>`,
        }),
    }
}

const transfer = (phone: Phone, method: 'MOVE' | 'COPY', from: string, to: string) =>
    dav(phone, method, from, { headers: { destination: to } })

const booksOf = async (user: { id: string }, phone: Phone) =>
    (await rows(phone, BOOKS)).filter(book => book.owner === user.id)

const contactOf = async (id: string) => (await server.records.get(CONTACTS, id)) as Row

const webEdit = (phone: Phone, id: string, set: Row) => update(phone, CONTACTS, id, set)

const syncRequest = (phone: Phone, token: string) =>
    xml(
        phone,
        'REPORT',
        bookPath(phone),
        `<?xml version="1.0"?><D:sync-collection xmlns:D="DAV:"><D:sync-token>${token}</D:sync-token><D:sync-level>1</D:sync-level><D:prop><D:getetag/></D:prop></D:sync-collection>`
    )

async function sync(phone: Phone, token = '') {
    const answer = await syncRequest(phone, token)
    expect(answer.status, answer.text).toBe(207)
    const next = /<D:sync-token>([^<]+)<\/D:sync-token>/.exec(answer.text)?.[1]
    if (next === undefined) throw new Error(`no sync token in ${answer.text}`)
    return { token: next, text: answer.text }
}

describe('the addresses', () => {
    test('the alias gives the app to a browser, and CardDAV to a device', async () => {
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

    test('a card with only FN keeps its name after a web edit of the note', async () => {
        const { path, id, row } = await fromPhone(ada, uid => vcard(`UID:${uid}`, 'FN:Mom'))
        expect(row).toMatchObject({ full_name: 'Mom' })
        await webEdit(ada, id, { notes: 'Call on Sunday' })
        expect(await server.records.get(CONTACTS, id)).toMatchObject({ full_name: 'Mom' })
        const lines = linesOf((await dav(ada, 'GET', path)).text)
        expect(lines).toEqual(expect.arrayContaining(['FN:Mom', 'NOTE:Call on Sunday']))
    })

    test('a company that the web adds or clears does not replace the name of a card', async () => {
        const { path, id } = await fromPhone(ada, uid => vcard(`UID:${uid}`, 'FN:Mom'))
        await webEdit(ada, id, { company: 'Acme' })
        expect(await contactOf(id)).toMatchObject({ full_name: 'Mom', company: 'Acme' })
        const lines = linesOf((await dav(ada, 'GET', path)).text)
        expect(lines).toEqual(expect.arrayContaining(['FN:Mom', 'ORG:Acme']))
        await webEdit(ada, id, { company: null })
        expect(await contactOf(id)).toMatchObject({ full_name: 'Mom', company: null })
        expect(linesOf((await dav(ada, 'GET', path)).text)).toContain('FN:Mom')
    })

    test('a company that the web changes keeps an FN that is not the first and last name', async () => {
        const { path, id } = await fromPhone(ada, uid =>
            vcard(`UID:${uid}`, 'FN:Ada Augusta Byron', 'N:Byron;Ada;;;', 'ORG:Engines')
        )
        await webEdit(ada, id, { company: 'Acme' })
        expect(await contactOf(id)).toMatchObject({ full_name: 'Ada Augusta Byron' })
        const lines = linesOf((await dav(ada, 'GET', path)).text)
        expect(lines).toEqual(expect.arrayContaining(['FN:Ada Augusta Byron', 'ORG:Acme']))
    })

    test('a first name that the web adds replaces the name of a card', async () => {
        const { path, id } = await fromPhone(ada, uid => vcard(`UID:${uid}`, 'FN:Mom'))
        await webEdit(ada, id, { first_name: 'Mary' })
        expect(await contactOf(id)).toMatchObject({ full_name: 'Mary' })
        expect(linesOf((await dav(ada, 'GET', path)).text)).toContain('FN:Mary')
    })

    test('a new FN from the phone sets the full name', async () => {
        const { uid, path, id } = await fromPhone(ada, uid => vcard(`UID:${uid}`, 'FN:Mom'))
        const answer = await put(ada, path, vcard(`UID:${uid}`, 'FN:Mother', 'ORG:Acme'))
        expect(answer.status, answer.text).toBe(204)
        expect(await contactOf(id)).toMatchObject({ full_name: 'Mother', company: 'Acme' })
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

    // This asserts a WRONG result: the merge of `dav` changes only the first line of a property (Ferrobase gap G192).
    // When this test fails, the gap is closed: then assert that no `NOTE` is left, and remove this note.
    test('G192: a second NOTE line stays after the web removes the note', async () => {
        const twoNotes = (uid: string) => vcard(`UID:${uid}`, 'FN:Ada', 'NOTE:One', 'NOTE:Two')
        const { path, id } = await fromPhone(ada, twoNotes)
        await webEdit(ada, id, { notes: null })
        const lines = linesOf((await dav(ada, 'GET', path)).text)
        expect(lines.filter(line => line.startsWith('NOTE'))).toEqual(['NOTE:Two'])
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

describe('one UID in a book', () => {
    test('a PUT of the same UID after a DELETE works', async () => {
        const { uid, path, id } = await fromPhone(ada)
        await dav(ada, 'DELETE', path)
        const again = await put(ada, path, adaCard(uid))
        expect(again.status, again.text).toBe(201)
        const found = (await rows(ada, CONTACTS)).filter(row => row.uid === uid)
        // A new row. The deleted one stays in Deleted
        expect(found.filter(row => row.deleted_at === null)).toEqual([
            expect.not.objectContaining({ id }),
        ])
        expect((await contactOf(id)).deleted_at).toEqual(expect.any(Number))
    })

    test('a restore is refused while a live contact has the same UID', async () => {
        const { uid, path, id } = await fromPhone(ada)
        await dav(ada, 'DELETE', path)
        expect((await put(ada, path, adaCard(uid))).status).toBe(201)
        await expect(webEdit(ada, id, { deleted_at: null })).rejects.toMatchObject({
            code: 'rejected',
            reason: 'uid_taken',
        })
        expect((await contactOf(id)).deleted_at).toEqual(expect.any(Number))
    })
})

describe('the name of a book', () => {
    test('a phone cannot give a book an empty name', async () => {
        const member = await newPhone('member')
        // The last two have only characters of no width
        for (const name of [
            '',
            '   ',
            '\u200B',
            ' \u200B\u200C\u200D\uFEFF ',
            '\u2060',
            '\u00AD',
        ]) {
            await renameBook(member, bookPath(member), name)
            expect((await server.records.get(BOOKS, member.book))?.name).toBe('Contacts')
            const made = await makeBook(member, newBookPath(member), name)
            expect(made.status, made.text).toBeGreaterThanOrEqual(400)
        }
        expect(await booksOf(member, member)).toHaveLength(1)
        // The same requests with a name work
        expect((await renameBook(member, bookPath(member), 'Friends')).status).toBe(207)
        expect((await server.records.get(BOOKS, member.book))?.name).toBe('Friends')
        expect((await makeBook(member, newBookPath(member), 'Work')).status).toBe(201)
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

    test('a manager gets nothing of the book of a member', async () => {
        const member = await newPhone('member')
        const { path, id } = await fromPhone(member)
        const answers = [
            await dav(owner, 'GET', path),
            await put(owner, path, adaCard(`urn:uuid:${crypto.randomUUID()}`)),
            await dav(owner, 'DELETE', path),
            await multiget(owner, bookPath(member), path),
        ]
        for (const answer of answers) {
            expect([403, 404], answer.text).toContain(answer.status)
        }
        // A multiget of the own book with the href of the member
        const listed = await multiget(owner, bookPath(owner), path)
        expect(listed.status, listed.text).toBe(207)
        expect(listed.text).toContain('404 Not Found')
        for (const answer of [...answers, listed]) {
            expect(answer.text).not.toMatch(/Ada|Byron|A private note|\+44|BEGIN:VCARD/)
        }
        expect(await contactOf(id)).toMatchObject({ full_name: 'Ada Byron', deleted_at: null })
        // The same multiget by the member gives the card
        expect((await multiget(member, bookPath(member), path)).text).toContain('Ada Byron')
    })

    test('no card goes into the book of another user', async () => {
        const member = await newPhone('member')
        const { path, id } = await fromPhone(member)
        for (const method of ['COPY', 'MOVE'] as const) {
            const to = `${bookPath(ada)}${newId()}.vcf`
            const answer = await transfer(member, method, path, to)
            expect([403, 404, 409], answer.text).toContain(answer.status)
            expect((await dav(ada, 'GET', to)).status).toBe(404)
        }
        expect(await contactOf(id)).toMatchObject({ book: member.book, deleted_at: null })
        // A move into an own book works
        const second = newBookPath(member)
        expect((await makeBook(member, second, 'Work')).status).toBe(201)
        const moved = await transfer(member, 'MOVE', path, `${second}${newId()}.vcf`)
        expect(moved.status, moved.text).toBe(201)
    })

    test('no card goes into the book of another user by the own home', async () => {
        const member = await newPhone('member')
        const { path, id } = await fromPhone(member)
        const inOther = () => `${homeOf(member)}contacts/${ada.book}/${newId()}.vcf`
        const before = await rows(ada, CONTACTS)
        const uid = `urn:uuid:${crypto.randomUUID()}`
        const added = await put(member, inOther(), adaCard(uid))
        expect(added.status, added.text).toBe(404)
        for (const method of ['COPY', 'MOVE'] as const) {
            const answer = await transfer(member, method, path, inOther())
            expect([403, 404, 409], answer.text).toContain(answer.status)
        }
        expect(await rows(ada, CONTACTS)).toEqual(before)
        expect((await rows(member, CONTACTS)).map(row => row.id)).toEqual([id])
        expect(await contactOf(id)).toMatchObject({ book: member.book, deleted_at: null })
    })

    test('read-only access refuses a new book, a new name and a move', async () => {
        const member = await newPhone('member')
        const { path, id } = await fromPhone(member)
        const second = newBookPath(member)
        expect((await makeBook(member, second, 'Work')).status).toBe(201)
        await insert(owner, 'core/org_pkg_access', {
            id: newId(),
            user: member.id,
            pkg: 'contacts',
            access: 'readonly',
        })
        const made = await makeBook(member, newBookPath(member), 'Other')
        expect(made.status, made.text).toBe(403)
        const renamed = await renameBook(member, bookPath(member), 'Other')
        expect(renamed.text).toContain('403 Forbidden')
        const moved = await transfer(member, 'MOVE', path, `${second}${newId()}.vcf`)
        expect(moved.status, moved.text).toBe(403)
        const names = (await booksOf(member, member)).map(book => book.name)
        expect(names.sort()).toEqual(['Contacts', 'Work'])
        expect(await contactOf(id)).toMatchObject({ book: member.book })
    })

    // The read rules have the level, and `dav` reads as the user. So a phone gets no book and no card
    // This proves the term of `books`; `expectReadsNothing` in `rules.test.ts` proves the term of `contacts`
    test('a user with no access to contacts gets no book and no card by CardDAV, and writes nothing', async () => {
        const member = await newPhone('member')
        const { uid, path, id } = await fromPhone(member)
        const before = await sync(member)
        expect(before.text).toContain(path)
        const card = path.slice(path.lastIndexOf('/') + 1)
        // The same requests give the book and the card before the level, so the checks below can fail
        const open = await discovery(member)
        for (const answer of Object.values(open)) expect(answer.status, answer.text).toBe(207)
        expect(open.principal.text).toContain(homeOf(member))
        expect(open.home.text).toContain(bookPath(member))
        expect(open.aliasHome.text).toContain(member.book)
        expect(open.aliasBook.text).toContain(card)
        expect(open.query.text).toContain('Ada Byron')
        const level = newId()
        await insert(owner, 'core/org_pkg_access', {
            id: level,
            user: member.id,
            pkg: 'contacts',
            access: 'none',
        })
        const closed = await discovery(member)
        // The principal and the home stay, with no book in them
        for (const answer of [closed.principal, closed.home, closed.aliasHome]) {
            expect(answer.status, answer.text).toBe(207)
        }
        // The principal answer never has a book or a card, so only its status above can fail
        for (const answer of Object.values(closed)) {
            expect(answer.text).not.toContain(member.book)
            expect(answer.text).not.toContain(card)
            expect(answer.text).not.toContain('Ada')
        }
        const answers = [
            closed.aliasBook,
            closed.query,
            await dav(member, 'PROPFIND', bookPath(member), { headers: { depth: '1' } }),
            await multiget(member, bookPath(member), path),
            await dav(member, 'GET', path),
            await syncRequest(member, ''),
            await syncRequest(member, before.token),
        ]
        for (const answer of answers) {
            expect(answer.status, answer.text).toBe(404)
            expect(answer.text).not.toContain('Ada')
        }
        const changed = await put(member, path, adaCard(uid).replace('+44 1', '+44 9'))
        // 404 and not 403: for this person the book is not there
        expect(changed.status, changed.text).toBe(404)
        const removed = await dav(member, 'DELETE', path)
        expect(removed.status, removed.text).toBe(404)
        expect(await contactOf(id)).toMatchObject({ phone: '+44 1', deleted_at: null })

        // The token of before the level works again
        await server.records.delete('core/org_pkg_access', level)
        expect((await dav(member, 'GET', path)).text).toContain('FN:Ada Byron')
        await sync(member, before.token)
    })

    test('an app password for mail gives no access', async () => {
        const member = await newPhone('member')
        const { path } = await fromPhone(member)
        const mail = { ...member, basic: await appPassword(member, 'mail') }
        expect((await dav(mail, 'GET', path)).status).toBe(401)
        expect((await dav(mail, 'PROPFIND', homeOf(member))).status).toBe(401)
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

    test('a DELETE of a book with 251 contacts is refused', async () => {
        const member = await newPhone('member')
        const path = newBookPath(member)
        expect((await makeBook(member, path, 'Work')).status).toBe(201)
        const book = (await booksOf(member, member)).find(found => found.name === 'Work')
        const ops: WriteOp[] = Array.from({ length: 251 }, () => ({
            op: 'insert',
            collection: CONTACTS,
            row: { id: newId(), book: String(book?.id), first_name: 'Ada', uid: newId() },
        }))
        for (let first = 0; first < ops.length; first += 100) {
            await member.connection.write(ops.slice(first, first + 100))
        }
        const answer = await dav(member, 'DELETE', path)
        expect(answer.status, answer.text).toBe(403)
        // `dav` gives the phone this code, not the reason and not the message of the hook
        expect(answer.text).toBe(
            '<?xml version="1.0" encoding="utf-8"?><D:error xmlns:D="DAV:" xmlns:F="urn:ferrobase:dav"><D:need-privileges/><F:code>rule_denied</F:code></D:error>'
        )
        expect(await server.records.get(BOOKS, String(book?.id))).not.toBeNull()
        expect(await rows(member, CONTACTS)).toHaveLength(251)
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
