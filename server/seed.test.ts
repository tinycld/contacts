import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, test } from 'vitest'

const app = resolve(import.meta.dirname, '../../..')
const binary = process.env.FERROBASE_BIN ?? resolve(app, '../ferrobase/ferrobase')

let data: string

beforeEach(() => {
    data = mkdtempSync(join(tmpdir(), 'contacts-seed-'))
})

afterEach(() => {
    rmSync(data, { recursive: true, force: true })
})

function seed(database: string, env: string) {
    const args = ['seed', '--env', env, '--data', join(data, database), '--app', app]
    const { status, stderr } = spawnSync(binary, args, {
        encoding: 'utf8',
        env: { ...process.env, FERROBASE_HTTP_PUBLIC_URL: 'http://127.0.0.1' },
    })
    expect(status, `${env}: ${stderr}`).toBe(0)
}

function contactsOf(database: string) {
    const file = new DatabaseSync(join(data, database, 'db/data.sqlite'), { readOnly: true })
    try {
        return file
            .prepare('SELECT id, uid, first_name, deleted_at FROM contacts_contacts ORDER BY id')
            .all()
    } finally {
        file.close()
    }
}

test('a second run, and a run of another environment, give the contacts of that run', () => {
    seed('fresh', 'test')
    for (const env of ['dev', 'dev', 'test', 'test']) seed('used', env)
    expect(contactsOf('used')).toEqual(contactsOf('fresh'))
})
