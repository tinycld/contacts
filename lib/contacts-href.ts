import { openPage } from '@tinycld/core/client/lib/open-page'
import { packageHref } from '@tinycld/core/client/lib/org-routes'
import type { Href } from 'one'

/** What the list shows. No key is all contacts. */
export interface ListParams {
    filter?: 'favorites' | 'deleted'
    label?: string
    book?: string
}

export function openList(params: ListParams = {}) {
    const href = { pathname: packageHref('contacts'), params } as unknown as Href
    openPage(href, { action: 'navigate' })
}

export const openContact = (id: string) => openPage(`${packageHref('contacts')}/${id}` as Href)

export const openNewContact = () => openPage(`${packageHref('contacts')}/new` as Href)

export const openDirectory = () =>
    openPage(`${packageHref('contacts')}/directory` as Href, { action: 'navigate' })
