// A second address book and a read-only member come from the seed: the web app makes no book, and the level of a user
// is set in the settings of core
import {
    clickSidebarItem,
    expect,
    loginAs,
    navigateToPackage,
    TEST_COLLABORATOR_EMAIL,
    TEST_COLLABORATOR_PASSWORD,
    test,
} from '@tinycld/core/e2e-helpers'
import { heading, openContacts, row, sidebar } from './helpers'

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

test('a read-only user gets no control that writes', async ({ page }) => {
    await loginAs(page, TEST_COLLABORATOR_EMAIL, TEST_COLLABORATOR_PASSWORD)
    await navigateToPackage(page, 'contacts')
    await expect(row(page, 'Wanda Ortiz')).toBeVisible()

    await expect(sidebar(page).getByText('+ Create contact', { exact: true })).toHaveCount(0)
    await row(page, 'Wanda Ortiz').hover()
    for (const name of ['Star', 'Delete', 'Edit', 'More actions']) {
        await expect(row(page, 'Wanda Ortiz').getByLabel(name, { exact: true })).toHaveCount(0)
    }
})
