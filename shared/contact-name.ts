// Pure: the server and the client give a contact the same name

type Text = string | null | undefined

const clean = (value: Text) => value?.trim() ?? ''

/** The first and the last name, or else the company. */
export function fullNameOf(contact: { first_name?: Text; last_name?: Text; company?: Text }) {
    const person = [contact.first_name, contact.last_name].map(clean).filter(Boolean).join(' ')
    return person || clean(contact.company) || null
}

export interface NameParts {
    first_name?: Text
    last_name?: Text
    company?: Text
    full_name?: Text
}

const hasPersonName = (contact: NameParts) =>
    Boolean(clean(contact.first_name) || clean(contact.last_name))

/**
 * True for a full name that only a card gave: no first or last name made it. The same text as the company counts as the
 * name of the company, and follows it.
 */
export function hasCardName(contact: NameParts) {
    const name = clean(contact.full_name)
    return name !== '' && !hasPersonName(contact) && name !== clean(contact.company)
}

/** The full name after a write that has no card. The name of a card stays until a first or a last name comes. */
export function fullNameAfter(old: NameParts, next: NameParts) {
    const isKept = hasCardName(old) && !hasPersonName(next)
    return isKept ? (old.full_name ?? null) : fullNameOf(next)
}

/** What a screen shows as the name of a contact. */
export function displayNameOf(contact: { full_name?: Text; email?: Text; phone?: Text }): string {
    return (
        clean(contact.full_name) ||
        clean(contact.email) ||
        clean(contact.phone) ||
        'Unnamed contact'
    )
}
