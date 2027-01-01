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

/**
 * The full name after a write that has no card. A change of the first or the last name makes it again. A card can give a
 * person another full name than "first last", so each other write of a person keeps it. A person with an empty stored
 * full name gets one from the names. With no first and no last name, the name of a card stays, and else the company
 * gives it.
 */
export function fullNameAfter(old: NameParts, next: NameParts) {
    const isRenamed =
        clean(old.first_name) !== clean(next.first_name) ||
        clean(old.last_name) !== clean(next.last_name)
    const isKept =
        !isRenamed && clean(old.full_name) !== '' && (hasPersonName(next) || hasCardName(old))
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
