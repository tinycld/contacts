// Each test writes contacts, so each one has its own server: the specs of a worker share the first one
import { clickSidebarItem, expect, type TestServer, test } from '@tinycld/core/e2e-helpers'
import { heading, openContacts, row, searchBox, sidebar } from './helpers'

type Page = Parameters<typeof openContacts>[0]

const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

const createContact = (page: Page) =>
    sidebar(page).getByText('+ Create contact', { exact: true }).click()

const openOn = async (page: Page, server: TestServer) => {
    await openContacts(page, { startAt: server.url })
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
}

test('a newly created contact shows up in the list', async ({ page, startSecondServer }) => {
    await openOn(page, await startSecondServer())
    await createContact(page)
    await expect(heading(page, 'Create Contact')).toBeVisible()
    await expect(field(page, 'First name')).toBeFocused()

    await field(page, 'First name').fill('Zelda')
    await field(page, 'Last name').fill('Newman')
    await field(page, 'Email').fill('Zelda@Example.com')
    await field(page, 'Notes').press('ControlOrMeta+Enter')

    await expect(heading(page, 'Contacts (20)')).toBeVisible()
    await searchBox(page).fill('Zelda')
    await expect(row(page, 'Zelda Newman')).toContainText('zelda@example.com')
})

test('an empty form shows its error and saves nothing', async ({ page }) => {
    await openContacts(page)
    await createContact(page)
    await field(page, 'Email').fill('only@example.com')
    await button(page, 'Create').click()

    const error = page.getByText('Enter a first name, a last name or a company', { exact: true })
    await expect(error.first()).toBeVisible()
    await expect(heading(page, 'Create Contact')).toBeVisible()
    // A company is enough, so the error of the first name goes away
    await field(page, 'Company').fill('Analytical')
    await expect(error).toHaveCount(0)

    await button(page, 'Back').click()
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
})

test('an edit shows in the list', async ({ page, startSecondServer }) => {
    await openOn(page, await startSecondServer())
    await row(page, 'Bob Smith').click()
    await expect(heading(page, 'Bob Smith')).toBeVisible()

    await field(page, 'Last name').fill('Smithson')
    await field(page, 'Phone').fill('')
    await button(page, 'Save').click()
    await expect(heading(page, 'Bob Smithson')).toBeVisible()

    await button(page, 'Back').click()
    await expect(row(page, 'Bob Smithson')).toBeVisible()
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
})

