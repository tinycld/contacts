// The keys `t` then `o` open Contacts. Nothing here writes, so the tests share the server of the worker
import { clickSidebarItem, expect, login, openSettings, test } from '@tinycld/core/e2e-helpers'
import { heading, openContacts, rows } from './helpers'

type Page = Parameters<typeof login>[0]

const helpDialog = (page: Page) => page.getByRole('dialog', { name: 'Keyboard shortcuts' })

async function openShortcuts(page: Page) {
    // With Shift, as a person types a `?`
    await page.keyboard.press('Shift+?')
    await expect(helpDialog(page)).toBeVisible()
}

async function closeShortcuts(page: Page) {
    await page.keyboard.press('Escape')
    await expect(helpDialog(page)).toHaveCount(0)
}

/** The key comes after a load of the entry of the package. The open list of shortcuts shows it then. */
async function waitForKey(page: Page) {
    await openShortcuts(page)
    await expect(helpDialog(page).getByText('Go to Contacts', { exact: true })).toBeVisible()
    await closeShortcuts(page)
}

async function pressContactsKeys(page: Page) {
    await page.keyboard.press('t')
    await page.keyboard.press('o')
}

test('the keys t then o open contacts from another page', async ({ page }) => {
    await login(page)
    await openSettings(page)
    await waitForKey(page)
    await pressContactsKeys(page)
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
})

test('the keys t then o do nothing while a dialog is open', async ({ page }) => {
    await openContacts(page)
    await waitForKey(page)
    await clickSidebarItem(page, 'Deleted')
    await expect(heading(page, 'Deleted (2)')).toBeVisible()
    await rows(page).first().hover()
    await rows(page).first().getByLabel('Delete permanently', { exact: true }).click()
    const confirm = page.getByRole('dialog', { name: /^Permanently delete / })
    await expect(confirm).toBeVisible()

    await pressContactsKeys(page)
    // The list opens over the dialog and closes again, so the app had the time to act on the two keys
    await openShortcuts(page)
    await closeShortcuts(page)
    await expect(confirm).toBeVisible()
    await expect(heading(page, 'Deleted (2)')).toBeVisible()

    // With the dialog closed, the same keys open the start page of contacts
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await pressContactsKeys(page)
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
})
