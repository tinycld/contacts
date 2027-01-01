// A list with more contacts than one page. The seed makes a user of its own for it: the web app makes no 220 contacts
// in a reasonable time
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

/** Scrolls from code: a person cannot scroll behind a dialog, but the rows can move also without a scroll. */
async function scrollToTop(page: Page) {
    await rows(page)
        .first()
        .evaluate(node => {
            let box = node.parentElement
            while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) {
                box = box.parentElement
            }
            box?.scrollTo(0, 0)
        })
    await expect(row(page, first)).toBeInViewport()
    // The row of the last contact is gone, so its place in the list now shows another one
    await expect(row(page, last)).toHaveCount(0)
}

// A list that mounts a row for each contact runs a phone out of memory in a long list
test('a long scroll draws no new row for each contact', async ({ page }) => {
    await openPaged(page)
    const drawn = await rows(page)
        .first()
        .evaluate(async (node, count) => {
            let box = node.parentElement
            while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) {
                box = box.parentElement
            }
            if (!box) throw new Error('the list does not scroll')
            const nodes = new Set<Element>()
            const contacts = new Set<string | null>()
            const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
            while (contacts.size < count) {
                for (const shown of document.querySelectorAll('[data-testid^="contact-row-"]')) {
                    nodes.add(shown)
                    contacts.add(shown.getAttribute('data-testid'))
                }
                box.scrollTop += 200
                await frame()
                await frame()
            }
            return nodes.size
        }, PAGED.count)
    test.info().annotations.push({ type: 'row elements', description: `${drawn}` })
    expect(drawn).toBeLessThan(PAGED.count / 2)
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
