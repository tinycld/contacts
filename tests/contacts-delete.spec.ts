import { clickSidebarItem, expect, test } from '@tinycld/core/e2e-helpers'
import { heading, openContacts, row, sidebarItem } from './helpers'

test('a deleted contact goes to Deleted and comes back', async ({ page, startSecondServer }) => {
    const second = await startSecondServer()
    await openContacts(page, { startAt: second.url })

    await row(page, 'Bob Smith').hover()
    await row(page, 'Bob Smith').getByLabel('Delete', { exact: true }).click()
    const confirm = page.getByRole('dialog', { name: 'Delete "Bob Smith"?', exact: true })
    await expect(
        confirm.getByText('It moves to Deleted, where you can restore it.', { exact: true })
    ).toBeVisible()
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(heading(page, 'Contacts (18)')).toBeVisible()
    await expect(row(page, 'Bob Smith')).toHaveCount(0)
    await expect(sidebarItem(page, 'Deleted', 3)).toBeVisible()

    await clickSidebarItem(page, 'Deleted')
    await expect(heading(page, 'Deleted (3)')).toBeVisible()
    await row(page, 'Bob Smith').hover()
    await row(page, 'Bob Smith').getByLabel('Restore', { exact: true }).click()
    await expect(heading(page, 'Deleted (2)')).toBeVisible()

    await clickSidebarItem(page, 'Contacts')
    await expect(heading(page, 'Contacts (19)')).toBeVisible()
    await expect(row(page, 'Bob Smith')).toBeVisible()
})

test('permanently deleting a contact asks first and says the delete is final', async ({
    page,
    startSecondServer,
}) => {
    const second = await startSecondServer()
    await openContacts(page, { startAt: second.url })
    await clickSidebarItem(page, 'Deleted')
    await expect(heading(page, 'Deleted (2)')).toBeVisible()

    const henry = row(page, 'Henry Taylor')
    const confirm = page.getByRole('dialog', {
        name: 'Permanently delete "Henry Taylor"?',
        exact: true,
    })
    const askToDelete = async () => {
        await henry.hover()
        await henry.getByLabel('Delete permanently', { exact: true }).click()
        await expect(confirm.getByText('This cannot be undone.', { exact: true })).toBeVisible()
    }

    await askToDelete()
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(confirm).toHaveCount(0)
    await expect(henry).toHaveCount(1)

    await askToDelete()
    await confirm.getByRole('button', { name: 'Delete permanently', exact: true }).click()
    await expect(heading(page, 'Deleted (1)')).toBeVisible()
    await expect(henry).toHaveCount(0)
    await expect(sidebarItem(page, 'Deleted', 1)).toBeVisible()
})
