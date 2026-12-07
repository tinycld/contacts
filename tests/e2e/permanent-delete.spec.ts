import { expect, type Page, test } from '@playwright/test'
import { clickSidebarItem, login, navigateToPackage } from '@tinycld/core/e2e-helpers'

// Deleting a contact asks first, at desktop and at phone width, and each
// confirm tells the truth:
// - A soft delete moves the contact to Deleted, where it stays until the user
//   acts. It once used core's ConfirmTrash, which says the item is removed
//   after 30 days; nothing purges contacts.
// - A permanent delete from Deleted is final. It once reused the move-to-trash
//   confirm, and at phone width it ran at once with no confirm.
//
// At phone width a phone browser has no hover and no swipe (SwipeableRow
// renders its actions on native only), so a Deleted row shows a ⋯ menu with
// Restore and Delete permanently. The native swipe action opens the same
// confirm as that menu.

function contactRows(page: Page) {
    return page.locator('[data-testid^="contact-row-"]')
}

function contactRow(page: Page, first: string) {
    return contactRows(page).filter({ hasText: first }).first()
}

function searchBox(page: Page) {
    return page.getByPlaceholder('Search contacts...').locator('visible=true')
}

// The sidebar's Deleted entry pushes a new list screen; the stack keeps the
// old one mounted and hides it once the new one is in. Until then BOTH search
// boxes are visible, and a fill can bind to the old one, which then goes
// hidden (not detached), so the fill waits on it forever. Wait for the swap.
async function openDeleted(page: Page) {
    await clickSidebarItem(page, 'Deleted')
    await expect(page.getByText(/^Deleted \(\d+\)$/).locator('visible=true')).toBeVisible()
    await expect(page.getByText(/^Contacts \(\d+\)$/).locator('visible=true')).toHaveCount(0)
}

async function createContact(page: Page, first: string, last: string) {
    await page.getByText('+ Create contact', { exact: true }).locator('visible=true').click()
    await page.getByPlaceholder('First name').locator('visible=true').fill(first)
    await page.getByPlaceholder('Last name').locator('visible=true').fill(last)
    await page.getByText('Create', { exact: true }).locator('visible=true').click()
    await expect(page.getByText(/Contacts \(\d+\)/).first()).toBeAttached()
}

// Soft-deletes a contact from the live list with the desktop hover action, and
// checks the confirm's text on the way.
async function softDelete(page: Page, first: string, last: string) {
    await searchBox(page).fill(first)
    const row = contactRow(page, first)
    await expect(row).toBeAttached()
    await row.hover()
    await row.getByLabel('Delete', { exact: true }).click()
    const confirm = page.getByRole('dialog')
    await expect(confirm.getByText(`Delete "${first} ${last}"?`, { exact: true })).toBeVisible()
    await expect(
        confirm.getByText('It moves to Deleted, where you can restore it.', { exact: true })
    ).toBeVisible()
    await confirm.getByText('Delete', { exact: true }).click()
    await expect(contactRows(page).filter({ hasText: first })).toHaveCount(0)
}

async function expectPermanentDeleteConfirm(page: Page, name: string) {
    const confirm = page.getByRole('dialog')
    await expect(confirm.getByText(`Permanently delete "${name}"?`, { exact: true })).toBeVisible()
    await expect(confirm.getByText('This cannot be undone.', { exact: true })).toBeVisible()
    return confirm
}

test('permanently deleting a contact asks first and says the delete is final', async ({ page }) => {
    await login(page)
    await navigateToPackage(page, 'contacts')

    const first = `Purgeable${Date.now()}`
    const last = 'Contact'
    await createContact(page, first, last)
    await softDelete(page, first, last)

    await openDeleted(page)
    await searchBox(page).fill(first)
    const trashedRow = contactRow(page, first)
    await expect(trashedRow).toBeAttached()

    // Cancel keeps the contact.
    await trashedRow.hover()
    await trashedRow.getByLabel('Delete permanently').click()
    const confirm = await expectPermanentDeleteConfirm(page, `${first} ${last}`)
    await confirm.getByText('Cancel', { exact: true }).click()
    await expect(contactRows(page).filter({ hasText: first })).toHaveCount(1)

    // Confirming removes it.
    await trashedRow.hover()
    await trashedRow.getByLabel('Delete permanently').click()
    await page.getByRole('dialog').getByText('Delete permanently', { exact: true }).click()
    await expect(contactRows(page).filter({ hasText: first })).toHaveCount(0)
})

test.describe('phone width', () => {
    test('a Deleted row restores and permanently deletes from its ⋯ menu', async ({ page }) => {
        await login(page)
        await navigateToPackage(page, 'contacts')

        const stamp = Date.now()
        const restored = `Phonerestore${stamp}`
        const purged = `Phonepurge${stamp}`
        const last = 'Contact'
        await createContact(page, restored, last)
        await createContact(page, purged, last)
        await softDelete(page, restored, last)
        await softDelete(page, purged, last)

        // navigateToPackage and the sidebar are desktop affordances, so reach
        // Deleted first and then narrow to a phone.
        await openDeleted(page)
        await page.setViewportSize({ width: 390, height: 844 })

        // Permanent delete: the menu opens the confirm; Cancel keeps the row.
        await searchBox(page).fill(purged)
        await expect(contactRow(page, purged)).toBeAttached()
        await contactRow(page, purged).getByLabel('More actions').click()
        await page.getByRole('menuitem', { name: 'Delete permanently' }).click()
        // Below the mobile breakpoint the confirm is a bottom Sheet. It is
        // found by its name: the ⋯ menu was a sheet too, and it can still be
        // in the page for its exit animation.
        const title = `Permanently delete "${purged} ${last}"?`
        const confirm = page.getByRole('dialog', { name: title, exact: true })
        await expect(confirm.getByText(title, { exact: true })).toBeVisible()
        await expect(confirm.getByText('This cannot be undone.', { exact: true })).toBeVisible()
        await confirm.getByText('Cancel', { exact: true }).click()
        await expect(contactRows(page).filter({ hasText: purged })).toHaveCount(1)

        await contactRow(page, purged).getByLabel('More actions').click()
        await page.getByRole('menuitem', { name: 'Delete permanently' }).click()
        await page
            .getByRole('dialog', { name: title, exact: true })
            .getByText('Delete permanently', { exact: true })
            .click()
        await expect(contactRows(page).filter({ hasText: purged })).toHaveCount(0)

        // Restore: the row leaves Deleted.
        await searchBox(page).fill(restored)
        await expect(contactRow(page, restored)).toBeAttached()
        await contactRow(page, restored).getByLabel('More actions').click()
        await page.getByRole('menuitem', { name: 'Restore' }).click()
        await expect(contactRows(page).filter({ hasText: restored })).toHaveCount(0)
    })
})
