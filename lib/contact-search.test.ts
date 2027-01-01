// @vitest-environment happy-dom
// The page of the test has another origin than the test server:
// @vitest-environment-options {"settings":{"fetch":{"disableSameOriginPolicy":true}}}
import { newId } from '@ferrobase/client'
import { createLiveQueryCollection } from '@tanstack/db'
import { type Db, openDb } from '@tinycld/core/client/lib/data'
import {
    settleJobs,
    startCoreServer,
    startWithJobs,
    type TestServer,
} from '@tinycld/core/server-test-helpers'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { searchContacts } from '../hooks/use-contact-search'
import { matchesSearch } from './match-search'
import { serverSearchOf } from './search-text'

const EMAIL = 'alice.johnson@example.com'

let server: TestServer
let db: Db | undefined

beforeAll(async () => {
    server = await startWithJobs(() => startCoreServer())
    const { id, token } = await server.signIn({ role: 'member' })
    const auth = (() => token) as unknown as Parameters<typeof openDb>[0]['auth']
    db = openDb({ url: server.url, auth }, id)
    await settleJobs(server)
    const { id: book } = await server.records.create('contacts/books', {
        id: newId(),
        owner: id,
        name: 'Search',
    })
    const add = (first_name: string, last_name: string, email: string) =>
        server.records.create('contacts/contacts', {
            id: newId(),
            book,
            uid: newId(),
            first_name,
            last_name,
            email,
        })
    await add('Alice', 'Johnson', EMAIL)
    await add('Alice', 'Kramer', 'alice@kramer.test')
    await settleJobs(server)
})

afterAll(async () => {
    db?.close()
    await server?.stop()
})

const LIVE = { view: 'live', isFavorite: false, bookId: null } as const
const BY_NAME = { field: 'first_name', direction: 'asc' } as const

function sourceOf(typed: string) {
    if (db === undefined) throw new Error('no data of the user')
    return searchContacts(db, serverSearchOf(typed), LIVE, BY_NAME)
}

async function found(typed: string) {
    const source = sourceOf(typed)
    const rows = createLiveQueryCollection({ query: q => q.from({ contact: source }) })
    // As the list does: a letter that the server does not get is read here
    const { isPrefix } = serverSearchOf(typed)
    const names = (await rows.toArrayWhenReady())
        .filter(row => isPrefix || matchesSearch(row, typed))
        .map(row => row.last_name)
    // A connection holds at most 8 live searches
    await rows.cleanup()
    await source.cleanup()
    return names
}

test('each start of an email finds the contact', async () => {
    const starts = Array.from({ length: EMAIL.length - 1 }, (_, index) => EMAIL.slice(0, index + 2))
    const missed: string[] = []
    for (const start of starts) {
        if (!(await found(start)).includes('Johnson')) missed.push(start)
    }
    expect(missed).toEqual([])
})

// The interim for G200: the server does not read one letter as a prefix
test('the letter after a whole word is the start of a word', async () => {
    expect(await found('alice.j')).toEqual(['Johnson'])
    expect(await found('alice k')).toEqual(['Kramer'])
    expect(await found('alice.q')).toEqual([])
})

// The list reads its search in pages, which needs an index of the order in the collection of the search
test('a page of a search gives no warning', async () => {
    const warn = vi.spyOn(console, 'warn')
    const source = sourceOf('alice')
    const page = createLiveQueryCollection({
        query: q =>
            q
                .from({ contact: source })
                .orderBy(({ contact }) => contact.first_name)
                .limit(1),
    })
    expect(await page.toArrayWhenReady()).toHaveLength(1)
    expect(warn.mock.calls.map(String)).toEqual([])
    warn.mockRestore()
})
