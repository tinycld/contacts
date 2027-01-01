// The rules of the contacts package, and their help topic. The first test writes a rule and a contact, so it has its
// own server.
import { expect, login, navigateToPackage, openSettingsItem, test } from '@tinycld/core/e2e-helpers'
import { heading, row, searchBox } from './helpers'

type Page = Parameters<typeof login>[0]

const button = (page: Page, name: string | RegExp) =>
    page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name })

const param = (page: Page, key: string) =>
    page.getByTestId(`rule-param-${key}`).getByRole('textbox')

const ruleRow = (page: Page, name: string) =>
    page.getByTestId('rule-row').filter({ has: page.getByText(name, { exact: true }) })

test('a rule adds a contact that shows up in the contacts list', async ({
    page,
    startSecondServer,
}) => {
    const server = await startSecondServer()
    await login(page, { startAt: server.url })
    await openSettingsItem(page, 'Rules')

    await page.getByTestId('rule-new').click()
    await page.getByTestId('rule-name').fill('Add Zelda')
    await button(page, /^Trigger: /).click()
    await page.getByTestId('trigger-option-core:manual').click()
    await button(page, 'add action').click()
    await page.getByTestId('action-option-contacts:add-contact').click()
    await param(page, 'first_name').fill('Zelda')
    await param(page, 'last_name').fill('Newman')
    await param(page, 'email').fill('Zelda@Example.com')
    await page.getByTestId('rule-builder-save').click()
    await expect(page.getByTestId('rule-builder')).toHaveCount(0)

    await ruleRow(page, 'Add Zelda').getByTestId('rule-row-menu').click()
    await page.getByRole('menuitem', { name: 'Run now', exact: true }).click()
    await expect(ruleRow(page, 'Add Zelda').getByTestId('rule-last-run')).toContainText('Ran')

    await navigateToPackage(page, 'contacts')
    await expect(heading(page, 'Contacts (20)')).toBeVisible()
    await searchBox(page).fill('Zelda')
    await expect(row(page, 'Zelda Newman')).toContainText('zelda@example.com')
})

test('the contacts rules help topic is searchable and renders', async ({ page }) => {
    await login(page)
    await page.getByTestId('nav-help').click()
    const topic = page.getByTestId('help-topics').locator('a[href$="/a/help/contacts/rules"]')

    // Only the text of this topic has these words
    await page.getByPlaceholder('Search help topics').fill('cannot change or delete a contact')
    await expect(topic).toContainText('Contact rules')
    await topic.click()

    await expect(heading(page, 'Contact rules')).toBeVisible()
    await expect(heading(page, 'Add a contact from a rule')).toBeVisible()
})
