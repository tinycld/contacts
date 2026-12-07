import { expect, type Page, test } from '@playwright/test'
import { authStorageKey, login, navigateToPackage } from '@tinycld/core/e2e-helpers'

// A contact made with the app's create form gets the same UID form as every
// other create path (CardDAV PUT, vCard import, the server's create hook):
// urn:uuid:<uuid>, the form RFC 6350 recommends. The form once set a bare UUID.
//
// The contact is created through the UI; the UID is read back with the signed-in
// user's own token (a read only), because no screen shows it.

async function storedUID(page: Page, firstName: string): Promise<string> {
    const key = await authStorageKey(page)
    const token = await page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? '{}').token, key)
    const filter = `first_name = "${firstName}"`
    const res = await page.request.get(
        `/api/collections/contacts/records?perPage=1&filter=${encodeURIComponent(filter)}`,
        { headers: { Authorization: token } }
    )
    expect(res.ok()).toBe(true)
    const body = (await res.json()) as { items: { vcard_uid: string }[] }
    // Empty until the create reaches the server; the caller polls.
    return body.items[0]?.vcard_uid ?? ''
}

test('a contact created in the app gets a urn:uuid: vCard UID', async ({ page }) => {
    await login(page)
    await navigateToPackage(page, 'contacts')

    const first = `Uidcheck${Date.now()}`
    await page.getByText('+ Create contact', { exact: true }).locator('visible=true').click()
    await page.getByPlaceholder('First name').locator('visible=true').fill(first)
    await page.getByPlaceholder('Last name').locator('visible=true').fill('Contact')
    await page.getByText('Create', { exact: true }).locator('visible=true').click()
    await expect(page.getByText(/Contacts \(\d+\)/).first()).toBeAttached()

    await expect
        .poll(() => storedUID(page, first))
        .toMatch(/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
})
