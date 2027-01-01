import { clickSidebarItem, expect, test } from '@tinycld/core/e2e-helpers'
import { GONE, goneName } from '../shared/seed-data'
import { heading, openContacts, row, rows, sidebarItem, wheelToRow } from './helpers'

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

test('Restore and Delete permanently of a row that the list uses again act on its contact', async ({
    page,
    startSecondServer,
}) => {
    const second = await startSecondServer('test-contacts-deleted')
    await openContacts(page, { startAt: second.url })
    await clickSidebarItem(page, 'Deleted')
    // The two deleted contacts of each environment sort after these
    const count = GONE.count + 2
    await expect(heading(page, `Deleted (${count})`)).toBeVisible()
    await expect(row(page, goneName(1))).toBeVisible()
    // A row element with this mark was there before the scroll, so the list used it again
    await rows(page).evaluateAll(nodes => {
        for (const node of nodes) node.setAttribute('data-before-scroll', '')
    })
    const restored = goneName(35)
    const removed = goneName(36)
    await wheelToRow(page, removed)
    await expect(row(page, goneName(1))).toHaveCount(0)
    await expect(row(page, restored)).toHaveAttribute('data-before-scroll', '')
    await expect(row(page, removed)).toHaveAttribute('data-before-scroll', '')

    await row(page, restored).hover()
    await row(page, restored).getByLabel('Restore', { exact: true }).click()
    await expect(heading(page, `Deleted (${count - 1})`)).toBeVisible()
    await expect(row(page, restored)).toHaveCount(0)
    await expect(row(page, goneName(34))).toHaveCount(1)
    await expect(row(page, removed)).toHaveCount(1)

    await row(page, removed).hover()
    await row(page, removed).getByLabel('Delete permanently', { exact: true }).click()
    const confirm = page.getByRole('dialog', {
        name: `Permanently delete "${removed}"?`,
        exact: true,
    })
    await confirm.getByRole('button', { name: 'Delete permanently', exact: true }).click()
    await expect(heading(page, `Deleted (${count - 2})`)).toBeVisible()
    await expect(row(page, removed)).toHaveCount(0)
    await expect(row(page, goneName(34))).toHaveCount(1)
    await expect(row(page, goneName(37))).toHaveCount(1)

    // Only the restored contact is back in the main list
    await clickSidebarItem(page, 'Contacts')
    await expect(heading(page, 'Contacts (20)')).toBeVisible()
    await expect(row(page, restored)).toHaveCount(1)
    await expect(row(page, /Gone\d+/)).toHaveCount(1)
})
