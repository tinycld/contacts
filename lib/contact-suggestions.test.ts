// @vitest-environment happy-dom
// The page of the test has another origin than the test server:
// @vitest-environment-options {"settings":{"fetch":{"disableSameOriginPolicy":true}}}
import { newId, type Row } from '@ferrobase/client'
import { createLiveQueryCollection } from '@tanstack/db'
import { type Db, openDb } from '@tinycld/core/client/lib/data'
import {
    insert,
    rows,
    type SignedInClient,
    settleJobs,
    startCoreServer,
    startWithJobs,
    type TestServer,
    testClients,
} from '@tinycld/core/server-test-helpers'
import { afterAll, beforeAll, expect, test } from 'vitest'
import {
    MOST_SUGGESTIONS,
    searchSuggestions,
    suggestionRows,
    suggestionsOf,
} from './contact-suggestions'
import { MOST_FOUND } from './list-pages'
import { serverSearchOf } from './search-text'

const CONTACTS = 'contacts/contacts'

let server: TestServer
let clients: ReturnType<typeof testClients>
let db: Db | undefined
let signedIn = ''

beforeAll(async () => {
    server = await startWithJobs(() => startCoreServer())
    clients = testClients(server)
    const { id, token } = await server.signIn({ role: 'member' })
    signedIn = id
    const auth = (() => token) as unknown as Parameters<typeof openDb>[0]['auth']
    db = openDb({ url: server.url, auth }, id)
    await settleJobs(server)
    await seed(id, await clients.signIn('member'))
})

afterAll(async () => {
    db?.close()
    clients?.close()
    await server?.stop()
})

const bookOf = async (user: string) => {
    const book = await server.records.create('contacts/books', {
        id: newId(),
        owner: user,
        name: 'Suggestions',
    })
    return String(book.id)
}

const contact = (book: string, values: Row) => ({ id: newId(), book, uid: newId(), ...values })

async function seed(user: string, other: SignedInClient) {
    const mine = await bookOf(user)
    const add = (values: Row) => server.records.create(CONTACTS, contact(mine, values))
    await add({ first_name: 'Quinn', last_name: 'Byname', email: 'q@example.test' })
    await add({ first_name: 'Rhea', email: 'quill@example.test' })
    await add({ first_name: 'Quentin' })
    await add({ first_name: 'Quade', email: 'quade@example.test', deleted_at: Date.now() })
    await add({ first_name: 'Ada', notes: 'quiet', email: 'ada@example.test' })
    for (let number = 1; number <= MOST_SUGGESTIONS + 2; number += 1) {
        await add({
            first_name: `Zoe${String(number).padStart(2, '0')}`,
            email: `zoe${number}@example.test`,
        })
    }
    await settleJobs(server)
    const [theirs] = await rows(other, 'contacts/books')
    await insert(
        other,
        CONTACTS,
        contact(String(theirs?.id), { first_name: 'Quorra', email: 'quorra@example.test' })
    )
}

async function suggested(text: string) {
    if (db === undefined) throw new Error('no data of the user')
    const source = searchSuggestions(db, serverSearchOf(text))
    const found = createLiveQueryCollection({ query: q => suggestionRows(q, source) })
    const rows = suggestionsOf(await found.toArrayWhenReady(), text)
    // A connection holds at most 8 live searches
    await found.cleanup()
    await source.cleanup()
    return rows.map(row => row.first_name)
}

// Not one with no email, not a deleted one, not one of another user, and not a match in the notes
test('the suggestions are the own contacts with an email that match by name or email', async () => {
    expect(await suggested('qu')).toEqual(['Quinn', 'Rhea'])
})

// G200: the server takes one letter after a word as a whole word, so the device reads it in the rows that came
test('a letter after a word is the start of a name or a part of an email', async () => {
    expect(await suggested('ada.e')).toEqual(['Ada'])
    expect(await suggested('ada@example.t')).toEqual(['Ada'])
    // 'quiet' is in the notes, which a suggestion does not search
    expect(await suggested('ada.q')).toEqual([])
    // The first 8 by name do not have the word, so the server must give more than 8
    expect(await suggested('example.z')).toHaveLength(MOST_SUGGESTIONS)
})

test('the suggestions are at most 8, the first by name', async () => {
    expect(await suggested('zoe')).toEqual([
        'Zoe01',
        'Zoe02',
        'Zoe03',
        'Zoe04',
        'Zoe05',
        'Zoe06',
        'Zoe07',
        'Zoe08',
    ])
})

// The order of the list and of the server search: a contact with no first name is the last one
test('a contact with no first name is suggested after the named ones', async () => {
    const book = await bookOf(signedIn)
    const add = (values: Row) => server.records.create(CONTACTS, contact(book, values))
    await add({ last_name: 'Nameless', email: 'nameless@order.test' })
    await add({ first_name: 'Ola', email: 'ola@order.test' })
    await settleJobs(server)
    expect(await suggested('order')).toEqual(['Ola', null])
})

// G200: the server cuts by name before the device reads the letter, so it must give as many rows as it can
test('a letter after a word finds a contact behind 200 others by name', async () => {
    const book = await bookOf(signedIn)
    const add = (first_name: string, email: string) =>
        server.records.create(CONTACTS, contact(book, { first_name, email }))
    for (let number = 0; number < MOST_FOUND; number += 1) {
        await add(`Bea${number}`, `bea${number}@crowd.test`)
    }
    await add('Yara', 'yara@crowd.test')
    await settleJobs(server)
    expect(await suggested('crowd.y')).toEqual(['Yara'])
})

test('a person with the level none gets no suggestion', async () => {
    expect(await suggested('ola')).toEqual(['Ola'])
    const level = newId()
    await server.records.create('core/org_pkg_access', {
        id: level,
        user: signedIn,
        pkg: 'contacts',
        access: 'none',
    })
    expect(await suggested('ola')).toEqual([])
    await server.records.delete('core/org_pkg_access', level)
    expect(await suggested('ola')).toEqual(['Ola'])
})
