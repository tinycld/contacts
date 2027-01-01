import { clickSidebarItem, expect, test } from '@tinycld/core/e2e-helpers'
import { heading, openContacts, row, sidebarItem } from './helpers'

test('a label on a contact shows in the row, and the sidebar filters by it', async ({
    page,
    startSecondServer,
}) => {
    const second = await startSecondServer()
    await openContacts(page, { startAt: second.url })
    await row(page, 'David Brown').click()

    const personal = page.getByRole('checkbox', { name: 'Personal', exact: true })
    await expect(personal).not.toBeChecked()
    await personal.click()
    await expect(personal).toBeChecked()

    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(
        row(page, 'David Brown').getByRole('img', { name: 'Labels: Personal' })
    ).toBeVisible()
    await expect(sidebarItem(page, 'Personal', 2)).toBeVisible()
    await clickSidebarItem(page, 'Personal')
    await expect(heading(page, 'Personal (2)')).toBeVisible()
    await expect(row(page, 'David Brown')).toBeVisible()

    // A second press takes the label off
    await row(page, 'David Brown').click()
    await personal.click()
    await expect(personal).not.toBeChecked()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(heading(page, 'Personal (1)')).toBeVisible()
})
