// A list with more contacts than one page. The seed makes a user of its own for it: the web app makes no 220 contacts
// in a reasonable time
import type { WebSocketRoute } from '@playwright/test'
import {
    clickSidebarItem,
    expect,
    expectTouchSize,
    loginAs,
    navigateToPackage,
    PHONE,
    TEST_COLLABORATOR_PASSWORD,
    test,
} from '@tinycld/core/e2e-helpers'
import { PAGED, pagedName } from '../shared/seed-data'
import { heading, row, rows, searchBox, sidebarItem, wheelToRow } from './helpers'

test.use({ seedEnv: 'test-contacts-pages' })

type Page = Parameters<typeof loginAs>[0]

const first = pagedName(1)
const last = pagedName(PAGED.count)
const all = `Contacts (${PAGED.count})`

// Each seeded user of core has the same password, and this one too
async function openPaged(page: Page, options?: Parameters<typeof loginAs>[3]) {
    await loginAs(page, PAGED.email, TEST_COLLABORATOR_PASSWORD, options)
    await navigateToPackage(page, 'contacts')
    await expect(row(page, first)).toBeVisible()
}

/** The element that scrolls the list. */
function scrollBox(page: Page) {
    return rows(page)
        .first()
        .evaluateHandle(node => {
            let box = node.parentElement
            while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) {
                box = box.parentElement
            }
            if (!box) throw new Error('the list does not scroll')
            return box
        })
}

/** Scrolls from code: a person cannot scroll behind a dialog, but the rows can move also without a scroll. */
async function scrollToTop(page: Page) {
    const box = await scrollBox(page)
    await box.evaluate(node => node.scrollTo(0, 0))
    await expect(row(page, first)).toBeInViewport()
    // The row of the last contact is gone, so its place in the list now shows another one
    await expect(row(page, last)).toHaveCount(0)
}

// A list that mounts a row for each contact runs a phone out of memory in a long list
test('a long scroll draws no new row for each contact', async ({ page }) => {
    await openPaged(page)
    const box = await scrollBox(page)
    const drawn = await box.evaluate(async (node, count) => {
        const nodes = new Set<Element>()
        const contacts = new Set<string | null>()
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
        // The frames at the end of the list with no change, after which no page is left to come
        let still = 0
        let height = 0
        while (contacts.size < count && still < 300) {
            const seen = contacts.size
            for (const shown of document.querySelectorAll('[data-testid^="contact-row-"]')) {
                nodes.add(shown)
                contacts.add(shown.getAttribute('data-testid'))
            }
            const isAtEnd = node.scrollTop + node.clientHeight >= node.scrollHeight - 1
            const isSame = contacts.size === seen && node.scrollHeight === height
            still = isAtEnd && isSame ? still + 1 : 0
            height = node.scrollHeight
            node.scrollTop += 200
            await frame()
            await frame()
        }
        return { rows: nodes.size, contacts: contacts.size }
    }, PAGED.count)
    test.info().annotations.push({ type: 'row elements', description: `${drawn.rows}` })
    expect(drawn.contacts).toBe(PAGED.count)
    expect(drawn.rows).toBeLessThan(PAGED.count / 2)
})

/** The row of a contact that holds the keyboard focus, or null. */
const focusedRow = (page: Page) =>
    page.evaluate(
        () =>
            document.activeElement
                ?.closest('[data-testid^="contact-row-"]')
                ?.getAttribute('data-testid') ?? null
    )

/** Scrolls down from code, with no move of the focus, until the row of the first contact shows another one. */
async function scrollAway(page: Page) {
    const box = await scrollBox(page)
    await expect(async () => {
        await box.evaluate(node => node.scrollBy(0, 400))
        await expect(row(page, first)).toHaveCount(0, { timeout: 250 })
    }).toPass()
}

