// A list with more contacts than one page. The seed makes a user of its own for it: the web app makes no 220 contacts
// in a reasonable time
import {
    clickSidebarItem,
    expect,
    loginAs,
    navigateToPackage,
    TEST_COLLABORATOR_PASSWORD,
    test,
} from '@tinycld/core/e2e-helpers'
import { PAGED, pagedName } from '../shared/seed-data'
import { heading, row, rows, searchBox, sidebarItem } from './helpers'

test.use({ seedEnv: 'test-contacts-pages' })

type Page = Parameters<typeof loginAs>[0]

const first = pagedName(1)
const last = pagedName(PAGED.count)
const all = `Contacts (${PAGED.count})`

// Each seeded user of core has the same password, and this one too
async function openPaged(page: Page) {
    await loginAs(page, PAGED.email, TEST_COLLABORATOR_PASSWORD)
    await navigateToPackage(page, 'contacts')
    await expect(row(page, first)).toBeVisible()
}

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

const wheelToEnd = async (page: Page, name: string) => {
    await rows(page).first().hover()
    await expect(async () => {
        await page.mouse.wheel(0, 4000)
        await expect(row(page, name)).toBeInViewport({ timeout: 250 })
    }).toPass()
}

test('the list asks for one page, and a scroll brings the rest', async ({ page }) => {
    const limits = listReads(page)
    await openPaged(page)
    await expect(heading(page, all)).toBeVisible()
    await expect(sidebarItem(page, 'Contacts', PAGED.count)).toBeVisible()
    // One page and one row more, which tells that there is a next page
    expect(limits).toEqual([191])

    await wheelToEnd(page, last)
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

test('j moves the list with the chosen row', async ({ page }) => {
    await openPaged(page)
    await expect(heading(page, all)).toBeVisible()
    await searchBox(page).blur()
    for (let press = 0; press < 30; press += 1) await page.keyboard.press('j')
    const chosen = row(page, pagedName(30))
    await expect(chosen).toHaveAttribute('aria-current', 'true')
    await expect(chosen).toBeInViewport()
})
