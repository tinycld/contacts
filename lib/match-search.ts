// The search of the rows that are all on the device: the contacts of a label, or a short list. The server searches one
// collection, so it cannot search by label, and it finds nothing for one letter. This reads the text as the server does
import { searchTextOf } from './search-text'

type Text = string | null | undefined

export interface Searchable {
    full_name?: Text
    email?: Text
    phone?: Text
    company?: Text
    job_title?: Text
    notes?: Text
}

const wordsOf = (text: string): string[] =>
    text
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) ?? []

/** Each term is a word of the contact. The last one can be the start of a word. */
export function matchesSearch(contact: Searchable, typed: string) {
    const terms = wordsOf(searchTextOf(typed))
    const last = terms.pop()
    if (last === undefined) return false
    const { full_name, email, phone, company, job_title, notes } = contact
    const words = wordsOf([full_name, email, phone, company, job_title, notes].join(' '))
    return terms.every(term => words.includes(term)) && words.some(word => word.startsWith(last))
}