// The list uses a row again for another contact: a control that keeps the focus would write to that one
test('a key press after the focused row scrolled away changes no other contact', async ({
    page,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await openPaged(page, { startAt: server.url })
    const control = (name: string) => row(page, first).getByLabel(name, { exact: true })
    await row(page, first).hover()
    await control('Star').focus()
    await page.keyboard.press('Enter')
    await expect(sidebarItem(page, 'Favorites', 2)).toBeVisible()

    await scrollAway(page)
    expect.soft(await focusedRow(page)).toBeNull()
    await page.keyboard.press('Enter')

    // This write comes after a stray one, so the count shows both
    await scrollToTop(page)
    await row(page, first).hover()
    await control('Unstar').click()
    await expect(control('Star')).toHaveCount(1)
    await expect(sidebarItem(page, 'Favorites', 1)).toBeVisible()
})

test('a closed dialog gives the focus to no row of another contact', async ({ page }) => {
    await openPaged(page)
    await wheelToRow(page, last)
    await row(page, last).hover()
    await row(page, last).getByLabel('Delete', { exact: true }).click()
    const confirm = page.getByRole('dialog', { name: `Delete "${last}"?`, exact: true })
    await expect(confirm).toBeVisible()
    await scrollToTop(page)
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(confirm).toHaveCount(0)

    // The dialog gives the focus back in a frame that it asks for at its close, so a frame that is asked for now is later
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await expect.poll(() => focusedRow(page)).toBeNull()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the star of a row far down stars that contact', async ({ page, startSecondServer }) => {
    const server = await startSecondServer()
    await openPaged(page, { startAt: server.url })
    await wheelToRow(page, last)
    await row(page, last).hover()
    await row(page, last).getByLabel('Star', { exact: true }).click()
    await expect(sidebarItem(page, 'Favorites', 2)).toBeVisible()

    await clickSidebarItem(page, 'Favorites')
    await expect(heading(page, 'Favorites (2)')).toBeVisible()
    await expect(row(page, last)).toBeVisible()
    await expect(row(page, pagedName(PAGED.favorite))).toBeVisible()
})

test('a dialog of a row deletes its own contact, also after the row is gone', async ({
    page,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await openPaged(page, { startAt: server.url })
    await wheelToRow(page, last)
    const confirm = page.getByRole('dialog', { name: `Delete "${last}"?`, exact: true })
    const askToDelete = async () => {
        await row(page, last).hover()
        await row(page, last).getByLabel('Delete', { exact: true }).click()
        await expect(confirm).toBeVisible()
    }

    await askToDelete()
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(confirm).toHaveCount(0)
    await expect(row(page, last)).toHaveCount(1)

    await askToDelete()
    await scrollToTop(page)
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(heading(page, `Contacts (${PAGED.count - 1})`)).toBeVisible()

    await clickSidebarItem(page, 'Deleted')
    await expect(heading(page, 'Deleted (1)')).toBeVisible()
    await expect(row(page, last)).toBeVisible()
})

test.describe('on a phone', () => {
    test.use({ viewport: PHONE, hasTouch: true })

    test('the ⋯ menu of a row stays with its contact, also after the row is gone', async ({
        page,
        startSecondServer,
    }) => {
        const server = await startSecondServer()
        await openPaged(page, { startAt: server.url })
        await wheelToRow(page, last)
        await row(page, last).getByRole('button', { name: 'More actions' }).click()
        const item = page.getByRole('menuitem', { name: 'Delete' })
        await expect(item).toBeVisible()
        await scrollToTop(page)
        await item.click()

        const confirm = page.getByRole('dialog', { name: `Delete "${last}"?`, exact: true })
        const button = (name: string) => confirm.getByRole('button', { name, exact: true })
        await expectTouchSize(button('Cancel'))
        await expectTouchSize(button('Delete'))
        await button('Delete').click()
        await expect(heading(page, `Contacts (${PAGED.count - 1})`)).toBeVisible()
        await searchBox(page).fill(last)
        await expect(page.getByText('No contacts match your search.')).toBeVisible()
    })
})

/** The limits of the ordered reads of contacts that the page asks the server for. */
function listReads(page: Page) {
    const limits: (number | undefined)[] = []
    page.on('websocket', socket => {
        socket.on('framesent', ({ payload }) => {
            const frame = JSON.parse(String(payload))
            const isList = frame.t === 'sub' && frame.collection === 'contacts/contacts'
            if (isList && frame.orderBy) limits.push(frame.limit)
        })
    })
    return limits
}

test('the list asks for one page, and a scroll brings the rest', async ({ page }) => {
    const limits = listReads(page)
    await openPaged(page)
    await expect(heading(page, all)).toBeVisible()
    await expect(sidebarItem(page, 'Contacts', PAGED.count)).toBeVisible()
    // One page and one row more, which tells that there is a next page
    expect(limits).toEqual([191])

    await wheelToRow(page, last)
    expect(limits.length).toBeGreaterThan(1)
    for (const limit of limits) expect(limit).toBeLessThanOrEqual(191)
})

test('a favorite and a label find a contact that is not in the first page', async ({ page }) => {
    await openPaged(page)
    await clickSidebarItem(page, 'Favorites')
    await expect(heading(page, 'Favorites (1)')).toBeVisible()
    await expect(row(page, pagedName(PAGED.favorite))).toBeVisible()

    await clickSidebarItem(page, PAGED.label.name)
    await expect(heading(page, `${PAGED.label.name} (1)`)).toBeVisible()
    await expect(row(page, pagedName(PAGED.labelled))).toBeVisible()
})

test('a search with more results than it shows says so', async ({ page }) => {
    await openPaged(page)
    const notice = page.getByText(
        'Showing the first 200 results. Type more to narrow the search.',
        { exact: true }
    )
    await searchBox(page).fill('Paged')
    await expect(notice).toBeVisible()
    await expect(heading(page, 'Contacts (200)')).toBeVisible()

    await searchBox(page).fill(last)
    await expect(heading(page, 'Contacts (1)')).toBeVisible()
    await expect(row(page, last)).toBeVisible()
    await expect(notice).toHaveCount(0)
})

test('one letter does not narrow a list that is not all on the device', async ({ page }) => {
    await openPaged(page)
    await searchBox(page).fill('q')
    await expect(
        page.getByText('Type at least 2 characters to search.', { exact: true })
    ).toBeVisible()
    await expect(heading(page, all)).toBeVisible()
})

/**
 * While `isRefused` is true, the server refuses each new read of contacts after the first `passed` ones, as it does when
 * the connection has no more subscriptions. A refused page also makes the client ask for all rows at once.
 */
async function refuseNextReads(page: Page, { passed = 1 } = {}) {
    const state = { isRefused: true, reads: 0 }
    await page.routeWebSocket(/./, socket => {
        const server = socket.connectToServer()
        socket.onMessage(message => {
            const frame = JSON.parse(String(message))
            const isRead = frame.t === 'sub' && frame.collection === 'contacts/contacts'
            if (isRead) state.reads += 1
            if (!isRead || !state.isRefused || state.reads <= passed) return server.send(message)
            // The answer of a connection that has no more subscriptions, the end of a very long list
            const code = 'too_many_subscriptions'
            socket.send(JSON.stringify({ t: 'error', id: frame.id, code, message: code }))
        })
    })
    return state
}

test('a next page that the server refuses says so, and the rows stay', async ({ page }) => {
    const server = await refuseNextReads(page)
    await openPaged(page)
    const failure = page.getByText(
        'More contacts did not load. If this does not help, reload the page.',
        { exact: true }
    )
    await rows(page).first().hover()
    await expect(async () => {
        await page.mouse.wheel(0, 4000)
        await expect(failure).toBeInViewport({ timeout: 250 })
    }).toPass()
    await expect(rows(page).first()).toBeVisible()
    await expect(page.getByText('Your contacts did not load.')).toHaveCount(0)

    // Only the button asks again: the end of the list, reached once more, sends no read
    await page.mouse.wheel(0, -4000)
    await expect(failure).not.toBeInViewport()
    await expect(async () => {
        await page.mouse.wheel(0, 4000)
        await expect(failure).toBeInViewport({ timeout: 250 })
    }).toPass()
    // The first page, the refused one, and the read of all rows that follows it
    expect(server.reads).toBe(3)

    // After "Try again", the rows come back by the loader's read of all 220 rows, not by a page read.
    // Above 10,000 rows the server refuses that read: G233.
    server.isRefused = false
    await page.getByRole('button', { name: 'Try again', exact: true }).click()
    await wheelToRow(page, last)
})

/** Takes the server away from the page and gives it back: its connection, new ones, and each request. */
async function serverSwitch(page: Page) {
    const sockets = new Set<WebSocketRoute>()
    let isAway = false
    await page.routeWebSocket('**/ws', socket => {
        if (isAway) {
            void socket.close()
            return
        }
        socket.connectToServer()
        sockets.add(socket)
    })
    await page.route('**/*', route => (isAway ? route.abort() : route.continue()))
    return {
        async takeAway() {
            isAway = true
            await Promise.all([...sockets].map(socket => socket.close()))
            sockets.clear()
        },
        giveBack() {
            isAway = false
        },
    }
}

// No error comes for a next page that is asked while the server is away, so the end of the list says that it waits
test('the end of the list says that a next page waits for the server', async ({ page }) => {
    const server = await serverSwitch(page)
    // The app waits longer between its tries at each failure, and the test does not
    await page.clock.install()
    await openPaged(page)
    await expect(heading(page, all)).toBeVisible()
    await server.takeAway()

    const waiting = page.getByText('Waiting for the server. The next items come when it is back.', {
        exact: true,
    })
    await rows(page).first().hover()
    // Each step puts the clock past the next try of the app, at most 30 s
    await expect(async () => {
        await page.mouse.wheel(0, 4000)
        await page.clock.fastForward(30_000)
        await expect(waiting).toBeInViewport({ timeout: 500 })
    }).toPass()
    await expect(page.getByText('Try again', { exact: true })).toHaveCount(0)
    await expect(row(page, last)).toHaveCount(0)

    server.giveBack()
    await expect(async () => {
        await page.clock.fastForward(30_000)
        await expect(waiting).toHaveCount(0, { timeout: 500 })
    }).toPass()
    await wheelToRow(page, last)
})

test('a first load that fails says so, and "Try again" loads the list', async ({ page }) => {
    const server = await refuseNextReads(page, { passed: 0 })
    await loginAs(page, PAGED.email, TEST_COLLABORATOR_PASSWORD)
    await navigateToPackage(page, 'contacts')
    const failure = page.getByText(
        'Your contacts did not load. If this does not help, reload the page.',
        { exact: true }
    )
    await expect(failure).toBeVisible()
    await expect(rows(page)).toHaveCount(0)

    server.isRefused = false
    await page.getByRole('button', { name: 'Try again', exact: true }).click()
    await expect(row(page, first)).toBeVisible()
    await expect(failure).toHaveCount(0)
})

test('j moves the list with the chosen row', async ({ page }) => {
    await openPaged(page)
    await expect(heading(page, all)).toBeVisible()
    await searchBox(page).blur()
    for (let press = 0; press < 30; press += 1) await page.keyboard.press('j')
    const chosen = row(page, pagedName(30))
    await expect(chosen).toHaveAttribute('aria-current', 'true')
    await expect(chosen).toBeInViewport()
})
