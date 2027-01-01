import { expect, login, navigateToPackage, test } from '@tinycld/core/e2e-helpers'

test('the app opens Contacts and shows its heading', async ({ page }) => {
    await login(page)
    await navigateToPackage(page, 'contacts')
    await expect(page.getByRole('heading', { name: 'Contacts', exact: true })).toBeVisible()
})
