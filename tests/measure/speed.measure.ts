// The speed of contacts with 5,000 contacts, on the built web app and a local test server. Each measure is the middle
// of 20 runs. Only the search has a target: the other numbers depend on the machine.
import { loadavg } from 'node:os'
import { expect, login, TEST_USER_EMAIL, type TestServer, test } from '@tinycld/core/e2e-helpers'
import { MANY, manyContact } from '../../shared/seed-data'

const RUNS = 20
const SEARCH_TARGET_MS = 200
const REPORT_CARDS = 100

test.use({ seedEnv: 'test-many-contacts', watchesFreezes: false })

type Page = Parameters<typeof login>[0]

const times = new Map<string, number[]>()

function keep(name: string, ms: number) {
    times.set(name, [...(times.get(name) ?? []), ms])
}

function middleOf(values: number[]) {
    const sorted = values.toSorted((a, b) => a - b)
    const half = sorted.length / 2
    const lower = sorted[Math.ceil(half) - 1] ?? Number.NaN
    const upper = sorted[Math.floor(half)] ?? Number.NaN
    return (lower + upper) / 2
}

test.afterAll(() => {
    const lines = [...times].map(([name, values]) => {
        const [min, middle, max] = [Math.min(...values), middleOf(values), Math.max(...values)]
        return `| ${name} | ${values.length} | ${min.toFixed(1)} | ${middle.toFixed(1)} | ${max.toFixed(1)} |`
    })
    console.log(
        [
            '| Measure, ms | Runs | Min | Middle | Max |',
            '|---|---|---|---|---|',
            ...lines,
            `Load: ${loadavg()
                .map(load => load.toFixed(1))
                .join(' ')}`,
        ].join('\n')
    )
})

const contactRows = '[data-testid^="contact-row-"]'

// The page measures itself, so that no time of the test runner is in a number. `mark` starts at the next `event`, and
// ends at the first paint in which each shown row has each of `words`. It gives the time from the event, and from the
// socket frame that asks for `words`
async function mark(page: Page, event: 'click' | 'input', words: readonly string[]) {
    await page.evaluate(
        ({ event, words, selector }) => {
            const measured = window as unknown as { measured: Promise<[number, number]> }
            measured.measured = new Promise(resolve => {
                let start: number | undefined
                let sent: number | undefined
                const send = WebSocket.prototype.send
                const text = words.join(' ')
                // The frame of the search: before it, the app only waits
                WebSocket.prototype.send = function (data) {
                    if (text !== '' && typeof data === 'string' && data.includes(text)) {
                        sent ??= performance.now()
                    }
                    send.call(this, data)
                }
                const isShown = () => {
                    const rows = [...document.querySelectorAll(selector)]
                    return (
                        rows.length > 0 &&
                        rows.every(row => words.every(word => row.textContent?.includes(word)))
                    )
                }
                const observer = new MutationObserver(() => {
                    if (start === undefined || !isShown()) return
                    observer.disconnect()
                    const from = start
                    requestAnimationFrame(() => {
                        WebSocket.prototype.send = send
                        const end = performance.now()
                        resolve([end - from, end - (sent ?? Number.NaN)])
                    })
                })
                document.addEventListener(
                    event,
                    () => {
                        start = performance.now()
                    },
                    { capture: true, once: true }
                )
                observer.observe(document.body, {
                    childList: true,
                    subtree: true,
                    characterData: true,
                })
            })
        },
        { event, words, selector: contactRows }
    )
}

const measured = (page: Page) =>
    page.evaluate(() => (window as unknown as { measured: Promise<[number, number]> }).measured)

for (let run = 1; run <= RUNS; run += 1) {
    // A new browser context for each run, so the list is not on the device
    test(`first list, run ${run}`, async ({ page }) => {
        await login(page)
        await mark(page, 'click', [])
        await page.getByTestId('nav-contacts').click()
        const [ms] = await measured(page)
        keep('first list: click to first rows', ms)
    })
}

for (let run = 1; run <= RUNS; run += 1) {
    test(`search, run ${run}`, async ({ page }) => {
        await login(page)
        await page.getByTestId('nav-contacts').click()
        await expect(page.locator(contactRows).first()).toBeVisible()
        // Another contact in each run, spread over the whole book
        const { first_name, last_name } = manyContact((run * MANY.count) / RUNS - 7)
        const box = page.getByRole('textbox', { name: 'Search contacts', exact: true })
        await mark(page, 'input', [first_name, last_name])
        await box.fill(`${first_name} ${last_name}`)
        const [ms, afterSend] = await measured(page)
        expect(afterSend).toBeGreaterThan(0)
        keep('search: text typed to results', ms)
        keep('search: request sent to results', afterSend)
    })
}

