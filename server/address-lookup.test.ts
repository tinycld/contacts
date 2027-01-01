// `isKnownAddress` of core works only in a job or an `after` hook, and no code of core or of this package asks it. So the
// test starts a copy of the app with only core and this package, and adds to the copy a job that asks.
import {
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { newId } from '@ferrobase/client'
import { startServer } from '@ferrobase/client/testing'
import {
    insert,
    rows,
    type SignedInClient,
    settleJobs,
    startWithJobs,
    type TestServer,
    testClients,
    update,
} from '@tinycld/core/server-test-helpers'
import { afterAll, beforeAll, expect, test } from 'vitest'

const root = resolve(import.meta.dirname, '../../..')
const CONTACTS = 'contacts/contacts'

const PROBE = `
import { jobs, kv, rpc } from 'ferrobase:server'
import { isKnownAddress } from '@tinycld/core/server/addressbook'

jobs.define('contacts.probe_known', async ({ payload }) => {
    const known = await isKnownAddress(payload.user, payload.email)
    await kv.set('probe:' + payload.key, { known })
})
rpc.define('contacts.probeAsk', async args => {
    const key = crypto.randomUUID()
    await jobs.enqueue('contacts.probe_known',{ ...args, key })
    return key
})
rpc.define('contacts.probeAnswer', key => kv.get('probe:' + key))
`

/** A copy of the app with core, this package and the probe. */
function appWithProbe() {
    const scratch = mkdtempSync(join(tmpdir(), 'contacts-lookup-'))
    const app = join(scratch, 'app')
    for (const path of [
        'package.json',
        'tsconfig.json',
        'users.ts',
        'migrations',
        'packages/core',
    ]) {
        cpSync(join(root, path), join(app, path), { recursive: true })
    }
    const copy = join(app, 'packages/contacts')
    const parts = [
        'manifest.ts',
        'package.json',
        'schema.ts',
        'schema',
        'server',
        'shared',
        'migrations',
    ]
    for (const part of parts) {
        cpSync(join(root, 'packages/contacts', part), join(copy, part), { recursive: true })
    }
    // `tsconfig.json` of a package extends this generated file
    writeFileSync(join(copy, 'tsconfig.ferrobase.json'), '{}')
    cpSync(join(root, 'packages/contacts/tsconfig.json'), join(copy, 'tsconfig.json'))
    writeFileSync(join(copy, 'server/probe.ts'), PROBE)
    const entry = join(copy, 'server/index.ts')
    writeFileSync(entry, `import './probe'\n${readFileSync(entry, 'utf8')}`)
    symlinkSync(join(root, 'node_modules'), join(app, 'node_modules'))
    // `@ferrobase/client` is `link:../ferrobase/client`
    symlinkSync(resolve(root, '../ferrobase'), join(scratch, 'ferrobase'))
    // The copy has no web part, and `uniwind` asks for a style sheet
    const packageFile = join(app, 'package.json')
    const { dependencies, ...rest } = JSON.parse(readFileSync(packageFile, 'utf8'))
    delete dependencies.uniwind
    writeFileSync(packageFile, JSON.stringify({ ...rest, dependencies }))
    mkdirSync(join(app, 'app'))
    writeFileSync(join(app, 'app/index.tsx'), 'export default () => null\n')
    return { dir: app, remove: () => rmSync(scratch, { recursive: true, force: true }) }
}

let app: ReturnType<typeof appWithProbe>
let server: TestServer
let clients: ReturnType<typeof testClients>

beforeAll(async () => {
    app = appWithProbe()
    const binary = process.env.FERROBASE_BIN ?? resolve(root, '../ferrobase/ferrobase')
    server = await startWithJobs(() => startServer({ app: app.dir, env: 'test', binary }))
    clients = testClients(server)
})

afterAll(async () => {
    clients?.close()
    await server?.stop()
    app?.remove()
})

const newMember = () => newPerson('member')

/** A person who has the default book. A guest gets none. */
async function newPerson(role: 'owner' | 'admin' | 'member') {
    const user = await clients.signIn(role)
    await settleJobs(server)
    const [book] = await rows(user, 'contacts/books')
    return { ...user, book: String(book?.id) }
}

const addOf = (person: SignedInClient & { book: string }, email: string) =>
    insert(person, CONTACTS, {
        id: newId(),
        book: person.book,
        first_name: 'Ada',
        uid: newId(),
        email,
    })

/** `asker` starts the job. The job asks for `userId`, who can be a person with no session. */
async function isKnown({ id, connection }: SignedInClient, email: string, userId = id) {
    const key = await connection.call(
        'contacts.probeAsk' as never,
        { user: userId, email } as never
    )
    await settleJobs(server)
    const answer = await connection.call('contacts.probeAnswer' as never, key as never)
    return (answer as unknown as { known: boolean | null }).known
}

test('the lookup knows the address of the own contact in each letter case', async () => {
    const member = await newMember()
    const { id } = await addOf(member, ' Ada@Example.TEST ')
    expect((await server.records.get(CONTACTS, String(id)))?.email).toBe('ada@example.test')
    for (const email of ['ada@example.test', 'ADA@EXAMPLE.TEST', 'Ada@Example.test']) {
        expect(await isKnown(member, email), email).toBe(true)
    }
    expect(await isKnown(member, 'grace@example.test')).toBe(false)
})

test('not one of another user', async () => {
    const member = await newMember()
    const other = await newMember()
    await addOf(other, 'private@example.test')
    expect(await isKnown(member, 'private@example.test')).toBe(false)
    expect(await isKnown(other, 'private@example.test')).toBe(true)
})

// A filter takes at most 100 values
test('the lookup reads more than 100 books', async () => {
    const member = await newMember()
    const books = Array.from({ length: 101 }, () => ({ id: newId(), owner: member.id }))
    await Promise.all(
        books.map(book => server.records.create('contacts/books', { ...book, name: 'More' }))
    )
    // The first book of the user and the last one are in different groups
    await addOf(member, 'first@example.test')
    await addOf({ ...member, book: String(books.at(-1)?.id) }, 'last@example.test')
    expect(await isKnown(member, 'first@example.test')).toBe(true)
    expect(await isKnown(member, 'last@example.test')).toBe(true)
    expect(await isKnown(member, 'none@example.test')).toBe(false)
})

// The lookup reads the books in pages of 1,000, by id
test('the lookup reads more than 1,000 books', async () => {
    const member = await newMember()
    const more = Array.from({ length: 1_000 }, () => newId())
    for (let start = 0; start < more.length; start += 100) {
        await Promise.all(
            more
                .slice(start, start + 100)
                .map(id =>
                    server.records.create('contacts/books', { id, owner: member.id, name: 'More' })
                )
        )
    }
    const last = String([member.book, ...more].sort().at(-1))
    await addOf({ ...member, book: last }, 'far@example.test')
    expect(await isKnown(member, 'far@example.test')).toBe(true)
})

test('not a deleted one', async () => {
    const member = await newMember()
    const { id } = await addOf(member, 'gone@example.test')
    expect(await isKnown(member, 'gone@example.test')).toBe(true)
    await update(member, CONTACTS, String(id), { deleted_at: Date.now() })
    expect(await isKnown(member, 'gone@example.test')).toBe(false)
})

const setLevel = (user: { id: string }, access: 'none' | 'readonly' | 'full') =>
    server.records.create('core/org_pkg_access', {
        id: newId(),
        user: user.id,
        pkg: 'contacts',
        access,
    })

const refuse = (user: { id: string }) => setLevel(user, 'none')

// The lookup reads with full authority, so no read rule holds the level back
test('nothing for a person with the level none', async () => {
    const member = await newMember()
    await addOf(member, 'hidden@example.test')
    expect(await isKnown(member, 'hidden@example.test')).toBe(true)
    const row = await refuse(member)
    expect(await isKnown(member, 'hidden@example.test')).toBe(false)
    await server.records.delete('core/org_pkg_access', String(row.id))
    expect(await isKnown(member, 'hidden@example.test')).toBe(true)
})

// A person keeps their books when their role becomes guest, and reads them with no row
test('a guest with no row is answered, and one with the level none is not', async () => {
    const guest = await clients.signIn('guest')
    const book = { id: newId(), owner: guest.id, name: 'Kept' }
    await server.records.create('contacts/books', book)
    await server.records.create(CONTACTS, {
        id: newId(),
        book: book.id,
        first_name: 'Ada',
        uid: newId(),
        email: 'kept@example.test',
    })
    expect(await isKnown(guest, 'kept@example.test')).toBe(true)
    await refuse(guest)
    expect(await isKnown(guest, 'kept@example.test')).toBe(false)
})

test('nothing for a disabled user', async () => {
    const owner = await newPerson('owner')
    const member = await newMember()
    await addOf(member, 'disabled@example.test')
    expect(await isKnown(owner, 'disabled@example.test', member.id)).toBe(true)

    const answer = await owner.fetch(`/api/auth/admin/users/${member.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ disabled: true }),
    })
    expect(answer.status).toBe(200)
    expect(await isKnown(owner, 'disabled@example.test', member.id)).toBe(false)
})

// With no new owner, the book of a removed person stays with its contacts
test('nothing for a deleted user', async () => {
    const owner = await newPerson('owner')
    const member = await newMember()
    const { id } = await addOf(member, 'removed@example.test')
    expect(await isKnown(owner, 'removed@example.test', member.id)).toBe(true)

    const answer = await owner.fetch(`/api/auth/admin/users/${member.id}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: '{}',
    })
    expect(answer.status).toBe(200)
    await settleJobs(server)
    expect(await server.records.get(CONTACTS, String(id))).toMatchObject({ book: member.book })
    expect(await isKnown(owner, 'removed@example.test', member.id)).toBe(false)
})

// The server refuses a book of a user that does not exist, so the contact with the address is one of another user
test('nothing for a user id that does not exist', async () => {
    const asker = await newMember()
    await addOf(asker, 'nobody@example.test')
    expect(await isKnown(asker, 'nobody@example.test')).toBe(true)
    expect(await isKnown(asker, 'nobody@example.test', newId())).toBe(false)
})

test.each(['readonly', 'full'] as const)('a member with the level %s is answered', async access => {
    const member = await newMember()
    await addOf(member, 'level@example.test')
    await setLevel(member, access)
    expect(await isKnown(member, 'level@example.test')).toBe(true)
})

// No row changes the level of an owner or an admin: see `packageGrantOf` of core
test.each(['owner', 'admin'] as const)('the %s is answered, with or with no row', async role => {
    const person = await newPerson(role)
    await addOf(person, 'boss@example.test')
    expect(await isKnown(person, 'boss@example.test')).toBe(true)
    await refuse(person)
    expect(await isKnown(person, 'boss@example.test')).toBe(true)
})
