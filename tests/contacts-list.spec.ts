import {
    clickSidebarItem,
    expect,
    navigateToPackage,
    PHONE,
    signInAsCollaborator,
    test,
} from '@tinycld/core/e2e-helpers'
import {
    heading,
    openContacts,
    row,
    rows,
    searchBox,
    sidebar,
    sidebarItem,
    wheelToRow,
} from './helpers'

// A page that ends on an empty sort field reads every row, unless the empty ones are last (G194). It writes, so it has
// its own server
test('a contact with no first name is at the end of the list', async ({
    page,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await openContacts(page, { startAt: server.url })
    await sidebar(page).getByText('+ Create contact', { exact: true }).click()
    await page.getByRole('textbox', { name: 'Last name', exact: true }).fill('Nameless')
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(heading(page, 'Contacts (20)')).toBeVisible()

    await wheelToRow(page, 'Nameless')
    const before = await row(page, 'Victor').or(row(page, 'Tina Park')).first().boundingBox()
    const nameless = await row(page, 'Nameless').boundingBox()
    expect(nameless?.y).toBeGreaterThan(before?.y ?? Number.POSITIVE_INFINITY)
})

test('the seeded contacts are in the list', async ({ page }) => {
    await openContacts(page)
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
    for (const name of ['Alice Johnson', 'Bob Smith', 'Carol Williams']) {
        await expect(row(page, name).first()).toBeVisible()
    }
    await expect(sidebarItem(page, 'Contacts', 19)).toBeVisible()
    await expect(sidebarItem(page, 'Favorites', 6)).toBeVisible()
    await expect(sidebarItem(page, 'Deleted', 2)).toBeVisible()
    await expect(sidebarItem(page, 'Work', 6)).toBeVisible()
})

test('the contacts of another person are not in the list', async ({ page }) => {
    await openContacts(page)
    await searchBox(page).fill('Wanda')
    await expect(page.getByText('No contacts match your search.')).toBeVisible()

    // The row is there for its owner
    const other = await signInAsCollaborator(page)
    await navigateToPackage(other.page, 'contacts')
    await expect(row(other.page, 'Wanda Ortiz')).toBeVisible()
    await expect(heading(other.page, 'Contacts (2)')).toBeVisible()
    await other.close()
})

test('clearing the search field restores the full contact list', async ({ page }) => {
    await openContacts(page)
    await searchBox(page).fill('Isabelle')
    await expect(heading(page, 'Contacts (1)')).toBeVisible()
    await expect(row(page, 'Isabelle Nguyen')).toBeVisible()

    // One letter filters the loaded list
    await searchBox(page).fill('q')
    await expect(row(page, 'Quinn Rivera')).toBeVisible()
    await expect(row(page, 'Bob Smith')).toHaveCount(0)

    await searchBox(page).fill('')
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
    await expect(row(page, 'Alice Johnson').first()).toBeVisible()
})

test('one letter finds a word of a job title or of a note', async ({ page }) => {
    await openContacts(page)
    // Only the job title (UX) and the note (user) of Isabelle have a word with this start
    await searchBox(page).fill('u')
    await expect(row(page, 'Quinn Rivera')).toBeVisible()
    await expect(row(page, 'Isabelle Nguyen')).toBeVisible()
})

test('finds a contact by a partial email address that skips a token', async ({ page }) => {
    await openContacts(page)
    await searchBox(page).fill('carol@example.com')
    await expect(row(page, 'carol.w@example.com')).toBeVisible()
    await expect(row(page, 'Bob Smith')).toHaveCount(0)
})

test('a search finds a contact by a start of the email with one letter last', async ({ page }) => {
    await openContacts(page)
    await searchBox(page).fill('alice.j')
    await expect(row(page, 'alice.johnson@example.com')).toBeVisible()
    await expect(heading(page, 'Contacts (1)')).toBeVisible()
    await searchBox(page).fill('alice.z')
    await expect(page.getByText('No contacts match your search.')).toBeVisible()
})

// A name or an email is not a sentence
test('the search box corrects no word and adds no capital', async ({ page }) => {
    await openContacts(page)
    const box = searchBox(page)
    await expect(box).toHaveAttribute('autocapitalize', 'none')
    await expect(box).toHaveAttribute('autocorrect', 'off')
    await expect(box).toHaveAttribute('spellcheck', 'false')
})

test('a search finds a job title', async ({ page }) => {
    await openContacts(page)
    await searchBox(page).fill('Data Scientist')
    await expect(row(page, 'Leo Chen')).toBeVisible()
    await expect(heading(page, 'Contacts (1)')).toBeVisible()
})

test('a search in a label finds only contacts of the label', async ({ page }) => {
    await openContacts(page)
    await clickSidebarItem(page, 'Work')
    await expect(heading(page, 'Work (6)')).toBeVisible()

    await searchBox(page).fill('product man')
    await expect(heading(page, 'Work (1)')).toBeVisible()
    await expect(row(page, 'Alice Johnson')).toBeVisible()

    // Frank is not in the label
    await searchBox(page).fill('Frank')
    await expect(page.getByText('No contacts match your search.')).toBeVisible()
})

test('favorites shows only stars, and a new star comes in', async ({ page, startSecondServer }) => {
    const second = await startSecondServer()
    await openContacts(page, { startAt: second.url })
    await clickSidebarItem(page, 'Favorites')
    await expect(heading(page, 'Favorites (6)')).toBeVisible()
    await expect(row(page, 'David Brown')).toHaveCount(0)

    await clickSidebarItem(page, 'Contacts')
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
    await row(page, 'David Brown').hover()
    await row(page, 'David Brown').getByLabel('Star', { exact: true }).click()
    await expect(sidebarItem(page, 'Favorites', 7)).toBeVisible()

    await clickSidebarItem(page, 'Favorites')
    await expect(heading(page, 'Favorites (7)')).toBeVisible()
    await expect(row(page, 'David Brown')).toBeVisible()
})

test('the order of the list stays after a new load', async ({ page }) => {
    await openContacts(page)
    await expect(rows(page).first()).toContainText('Alice Johnson')
    await page.getByRole('button', { name: 'Sort by Name', exact: true }).click()
    await expect(rows(page).first()).toContainText('Tina Park')

    // full load: the subject is what the app keeps after a new load
    await page.reload()
    await expect(rows(page).first()).toContainText('Tina Park')
})

test('j, k and Enter move to a contact and open it', async ({ page }) => {
    await openContacts(page)
    const home = new URL(page.url()).pathname
    const alice = rows(page).nth(0)
    await expect(alice).toContainText('Alice Johnson')
    const id = (await alice.getAttribute('data-testid'))?.replace('contact-row-', '')

    await page.keyboard.press('j')
    await expect(alice).toHaveAttribute('aria-current', 'true')
    await page.keyboard.press('j')
    await expect(rows(page).nth(1)).toHaveAttribute('aria-current', 'true')
    await page.keyboard.press('k')
    await expect(alice).toHaveAttribute('aria-current', 'true')
    await page.keyboard.press('Enter')
    // the address is the subject: the page of one contact comes later
    await expect(page).toHaveURL(new RegExp(`${home}/${id}$`))
})

test('c opens the page of a new contact', async ({ page }) => {
    await openContacts(page)
    const home = new URL(page.url()).pathname
    await page.keyboard.press('c')
    // the address is the subject: the page of a new contact comes later
    await expect(page).toHaveURL(new RegExp(`${home}/new$`))
})

// Only a narrow window or a finger has the ⋯ button of a row
test('a menu that a wider window takes away does not open again', async ({ page }) => {
    await openContacts(page)
    const wide = page.viewportSize() ?? { width: 1280, height: 720 }
    const more = rows(page).first().getByRole('button', { name: 'More actions' })
    const edit = page.getByRole('menuitem', { name: 'Edit' })
    await page.setViewportSize(PHONE)
    await more.click()
    await expect(edit).toBeVisible()

    await page.setViewportSize(wide)
    await expect(more).toHaveCount(0)
    await expect(edit).toHaveCount(0)
    await page.setViewportSize(PHONE)
    await expect(more).toBeVisible()
    await expect(edit).toHaveCount(0)
})

// A finger in a wide window: the menu is beside its row, and the button of the row stays free
test.describe('with a finger in a wide window', () => {
    test.use({ hasTouch: true, viewport: { width: 1280, height: 600 } })

    const edit = (page: Parameters<typeof openContacts>[0]) =>
        page.getByRole('menuitem', { name: 'Edit' })

    test('a second press on ⋯ closes the menu of the row', async ({ page }) => {
        await openContacts(page)
        const more = rows(page).first().getByRole('button', { name: 'More actions' })
        await more.click()
        await expect(edit(page)).toBeVisible()
        await more.click()
        await expect(edit(page)).toHaveCount(0)
        await more.click()
        await expect(edit(page)).toBeVisible()
    })

    test('a scroll of the list closes the menu of a row', async ({ page }) => {
        await openContacts(page)
        const alice = rows(page).first()
        await alice.getByRole('button', { name: 'More actions' }).click()
        await expect(edit(page)).toBeVisible()
        // The menu does not take its row with it
        await rows(page).nth(5).hover()
        await page.mouse.wheel(0, 300)
        await expect(edit(page)).toHaveCount(0)
        // The popover gives the focus back in a frame that it asks for at its close, so this frame is later
        await page.evaluate(() => new Promise(requestAnimationFrame))
        // A focus on the button of the first row would take the list back to it
        await expect(alice).not.toBeInViewport()
    })
})
