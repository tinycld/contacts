// A second address book and a read-only member come from the seed: the web app makes no book, and the level of a user
// is set in the settings of core
import {
    clickSidebarItem,
    expect,
    findMember,
    login,
    loginAs,
    navigateToPackage,
    openMembers,
    PHONE,
    TEST_COLLABORATOR_EMAIL,
    TEST_COLLABORATOR_PASSWORD,
    test,
} from '@tinycld/core/e2e-helpers'
import { heading, openContacts, openSidebar, row, sidebar } from './helpers'

test.use({ seedEnv: 'test-lists' })

test('a second address book has its own contacts, and it can be deleted', async ({ page }) => {
    await openContacts(page)
    await expect(heading(page, 'Contacts (20)')).toBeVisible()

    await clickSidebarItem(page, 'Family')
    await expect(heading(page, 'Family (1)')).toBeVisible()
    await expect(row(page, 'Yara Stone')).toBeVisible()
    await expect(row(page, 'Alice Johnson')).toHaveCount(0)

    await page.getByRole('button', { name: 'Delete address book', exact: true }).click()
    const confirm = page.getByRole('dialog', { name: 'Delete "Family"?', exact: true })
    await confirm.getByRole('button', { name: 'Delete address book', exact: true }).click()
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
    await expect(sidebar(page).getByText('Family', { exact: true })).toHaveCount(0)
})

// The controls that a row shows on a hover. The test of the writer shows that they are there to find
const HOVER_CONTROLS = ['Star', 'Delete', 'Edit']

type Page = Parameters<typeof loginAs>[0]

async function openAsReader(page: Page) {
    await loginAs(page, TEST_COLLABORATOR_EMAIL, TEST_COLLABORATOR_PASSWORD)
    await navigateToPackage(page, 'contacts')
    await expect(row(page, 'Wanda Ortiz')).toBeVisible()
}

test('a user who can write gets the controls of a row on a hover', async ({ page }) => {
    await openContacts(page)
    await expect(sidebar(page).getByText('+ Create contact', { exact: true })).toBeVisible()
    await row(page, 'David Brown').hover()
    for (const name of HOVER_CONTROLS) {
        await expect(row(page, 'David Brown').getByLabel(name, { exact: true })).toBeVisible()
    }
})

test('a read-only user gets no control that writes', async ({ page }) => {
    await openAsReader(page)
    await expect(sidebar(page).getByText('+ Create contact', { exact: true })).toHaveCount(0)
    await row(page, 'Wanda Ortiz').hover()
    for (const name of HOVER_CONTROLS) {
        await expect(row(page, 'Wanda Ortiz').getByLabel(name, { exact: true })).toHaveCount(0)
    }
})

test('a read-only user reads a contact and cannot change it', async ({ page }) => {
    await openAsReader(page)
    await row(page, 'Wanda Ortiz').click()
    const first = page.getByRole('textbox', { name: 'First name', exact: true })
    await expect(first).toHaveValue('Wanda')
    await expect(first).not.toBeEditable()
    for (const name of ['Save', 'Star', 'Unstar']) {
        await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
    }
    await expect(page.getByRole('checkbox')).toHaveCount(0)
})

// A guest with read-only access has no address book: the server makes it when the access becomes full
test('a user whose access becomes full makes a contact with no reload', async ({
    page,
    browser,
    newMember,
}) => {
    const account = await newMember('guest')
    const saves = watchRecordWrites(page)
    await login(page)
    await openMembers(page)
    await (await findMember(page, account.email)).click()
    const level = (name: string) => page.getByTestId(`package-access-contacts-${name}`)
    await expect(level('default')).toBeChecked()
    await level('readonly').click()
    // The radio shows the new level before the server has it
    await expect.poll(() => saves.count).toBe(1)

    const context = await browser.newContext()
    const person = await context.newPage()
    await loginAs(person, account.email, account.password, { startAt: '/contacts' })
    await expect(heading(person, 'Contacts (0)')).toBeVisible()
    const create = sidebar(person).getByText('+ Create contact', { exact: true })
    await expect(create).toHaveCount(0)

    await level('full').click()
    await create.click()
    await person.getByRole('textbox', { name: 'First name', exact: true }).fill('Nora')
    await person.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(heading(person, 'Contacts (1)')).toBeVisible()
    await context.close()
})

/** The number of writes that the server accepted from the page. Call it before the first of them. */
function watchRecordWrites(page: Page) {
    const saves = { count: 0 }
    const sent = new Set<string>()
    page.on('websocket', socket => {
        socket.on('framesent', ({ payload }) => {
            const { t, id } = JSON.parse(String(payload))
            if (t === 'write') sent.add(id)
        })
        socket.on('framereceived', ({ payload }) => {
            const { t, id, ok } = JSON.parse(String(payload))
            if (t === 'writeResult' && ok && sent.has(id)) saves.count += 1
        })
    })
    return saves
}

test.describe('on a phone', () => {
    test.use({ viewport: PHONE, hasTouch: true })

    test('a read-only user gets no control that writes', async ({ page }) => {
        await openAsReader(page)
        for (const name of ['Star', 'Unstar', 'More actions']) {
            await expect(row(page, 'Wanda Ortiz').getByLabel(name, { exact: true })).toHaveCount(0)
        }
        await openSidebar(page)
        await expect(sidebar(page).getByText('+ Create contact', { exact: true })).toHaveCount(0)
    })
})