test('a change from another session shows a note beside the field that the user typed in', async ({
    page,
    browser,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await openOn(page, server)
    await row(page, 'Bob Smith').click()
    await field(page, 'Phone').fill('555-1111')

    const context = await browser.newContext()
    const other = await context.newPage()
    await openOn(other, server)
    await row(other, 'Bob Smith').click()
    await field(other, 'Phone').fill('555-2222')
    await field(other, 'Company').fill('Elsewhere Ltd')
    await button(other, 'Save').click()

    await expect(page.getByText('Another person changed this to 555-2222')).toBeVisible()
    // A field that the user did not change follows the row, and the typed one stays
    await expect(field(page, 'Company')).toHaveValue('Elsewhere Ltd')
    await expect(field(page, 'Phone')).toHaveValue('555-1111')
    await button(page, 'Save').click()
    await expect(field(other, 'Phone')).toHaveValue('555-1111')
    await context.close()
})

test('a contact that is deleted while it is open says that it is not there', async ({
    page,
    browser,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await openOn(page, server)
    await row(page, 'Bob Smith').click()
    await expect(field(page, 'First name')).toHaveValue('Bob')

    const context = await browser.newContext()
    const other = await context.newPage()
    await openOn(other, server)
    await row(other, 'Bob Smith').hover()
    await row(other, 'Bob Smith').getByLabel('Delete', { exact: true }).click()
    const confirm = other.getByRole('dialog', { name: 'Delete "Bob Smith"?', exact: true })
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click()

    await expect(page.getByText('This contact is not there any more')).toBeVisible()
    await page.getByText('Back to contacts', { exact: true }).click()
    await expect(heading(page, 'Contacts (18)')).toBeVisible()
    await context.close()
})

test('a save of a contact that another session deleted for good says so, and keeps the text', async ({
    page,
    browser,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await openOn(page, server)
    await row(page, 'Bob Smith').click()
    await field(page, 'Notes').fill('Text that is not saved')

    const context = await browser.newContext()
    const other = await context.newPage()
    await openOn(other, server)
    await row(other, 'Bob Smith').hover()
    await row(other, 'Bob Smith').getByLabel('Delete', { exact: true }).click()
    const confirm = other.getByRole('dialog', { name: 'Delete "Bob Smith"?', exact: true })
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click()
    await clickSidebarItem(other, 'Deleted')
    await expect(heading(other, 'Deleted (3)')).toBeVisible()
    await row(other, 'Bob Smith').hover()
    await row(other, 'Bob Smith').getByLabel('Delete permanently', { exact: true }).click()
    const forGood = other.getByRole('dialog', {
        name: 'Permanently delete "Bob Smith"?',
        exact: true,
    })
    await forGood.getByRole('button', { name: 'Delete permanently', exact: true }).click()
    await expect(heading(other, 'Deleted (2)')).toBeVisible()

    await expect(page.getByText('This contact is not there any more')).toBeVisible()
    await button(page, 'Save').click()
    await expect(
        page.getByText('Another person deleted this. Your changes were not saved.')
    ).toBeVisible()
    await expect(field(page, 'Notes')).toHaveValue('Text that is not saved')
    await context.close()
})

test('a save writes only the changed field, and a cleared field is stored as null', async ({
    page,
    browser,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await openOn(page, server)
    await row(page, 'Bob Smith').click()
    await field(page, 'Company').fill('Only The Company Ltd')

    const context = await browser.newContext()
    const other = await context.newPage()
    await openOn(other, server)
    await row(other, 'Bob Smith').click()
    await field(other, 'Phone').fill('555-2222')
    await button(other, 'Save').click()
    await expect(field(page, 'Phone')).toHaveValue('555-2222')

    await button(page, 'Save').click()
    await expect(field(other, 'Company')).toHaveValue('Only The Company Ltd')
    await expect(field(other, 'Phone')).toHaveValue('555-2222')

    await field(other, 'Phone').fill('')
    await button(other, 'Save').click()
    await expect(field(page, 'Phone')).toHaveValue('')
    const id = new URL(other.url()).pathname.split('/').pop() ?? ''
    expect(await server.records.get('contacts/contacts', id)).toMatchObject({
        phone: null,
        company: 'Only The Company Ltd',
    })
    await context.close()
})

/** Holds each write of the page until `accept`, and counts the answers. Call it before the page loads the app. */
async function holdWrites(page: Page) {
    const held: (() => void)[] = []
    let answers = 0
    await page.routeWebSocket('**/ws', socket => {
        const server = socket.connectToServer()
        server.onMessage(message => {
            if (JSON.parse(String(message)).t === 'writeResult') answers += 1
            socket.send(message)
        })
        socket.onMessage(message => {
            if (JSON.parse(String(message)).t !== 'write') server.send(message)
            else held.push(() => server.send(message))
        })
    })
    return {
        arrived: () => expect.poll(() => held.length).toBe(1),
        accept: () => held.shift()?.(),
        answered: (count: number) => expect.poll(() => answers).toBe(count),
    }
}

test('Back during the save of a new contact goes back one time only', async ({
    page,
    startSecondServer,
}) => {
    const writes = await holdWrites(page)
    await openOn(page, await startSecondServer())
    // The form is over a contact, so that a second step back has a page to go to
    await row(page, 'Bob Smith').click()
    await expect(heading(page, 'Bob Smith')).toBeVisible()
    await createContact(page)
    // The page of Bob has the same inputs, so wait for the new form
    await expect(heading(page, 'Create Contact')).toBeVisible()
    await field(page, 'First name').fill('Zelda')
    await button(page, 'Create').click()
    await writes.arrived()

    await button(page, 'Back').click()
    // The page of Bob loads until the write has its answer
    await expect(heading(page, 'Create Contact')).toHaveCount(0)
    writes.accept()
    await writes.answered(1)
    // A second write, whose answer comes after all that the first one started
    await button(page, 'Star').click()
    await writes.arrived()
    writes.accept()
    await writes.answered(2)
    await expect(heading(page, 'Bob Smith')).toBeVisible()
})
