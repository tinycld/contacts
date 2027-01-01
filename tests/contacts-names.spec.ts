// A contact with only a full name comes from a phone, so the seed makes it: the web app cannot
import { expect, expectTouchSize, PHONE, test } from '@tinycld/core/e2e-helpers'
import { heading, openContacts, row } from './helpers'

test.use({ seedEnv: 'test-contacts-names' })

type Page = Parameters<typeof openContacts>[0]

const notes = (page: Page) => page.getByRole('textbox', { name: 'Notes', exact: true })

const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true })

test('a contact with only a full name takes a note and keeps its name', async ({
    page,
    browser,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await openContacts(page, { startAt: server.url })
    await row(page, 'Mom').click()
    await expect(heading(page, 'Mom')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'First name', exact: true })).toHaveValue('')
    await notes(page).fill('Call on Sunday')
    await save(page).click()

    // A second session shows what the server has
    const context = await browser.newContext()
    const other = await context.newPage()
    await openContacts(other, { startAt: server.url })
    await row(other, 'Mom').click()
    await expect(notes(other)).toHaveValue('Call on Sunday')
    await expect(heading(other, 'Mom')).toBeVisible()
    // The save sent only the note: a write of the full row would store the phone with no spaces
    const id = new URL(other.url()).pathname.split('/').pop() ?? ''
    expect(await server.records.get('contacts/contacts', id)).toMatchObject({
        notes: 'Call on Sunday',
        phone: ' 555-0000 ',
    })
    await context.close()
})

test('a company that the web adds does not replace the name of a contact', async ({
    page,
    browser,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await openContacts(page, { startAt: server.url })
    await row(page, 'Mom').click()
    await page.getByRole('textbox', { name: 'Company', exact: true }).fill('Acme')
    await save(page).click()

    const id = new URL(page.url()).pathname.split('/').pop() ?? ''
    const stored = () => server.records.get('contacts/contacts', id)
    await expect.poll(async () => (await stored())?.company).toBe('Acme')
    expect(await stored()).toMatchObject({ full_name: 'Mom' })
    // A second session shows what the server has
    const context = await browser.newContext()
    const other = await context.newPage()
    await openContacts(other, { startAt: server.url })
    await row(other, 'Mom').click()
    await expect(heading(other, 'Mom')).toBeVisible()
    await expect(heading(page, 'Mom')).toBeVisible()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(row(page, 'Mom')).toBeVisible()
    await context.close()
})

test.describe('on a phone', () => {
    test.use({ viewport: PHONE, hasTouch: true })

    test('a contact with only a full name takes a note', async ({ page, startSecondServer }) => {
        const server = await startSecondServer()
        await openContacts(page, { startAt: server.url })
        await row(page, 'Mom').click()
        await notes(page).fill('Call on Sunday')
        await expectTouchSize(save(page))
        await save(page).click()
        await page.getByRole('button', { name: 'Back', exact: true }).click()
        await row(page, 'Mom').click()
        await expect(notes(page)).toHaveValue('Call on Sunday')
    })
})
