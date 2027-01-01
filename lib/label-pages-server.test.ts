// @vitest-environment happy-dom
// The page of the test has another origin than the test server:
// @vitest-environment-options {"settings":{"fetch":{"disableSameOriginPolicy":true}}}
import { newId, type WriteOp } from '@ferrobase/client'
import { createLiveQueryCollection } from '@tanstack/db'
import { type Db, openDb } from '@tinycld/core/client/lib/data'
import coreSchema from '@tinycld/core/schema'
import { startCoreServer, type TestServer, testClients } from '@tinycld/core/server-test-helpers'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { labelsOfPage } from './label-pages'

let server: TestServer
let clients: ReturnType<typeof testClients>
let db: Db | undefined

beforeAll(async () => {
    server = await startCoreServer()
    clients = testClients(server)
})

afterAll(async () => {
    db?.close()
    clients?.close()
    await server?.stop()
})

test('one read gives the labels of a page of 190 contacts, after 960 other assignments', async () => {
    const { id: user, token } = await server.signIn({ role: 'member' })
    const auth = (() => token) as unknown as Parameters<typeof openDb>[0]['auth']
    db = openDb({ url: server.url, auth }, user)
    const assignments = db.context.collection({
        package: 'core',
        collection: coreSchema.label_assignments,
    })

    const label = newId()
    await db.connection.write([
        {
            op: 'insert',
            collection: 'core/labels',
            row: { id: label, name: 'Green team', color: '#43a047', scope: 'personal', user },
        },
    ])
    const assign = async (records: string[]) => {
        const rows = records.map(record_id => ({
            id: newId(),
            label,
            user,
            collection: 'contacts/contacts',
            record_id,
        }))
        for (let start = 0; start < rows.length; start += 100) {
            const ops: WriteOp[] = rows
                .slice(start, start + 100)
                .map(row => ({ op: 'insert', collection: 'core/label_assignments', row }))
            await db?.connection.write(ops)
        }
    }
    await assign(Array.from({ length: 960 }, () => newId()))
    const page = Array.from({ length: 190 }, () => newId())
    await assign(page)

    const chips = createLiveQueryCollection({
        query: q => labelsOfPage(q, assignments, user, page),
    })
    const found = await chips.toArrayWhenReady()

    expect(found.map(row => row.record_id).sort()).toEqual([...page].sort())
})
