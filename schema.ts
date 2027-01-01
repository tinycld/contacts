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
import { mayReadPackage } from './schema/package-level'

// Each read rule has it: a user with the level `none` reads nothing of the package
const isNotRefused = mayReadPackage('contacts')

// Only server code with full authority writes such a field
const ofServer = { write: () => or() }

// The session kind `server` is each server code that acts as a user: `db.as(user)` of any package, and the DAV sign-in.
// It does not mean "DAV". So no automation action of this package may set a field
// with one of these rules, or give `vcf` or `vcf_mark`: each read with `db.as(user)` gets them.
const ofServerSession = () => eq(session.kind, 'server')
// No client writes the field
const serverWrites = { write: ofServerSession }
// No client writes or gets the field: the web app does not use it, and a stored card can be many MB
const serverOnly = { read: ofServerSession, write: ofServerSession }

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
        read: book => and(eq(book.owner, user.id), isNotRefused),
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
        // Not unique: a deleted contact keeps its UID. `server/names.ts` holds one UID for the live rows of a book
        { fields: ['book', 'uid'] },
        { fields: ['book', 'email'] },
    ],
    search: {
        fields: ['full_name', 'email', 'phone', 'company', 'job_title', 'notes'],
        analyzer: 'words',
    },
    rules: {
        read: contact => and(inMyBook(contact), isNotRefused),
        create: inMyBook,
        update: inMyBook,
        delete: inMyBook,
    },
    fieldRules: { vcf: serverOnly, vcf_mark: serverOnly, dav_name: serverWrites },
})

export default defineSchema({ books, contacts })
