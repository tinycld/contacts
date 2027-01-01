import {
    clickSidebarItem,
    expect,
    TEST_COLLABORATOR_NAME,
    TEST_USER_NAME,
    test,
} from '@tinycld/core/e2e-helpers'
import { heading, openContacts, sidebar } from './helpers'

test('the directory shows the members and no guest', async ({ page, newMember }) => {
    const member = await newMember()
    const guest = await newMember('guest')
    await openContacts(page)
    await clickSidebarItem(page, 'Directory')
    await expect(page.getByRole('heading', { name: /^Directory \(\d+\)$/ })).toBeVisible()
    await expect(page.getByText(member.email, { exact: true })).toBeVisible()
    await expect(page.getByText(TEST_COLLABORATOR_NAME, { exact: true })).toBeVisible()
    await expect(page.getByText(TEST_USER_NAME, { exact: true }).last()).toBeVisible()
    await expect(page.getByText(guest.email, { exact: true })).toHaveCount(0)

    // The search shows above 5 persons
    for (let count = 0; count < 3; count += 1) await newMember()
    const search = page.getByRole('textbox', { name: 'Search members', exact: true })
    await search.fill(member.email)
    await expect(heading(page, 'Directory (1)')).toBeVisible()
    await search.fill('nobody at all')
    await expect(page.getByText('No members found.', { exact: true })).toBeVisible()
    await expect(sidebar(page)).toBeVisible()
})