/** The `authorization` header of a phone of the test user, with an app password, and the path of its address book. */
async function phoneOf(server: TestServer) {
    const user = await server.signInAs(TEST_USER_EMAIL)
    const made = await user.fetch('/api/auth/app-passwords', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Measure', scopes: ['dav'] }),
    })
    expect(made.status).toBeLessThan(300)
    const { password } = (await made.json()) as { password: string }
    const basic = `Basic ${Buffer.from(`${TEST_USER_EMAIL}:${password}`).toString('base64')}`

    const dav = async (
        method: string,
        path: string,
        headers: Record<string, string>,
        body?: string
    ) => {
        const answer = await server.fetch(path, {
            method,
            headers: { authorization: basic, ...headers },
            body,
        })
        return { status: answer.status, text: await answer.text() }
    }
    const list = await dav('PROPFIND', `/dav/card/${user.id}/`, { depth: '1' })
    const book = /<D:href>([^<]+\/contacts\/[^<]+\/)<\/D:href>/.exec(list.text)?.[1]
    if (book === undefined) throw new Error(`no address book in ${list.text}`)
    return { dav, book }
}

const NS = 'xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:carddav"'

const cardOf = (uid: string, run: number) =>
    [
        'BEGIN:VCARD',
        'VERSION:4.0',
        `UID:${uid}`,
        `FN:Measure Card ${run}`,
        `N:Card ${run};Measure;;;`,
        `EMAIL:measure${run}@example.com`,
        'TEL:+1 555 0100',
        'ORG:Measure',
        'END:VCARD',
        '',
    ].join('\r\n')

test('CardDAV PUT of a new card', async ({ server }) => {
    const { dav, book } = await phoneOf(server)
    for (let run = 1; run <= RUNS; run += 1) {
        const uid = `urn:uuid:${crypto.randomUUID()}`
        const path = `${book}measure-${run}.vcf`
        const start = performance.now()
        const answer = await dav('PUT', path, { 'content-type': 'text/vcard' }, cardOf(uid, run))
        keep('CardDAV PUT, one card', performance.now() - start)
        expect(answer.status, answer.text).toBe(201)
    }
})

test(`CardDAV multiget of ${REPORT_CARDS} cards`, async ({ server }) => {
    const { dav, book } = await phoneOf(server)
    const xml = { 'content-type': 'application/xml' }
    const listStart = performance.now()
    const list = await dav('PROPFIND', book, { depth: '1' })
    const listMs = performance.now() - listStart
    expect(list.status, list.text.slice(0, 500)).toBe(207)
    const hrefs = [...list.text.matchAll(/<D:href>([^<]+\.vcf)<\/D:href>/g)].map(f => f[1] ?? '')
    expect(hrefs.length).toBeGreaterThanOrEqual(MANY.count)
    console.log(`PROPFIND of the book: ${hrefs.length} cards in ${listMs.toFixed(0)} ms, one run`)

    for (let run = 0; run < RUNS; run += 1) {
        const wanted = hrefs.slice(run * REPORT_CARDS, (run + 1) * REPORT_CARDS)
        const body = `<C:addressbook-multiget ${NS}><D:prop><D:getetag/><C:address-data/></D:prop>${wanted
            .map(href => `<D:href>${href}</D:href>`)
            .join('')}</C:addressbook-multiget>`
        const start = performance.now()
        const answer = await dav('REPORT', book, xml, body)
        keep(`CardDAV multiget, ${REPORT_CARDS} cards`, performance.now() - start)
        expect(answer.status, answer.text.slice(0, 500)).toBe(207)
        expect(answer.text.split('BEGIN:VCARD').length - 1).toBe(REPORT_CARDS)
    }
})

// Last, so that a missed target stops no other measure
test(`the middle search is below ${SEARCH_TARGET_MS} ms`, () => {
    const values = times.get('search: text typed to results') ?? []
    expect(values).toHaveLength(RUNS)
    expect(middleOf(values)).toBeLessThan(SEARCH_TARGET_MS)
})
