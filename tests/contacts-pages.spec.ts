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
import { CROWDED, PAGED, pagedName } from '../shared/seed-data'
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

interface Read {
    limit?: number
    where: string
}

const isAssignmentRead = (frame: { t: string; collection?: string }) =>
    frame.t === 'sub' && frame.collection === 'core/label_assignments'

/** The reads of label assignments that the page asks the server for, without the counts. */
function assignmentReads(page: Page) {
    const reads: Read[] = []
    page.on('websocket', socket => {
        socket.on('framesent', ({ payload }) => {
            const frame = JSON.parse(String(payload))
            if (isAssignmentRead(frame)) {
                reads.push({ limit: frame.limit, where: JSON.stringify(frame.where) })
            }
        })
    })
    return reads
}

/** A read of the chips of one page names the contacts of the page. */
const isChipRead = (read: Read) => read.limit === undefined && read.where.includes('record_id')

/** The chips of the row of a contact of `CROWDED`: both of its labels. */
async function expectChips(page: Page, name: string) {
    for (const label of [CROWDED.label.name, CROWDED.second.name]) {
        await expect(row(page, name).getByRole('img', { name: new RegExp(label) })).toBeVisible()
    }
}

test('a label with more contacts than its view shows says so', async ({ page }) => {
    const reads = assignmentReads(page)
    await loginAs(page, CROWDED.email, TEST_COLLABORATOR_PASSWORD)
    await navigateToPackage(page, 'contacts')
    await expect(heading(page, `Contacts (${CROWDED.count})`)).toBeVisible()
    await clickSidebarItem(page, CROWDED.label.name)

    const notice = page.getByText(
        'This label has more contacts than the list can show. The list shows 950 of them. The search here finds only these.',
        { exact: true }
    )
    await expect(heading(page, `${CROWDED.label.name} (950)`)).toBeVisible()
    await expect(notice).toBeVisible()
    await expect(rows(page).first()).toBeVisible()
    const shown = await rows(page)
        .first()
        .getByText(/^Crowd\d+$/)
        .innerText()
    await expectChips(page, shown)
    await expect(page.getByText('Your contacts did not load.')).toHaveCount(0)
    await expect(page.getByText('Labels did not load.')).toHaveCount(0)

    // A search with no match among the rows says also that rows are left out
    await searchBox(page).fill('nobody')
    await expect(page.getByText('No contacts match your search.')).toBeVisible()
    await expect(notice).toBeVisible()

    // No read takes all assignments: one has a limit, or it names its contacts
    expect(reads.filter(isChipRead).length).toBeGreaterThan(0)
    for (const read of reads) {
        expect(isChipRead(read) || (read.limit ?? Infinity) <= 951).toBe(true)
    }
})

/** The subscriptions that the page holds now, and the reads of contacts that have no limit. */
function subscriptions(page: Page) {
    const open = new Map<string, Read | null>()
    const unbounded: string[] = []
    page.on('websocket', socket => {
        socket.on('framesent', ({ payload }) => {
            const frame = JSON.parse(String(payload))
            if (frame.t === 'unsub') open.delete(frame.id)
            if (frame.t !== 'sub' && frame.t !== 'agg') return
            const where = JSON.stringify(frame.where) ?? ''
            open.set(frame.id, isAssignmentRead(frame) ? { limit: frame.limit, where } : null)
            const isContacts = frame.t === 'sub' && frame.collection === 'contacts/contacts'
            if (isContacts && !frame.keys && frame.limit === undefined && !frame.until) {
                unbounded.push(JSON.stringify(frame.where))
            }
        })
    })
    return { open, unbounded }
}

test('the list stops at 950 contacts and says so', async ({ page }) => {
    const subs = subscriptions(page)
    await loginAs(page, CROWDED.email, TEST_COLLABORATOR_PASSWORD)
    await navigateToPackage(page, 'contacts')
    const notice = page.getByText('Showing the first 950 contacts. Search to find others.', {
        exact: true,
    })
    await expect(rows(page).first()).toBeVisible()
    await rows(page).first().hover()
    await expect(async () => {
        await page.mouse.wheel(0, 8000)
        await expect(notice).toBeVisible({ timeout: 250 })
    }).toPass()
    await wheelToEnd(page, 'Crowd950')
    // A row of the fifth page, of a person with 1,920 assignments
    await expectChips(page, 'Crowd950')
    await expect(page.getByText('Labels did not load.')).toHaveCount(0)
    // One read for the chips of each of the five pages
    const chipReads = () => [...subs.open.values()].filter(read => read && isChipRead(read))
    await expect.poll(() => chipReads().length).toBe(5)
    // A connection holds at most 100 subscriptions
    expect(subs.open.size).toBeLessThanOrEqual(100)
    test.info().annotations.push({ type: 'subscriptions', description: `${subs.open.size}` })

    // Also the label view reads no contacts without a limit or a list of ids
    await clickSidebarItem(page, CROWDED.label.name)
    await expect(heading(page, `${CROWDED.label.name} (950)`)).toBeVisible()
    expect(subs.unbounded).toEqual([])
    expect(subs.open.size).toBeLessThanOrEqual(100)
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
