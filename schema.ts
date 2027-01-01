import {
    and,
    bool,
    collection,
    date,
    defineSchema,
    enumOf,
    eq,
    exists,
    or,
    type RowProxy,
    relation,
    session,
    text,
    user,
} from '@ferrobase/client/schema'

// Only server code with full authority writes such a field
const ofServer = { write: () => or() }

// The stored card of a CardDAV client. The session of a DAV sign-in has the kind `server`, and a client of the app never
// has it. So `dav` writes the field as the user, and no client changes it.
const ofDav = { write: () => eq(session.kind, 'server') }

const books = collection({
    fields: {
        owner: relation('users', { required: true, onDelete: 'cascade', offboard: 'reassign' }),
        // The user whose new contacts go here. Null for a book that a CardDAV client made
        default_for: relation('users', { onDelete: 'setNull' }),
        name: text({ required: true }),
        description: text(),
    },
    indexes: [{ fields: ['owner'] }, { fields: ['default_for'], unique: true }],
    rules: {
        read: book => eq(book.owner, user.id),
        create: book => eq(book.owner, user.id),
        update: book => eq(book.owner, user.id),
        delete: book => eq(book.owner, user.id),
    },
    fieldRules: { default_for: ofServer },
})

const contactFields = {
    book: relation('books', { required: true, onDelete: 'cascade' }),
    first_name: text(),
    last_name: text(),
    // The name on a phone
    full_name: text(),
    email: text(),
    phone: text(),
    company: text(),
    job_title: text(),
    notes: text(),
    favorite: bool({ default: false }),
    kind: enumOf(['individual', 'group'], { required: true, default: 'individual' }),
    uid: text({ required: true }),
    // The card as a CardDAV client stored it. Empty for a contact of the web. A photo of a phone makes it large, so it
    // has the limit of one object of `dav`
    vcf: text({ maxBytes: 10_485_760 }),
    vcf_mark: text(),
    dav_name: text(),
    updated: date(),
    deleted_at: date(),
}

const inMyBook = (contact: RowProxy<typeof contactFields>) =>
    exists(books, book => and(eq(book.id, contact.book), eq(book.owner, user.id)))

const contacts = collection({
    fields: contactFields,
    indexes: [
        { fields: ['book', 'dav_name'], unique: true },
        { fields: ['book', 'uid'], unique: true },
        { fields: ['book', 'email'] },
    ],
    search: {
        fields: ['full_name', 'email', 'phone', 'company', 'job_title', 'notes'],
        analyzer: 'words',
    },
    rules: { read: inMyBook, create: inMyBook, update: inMyBook, delete: inMyBook },
    fieldRules: { vcf: ofDav, vcf_mark: ofDav },
})

export default defineSchema({ books, contacts })
