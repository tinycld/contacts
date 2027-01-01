// Pure: the server and the client give a contact the same name

type Text = string | null | undefined

const clean = (value: Text) => value?.trim() ?? ''

/** The first and the last name, or else the company. */
export function fullNameOf(contact: { first_name?: Text; last_name?: Text; company?: Text }) {
    const person = [contact.first_name, contact.last_name].map(clean).filter(Boolean).join(' ')
    return person || clean(contact.company) || null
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
