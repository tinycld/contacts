// A book with many contacts comes from the seed: the web app makes no book
import { clickSidebarItem, expect, test } from '@tinycld/core/e2e-helpers'
import { BIG_BOOK } from '../shared/seed-data'
import { heading, openContacts, sidebar } from './helpers'

test.use({ seedEnv: 'test-contacts-bigbook' })

test('a large address book is not deleted, and the app says why', async ({ page }) => {
    await openContacts(page)
    await clickSidebarItem(page, BIG_BOOK.name)
    const title = `${BIG_BOOK.name} (${BIG_BOOK.count})`
    await expect(heading(page, title)).toBeVisible()

    await page.getByRole('button', { name: 'Delete address book', exact: true }).click()
    const confirm = page.getByRole('dialog', { name: `Delete "${BIG_BOOK.name}"?`, exact: true })
    await confirm.getByRole('button', { name: 'Delete address book', exact: true }).click()
    const refusal =
        'This address book has more than 250 contacts. Delete contacts permanently first.'
    await expect(page.getByText(refusal)).toBeVisible()

    await clickSidebarItem(page, BIG_BOOK.name)
    await expect(heading(page, title)).toBeVisible()
    await expect(sidebar(page).getByText(BIG_BOOK.name, { exact: true })).toBeVisible()
})
