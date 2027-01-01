// A label and a list with more contacts than one window of the server. The seed makes a user of its own for them, in
// an environment of its own: its rows take a while, and no other spec pays for them
import {
    clickSidebarItem,
    expect,
    loginAs,
    navigateToPackage,
    TEST_COLLABORATOR_PASSWORD,
    test,
} from '@tinycld/core/e2e-helpers'
import { CROWDED, crowdName } from '../shared/seed-data'
import { heading, row, rows, searchBox, wheelToRow } from './helpers'

test.use({ seedEnv: 'test-contacts-crowd' })

type Page = Parameters<typeof loginAs>[0]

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

test('the list goes past 950 contacts to its end', async ({ page }) => {
    const subs = subscriptions(page)
    await loginAs(page, CROWDED.email, TEST_COLLABORATOR_PASSWORD)
    await navigateToPackage(page, 'contacts')
    await expect(rows(page).first()).toBeVisible()
    const end = crowdName(CROWDED.count)
    await wheelToRow(page, end)
    // A row of the sixth page, of a person with 2,100 assignments
    await expectChips(page, end)
    await expect(page.getByText('Labels did not load.')).toHaveCount(0)
    // The chips are read only for the pages near the shown rows, so the reads do not grow with the list. At the end of
    // the list, these are the last page and the one before it, of six pages
    const chipReads = () => [...subs.open.values()].filter(read => read && isChipRead(read))
    await expect.poll(() => chipReads().length).toBe(2)
    // A connection holds at most 100 subscriptions
    expect(subs.open.size).toBeLessThanOrEqual(100)
    test.info().annotations.push({ type: 'subscriptions', description: `${subs.open.size}` })

    // Also the label view reads no contacts without a limit or a list of ids
    await clickSidebarItem(page, CROWDED.label.name)
    await expect(heading(page, `${CROWDED.label.name} (950)`)).toBeVisible()
    expect(subs.unbounded).toEqual([])
    expect(subs.open.size).toBeLessThanOrEqual(100)
})
