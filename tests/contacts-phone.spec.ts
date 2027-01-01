import { clickSidebarItem, expect, expectTouchSize, PHONE, test } from '@tinycld/core/e2e-helpers'
import {
    heading,
    openContacts,
    openSidebar,
    row,
    rows,
    searchBox,
    sidebar,
    sidebarItem,
} from './helpers'

test.use({ viewport: PHONE, hasTouch: true })

test('a row deletes from its ⋯ menu', async ({ page, startSecondServer }) => {
    const second = await startSecondServer()
    await openContacts(page, { startAt: second.url })

    await row(page, 'Bob Smith').getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    const confirm = page.getByRole('dialog', { name: 'Delete "Bob Smith"?', exact: true })
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(heading(page, 'Contacts (18)')).toBeVisible()
    await expect(row(page, 'Bob Smith')).toHaveCount(0)
})

test('a Deleted row restores and permanently deletes from its ⋯ menu', async ({
    page,
    startSecondServer,
}) => {
    const second = await startSecondServer()
    await openContacts(page, { startAt: second.url })
    await openSidebar(page)
    await clickSidebarItem(page, 'Deleted')
    await expect(heading(page, 'Deleted (2)')).toBeVisible()

    await row(page, 'Henry Taylor').getByRole('button', { name: 'More actions' }).click()
    await expectTouchSize(page.getByRole('menuitem', { name: 'Restore' }))
    await page.getByRole('menuitem', { name: 'Restore' }).click()
    await expect(heading(page, 'Deleted (1)')).toBeVisible()

    await row(page, 'Victor Huang').getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Delete permanently' }).click()
    const confirm = page.getByRole('dialog', {
        name: 'Permanently delete "Victor Huang"?',
        exact: true,
    })
    await expect(confirm.getByText('This cannot be undone.', { exact: true })).toBeVisible()
    await confirm.getByRole('button', { name: 'Delete permanently', exact: true }).click()
    await expect(page.getByText('Deleted is empty.')).toBeVisible()
})

test('the sidebar opens a label from the drawer', async ({ page }) => {
    await openContacts(page)
    await openSidebar(page)
    await clickSidebarItem(page, 'Work')
    await expect(heading(page, 'Work (6)')).toBeInViewport()
    await expect(row(page, 'Alice Johnson')).toBeVisible()
    await expect(row(page, 'Frank Lee')).toHaveCount(0)
})

test('a contact is made and edited at phone size', async ({ page, startSecondServer }) => {
    const second = await startSecondServer()
    await openContacts(page, { startAt: second.url })
    await openSidebar(page)
    await sidebar(page).getByText('+ Create contact', { exact: true }).click()

    const field = (name: string) => page.getByRole('textbox', { name, exact: true })
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await expect(field('First name')).toBeVisible()
    const names = ['First name', 'Last name', 'Company', 'Job title', 'Email', 'Phone', 'Notes']
    for (const name of names) await expectTouchSize(field(name))
    await expectTouchSize(button('Create'))
    await expectTouchSize(button('Back'))
    await field('Company').fill('Aardvark Works')
    await field('Job title').fill('Burrow engineer')
    await button('Create').click()

    await expect(heading(page, 'Contacts (20)')).toBeVisible()
    await searchBox(page).fill('Aardvark')
    await row(page, 'Aardvark Works').click()

    await expect(heading(page, 'Aardvark Works')).toBeVisible()
    await expect(field('Job title')).toHaveValue('Burrow engineer')
    for (const name of ['Back', 'Star', 'Save']) await expectTouchSize(button(name))
    await expectTouchSize(page.getByRole('checkbox', { name: 'Work', exact: true }))
    // No seeded name has this one in it
    await field('First name').fill('Ottokar')
    await button('Star').click()
    await expect(button('Unstar')).toBeVisible()
    await button('Save').click()
    await expect(heading(page, 'Ottokar')).toBeVisible()
    await button('Back').click()
    await expect(row(page, 'Ottokar')).toBeVisible()
})

// A browser has no keyboard of its own, so a low window stands for the part above the keyboard
test('Create stays in view at the last field of a new contact', async ({ page }) => {
    await openContacts(page)
    await openSidebar(page)
    await sidebar(page).getByText('+ Create contact', { exact: true }).click()
    const notes = page.getByRole('textbox', { name: 'Notes', exact: true })
    await expect(notes).toBeVisible()
    await page.setViewportSize({ width: PHONE.width, height: 400 })
    await notes.click()
    await notes.scrollIntoViewIfNeeded()
    await expect(notes).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeInViewport()
})

test('Save stays in view at the last field of a contact', async ({ page }) => {
    await openContacts(page)
    await row(page, 'Bob Smith').click()
    const notes = page.getByRole('textbox', { name: 'Notes', exact: true })
    await expect(notes).toBeVisible()
    await page.setViewportSize({ width: PHONE.width, height: 400 })
    await notes.click()
    await notes.scrollIntoViewIfNeeded()
    await expect(notes).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeInViewport()
})

test('the list sorts only by a name', async ({ page }) => {
    await openContacts(page)
    await page.getByRole('button', { name: 'Sort contacts', exact: true }).click()
    const items = page.getByRole('menuitemcheckbox')
    await expect(items).toHaveText(['First name ↑', 'Last name'])
})

test('the list is large enough for a finger', async ({ page }) => {
    await openContacts(page)
    const alice = rows(page).first()
    await expectTouchSize(alice)
    await expectTouchSize(alice.getByRole('button', { name: 'Unstar', exact: true }))
    await expectTouchSize(alice.getByRole('button', { name: 'More actions' }))
    await expectTouchSize(searchBox(page))
    await expectTouchSize(page.getByRole('button', { name: 'Open sidebar', exact: true }))
    await expectTouchSize(page.getByRole('button', { name: 'Sort contacts', exact: true }))

    await openSidebar(page)
    // The button of core has no role, and its label is in the box that takes the press
    await expectTouchSize(
        sidebar(page).getByText('+ Create contact', { exact: true }).locator('..')
    )
    await expectTouchSize(sidebarItem(page, 'Contacts', 19))
    await expectTouchSize(sidebarItem(page, 'Favorites', 6))
    await expectTouchSize(sidebarItem(page, 'Deleted', 2))
    await expectTouchSize(sidebarItem(page, 'Work', 6))
    await expectTouchSize(sidebar(page).getByRole('button', { name: 'Manage labels' }))
})

test('the directory is used at phone size', async ({ page, newMember }) => {
    // The search shows above 5 persons
    const wanted = await newMember()
    for (let count = 0; count < 4; count += 1) await newMember()
    await openContacts(page)
    await openSidebar(page)
    await clickSidebarItem(page, 'Directory')
    await expect(page.getByRole('heading', { name: /^Directory \(\d+\)$/ })).toBeVisible()

    const search = page.getByRole('textbox', { name: 'Search members', exact: true })
    await expectTouchSize(search)
    await expectTouchSize(page.getByRole('button', { name: 'Open sidebar', exact: true }))
    await expectTouchSize(page.getByRole('button', { name: 'Open help', exact: true }))
    await search.fill(wanted.email)
    await expect(heading(page, 'Directory (1)')).toBeVisible()
    await expect(page.getByText(wanted.email, { exact: true })).toBeVisible()
})
