#!/usr/bin/env -S pnpm exec tsx
/**
 * Contacts server API smoke test
 *
 * Authenticates against PocketBase as a regular user and exercises the
 * CardDAV endpoints contributed by the contacts package. Needs a running
 * server with the contacts package installed (e.g. `pnpm run dev` in the
 * app shell, whose Go server lives at `tinycld/server/`). `--url`,
 * `--username` and `--password` fall back to SMOKE_TEST_ADDRESS,
 * SMOKE_TEST_USER and SMOKE_TEST_PW.
 *
 * Usage (from the workspace root):
 *   pnpm exec tsx contacts/scripts/test-server-api.ts \
 *     --url http://127.0.0.1:7091 \
 *     --username tester \
 *     --password TestUser1234!
 */

import { loadEnv } from '@tinycld/core/lib/load-env'

loadEnv()

interface Config {
    url: string
    username: string
    password: string
}

function parseArgs(): Config {
    const args = process.argv.slice(2)
    const config: Config = {
        url: process.env.SMOKE_TEST_ADDRESS || 'http://127.0.0.1:7090',
        username: process.env.SMOKE_TEST_USER || '',
        password: process.env.SMOKE_TEST_PW || '',
    }

    for (let i = 0; i < args.length; i++) {
        switch (args[i]) {
            case '--url':
                config.url = args[++i]
                break
            case '--username':
                config.username = args[++i]
                break
            case '--password':
                config.password = args[++i]
                break
            case '--help':
                console.log(
                    'Usage: test-server-api.ts --url <server> --username <username> --password <pw>'
                )
                process.exit(0)
        }
    }

    if (!config.username || !config.password) {
        console.error('Missing --username/--password (or SMOKE_TEST_USER/SMOKE_TEST_PW)')
        process.exit(1)
    }

    return config
}

let passed = 0
let failed = 0

function ok(label: string, detail?: string) {
    passed++
    console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ''}`)
}

function fail(label: string, detail: string) {
    failed++
    console.error(`  ✗ ${label} — ${detail}`)
}

interface AuthResult {
    token: string
    userId: string
}

async function authenticate(config: Config): Promise<AuthResult | null> {
    try {
        const url = `${config.url}/api/collections/users/auth-with-password`
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                identity: config.username,
                password: config.password,
            }),
        })
        const data = await res.json()
        if (!res.ok || !data.token) {
            fail('Auth', `status ${res.status}: ${data.message || 'unknown error'}`)
            return null
        }
        ok('POST auth-with-password', `user ${data.record.id}`)
        return { token: data.token, userId: data.record.id }
    } catch (err) {
        fail('Auth', String(err))
        return null
    }
}

async function testCardDAV(config: Config, _auth: AuthResult) {
    const basicAuth = Buffer.from(`${config.username}:${config.password}`).toString('base64')
    const headers = { Authorization: `Basic ${basicAuth}` }
    // The single-org deployment serves one address book per user at a fixed
    // segment — see core/server/carddav/scope.go. The tree mounts at the
    // Source's Prefix (server/register.go); /contacts is an older alias.
    const addressBookPath = '/dav/contacts/u/ab/default/'

    try {
        const res = await fetch(`${config.url}/.well-known/carddav`, {
            method: 'GET',
            headers,
            redirect: 'manual',
        })
        if (res.status === 301 || res.status === 302 || res.status === 200) {
            ok('GET /.well-known/carddav', `${res.status} → ${res.headers.get('location') || 'ok'}`)
        } else {
            fail('GET /.well-known/carddav', `status ${res.status}`)
        }
    } catch (err) {
        fail('GET /.well-known/carddav', String(err))
    }

    try {
        const body = `<?xml version="1.0" encoding="utf-8"?>
<card:addressbook-query xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav">
  <d:prop>
    <d:getetag/>
    <card:address-data/>
  </d:prop>
</card:addressbook-query>`

        const res = await fetch(`${config.url}${addressBookPath}`, {
            method: 'REPORT',
            headers: { ...headers, 'Content-Type': 'application/xml', Depth: '1' },
            body,
        })
        if (res.status === 207) {
            const text = await res.text()
            const contactCount = (text.match(/<[A-Za-z:]*response[^>]*>/g) || []).length
            ok('REPORT address-book-query', `${contactCount} contacts`)
        } else {
            fail('REPORT address-book-query', `status ${res.status}`)
        }
    } catch (err) {
        fail('REPORT address-book-query', String(err))
    }

    const testUID = `test-api-${Date.now()}`
    const vcardPath = `${addressBookPath}${testUID}.vcf`
    try {
        const vcard = [
            'BEGIN:VCARD',
            'VERSION:3.0',
            `UID:${testUID}`,
            'FN:API Test Contact',
            'N:Contact;API Test;;;',
            'EMAIL:apitest@example.com',
            'TEL:555-999-0000',
            'END:VCARD',
        ].join('\r\n')

        const res = await fetch(`${config.url}${vcardPath}`, {
            method: 'PUT',
            headers: { ...headers, 'Content-Type': 'text/vcard' },
            body: vcard,
        })
        if (res.status >= 200 && res.status < 300) {
            ok('PUT contact', `${res.status} created ${testUID}`)
        } else {
            const text = await res.text()
            fail('PUT contact', `status ${res.status}: ${text.slice(0, 200)}`)
        }
    } catch (err) {
        fail('PUT contact', String(err))
    }

    try {
        const res = await fetch(`${config.url}${vcardPath}`, {
            method: 'GET',
            headers,
        })
        if (res.ok) {
            const text = await res.text()
            if (text.includes('API Test Contact')) {
                ok('GET contact', 'vcard content verified')
            } else {
                fail('GET contact', 'vcard content missing expected data')
            }
        } else {
            fail('GET contact', `status ${res.status}`)
        }
    } catch (err) {
        fail('GET contact', String(err))
    }

    try {
        const res = await fetch(`${config.url}${vcardPath}`, {
            method: 'DELETE',
            headers,
        })
        if (res.ok || res.status === 204) {
            ok('DELETE contact', `${res.status}`)
        } else {
            const text = await res.text()
            fail('DELETE contact', `status ${res.status}: ${text.slice(0, 200)}`)
        }
    } catch (err) {
        fail('DELETE contact', String(err))
    }
}

async function main() {
    const config = parseArgs()
    console.log(`Contacts CardDAV smoke test against ${config.url}`)

    const auth = await authenticate(config)
    if (auth) {
        await testCardDAV(config, auth)
    }

    console.log(`${passed} passed, ${failed} failed`)
    if (failed > 0) process.exit(1)
}

main()
