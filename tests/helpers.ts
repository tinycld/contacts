import { expect, login, navigateToPackage } from '@tinycld/core/e2e-helpers'

type Page = Parameters<typeof login>[0]

export const rows = (page: Page) => page.getByTestId(/^contact-row-/)

export const row = (page: Page, name: string | RegExp) => rows(page).filter({ hasText: name })

/** Scrolls the list down until the row is in view. */
export async function wheelToRow(page: Page, name: string | RegExp) {
    await rows(page).first().hover()
    await expect(async () => {
        await page.mouse.wheel(0, 4000)
        await expect(row(page, name).first()).toBeInViewport({ timeout: 250 })
    }).toPass()
}

export const searchBox = (page: Page) =>
    page.getByRole('textbox', { name: 'Search contacts', exact: true })

export const heading = (page: Page, name: string) =>
    page.getByRole('heading', { name, exact: true })

export const sidebar = (page: Page) => page.getByTestId('package-sidebar-mounted')

/** An item of the sidebar by its label and its count. */
export const sidebarItem = (page: Page, label: string, count: number) =>
    sidebar(page).getByRole('button', { name: new RegExp(`^${label}\\s*${count}$`) })

export async function openContacts(page: Page, options?: Parameters<typeof login>[1]) {
    await login(page, options)
    await navigateToPackage(page, 'contacts')
    await expect(rows(page).first()).toBeVisible()
}

/** On a phone, the sidebar is a drawer that a button of the page opens. */
export async function openSidebar(page: Page) {
    await page.getByRole('button', { name: 'Open sidebar', exact: true }).click()
    await expect(sidebar(page).getByText('Favorites', { exact: true })).toBeInViewport()
}
