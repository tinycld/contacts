import { db, hooks, reject, rpc } from 'ferrobase:server'
// By the name of the package: a relative import would make the file server code, and the app imports it too
import { displayNameOf } from '@tinycld/contacts/shared/contact-name'
import { provideAutomation, type TriggerParts } from '@tinycld/core/server/automation/registry'
import { requirePackageWrite } from '@tinycld/core/server/pkgaccess'
import type { AutomationDefinitions, FieldRef } from '@tinycld/core/shared/lib/automation/types'
import { defaultBookOf } from './books'
import { shape } from './shape'

const CONTACTS = 'contacts/contacts'

// The fields that a rule sees. Never `vcf` or `vcf_mark`: see `schema.ts`
const FIELDS: FieldRef[] = [
    { key: 'first_name', label: 'First name' },
    { key: 'last_name', label: 'Last name' },
    'email',
    'phone',
    'company',
    { key: 'job_title', label: 'Job title' },
    'favorite',
]

const definitions: AutomationDefinitions = {
    triggers: [
        {
            id: 'contact-added',
            label: 'A contact is added',
            collection: CONTACTS,
            on: 'create',
            fields: FIELDS,
        },
        {
            id: 'contact-updated',
            label: 'A contact changes',
            collection: CONTACTS,
            on: 'update',
            // The fields that a person edits. A change of only `deleted_at` or of the card starts no rule, such as a
            // delete. A sync of a phone that changes one of these fields does start it
            watch: [
                'first_name',
                'last_name',
                'email',
                'phone',
                'company',
                'job_title',
                'favorite',
                'notes',
            ],
            fields: FIELDS,
        },
    ],
    actions: [
        {
            // Not a record action: the server must find the book, and a record action only copies params
            id: 'add-contact',
            label: 'Add a contact',
            kind: 'native',
            params: [
                { key: 'first_name', type: 'text', label: 'First name' },
                { key: 'last_name', type: 'text', label: 'Last name' },
                { key: 'email', type: 'text' },
                { key: 'company', type: 'text' },
            ],
        },
    ],
}

const textOf = (value: unknown) => (typeof value === 'string' ? value : null)

// A contact has no field for a user: it belongs to the owner of its book
const contactEvents: TriggerParts = {
    ownerFields: ['book'],
    async owners(record, { db }) {
        const id = textOf(record.book)
        const book = id === null ? null : await db.get('contacts/books', id)
        return book === null ? [] : [book.owner]
    },
    accepts: record => record.kind === 'individual' && (record.deleted_at ?? null) === null,
}

provideAutomation('contacts', definitions, {
    server: { db, hooks, rpc },
    schema: shape,
    triggers: { 'contact-added': contactEvents, 'contact-updated': contactEvents },
    actions: {
        'add-contact': {
            // `owner` is the owner of the rule, also in a rule of the organization: the contact goes into the book of
            // this person
            async run({ params, owner, write, skip }) {
                // As the form of the app: trimmed, and null for an empty value
                const columnOf = (key: string) => params[key]?.trim() || null
                const names = {
                    first_name: columnOf('first_name'),
                    last_name: columnOf('last_name'),
                    company: columnOf('company'),
                }
                if (Object.values(names).every(name => name === null)) {
                    return skip('The contact has no name.')
                }
                // `defaultBookOf` has full authority, so a person with no write access would get a book from it
                await requirePackageWrite({ db, reject }, owner, 'contacts')
                const book = await defaultBookOf(db, owner.id)
                const uid = `urn:uuid:${crypto.randomUUID()}`
                const contact = { book, uid, ...names, email: columnOf('email') }
                await write(tx => tx.create(CONTACTS, contact))
            },
        },
    },
    recordLabels: {
        [CONTACTS]: ({ full_name, email, phone }) =>
            displayNameOf({
                full_name: textOf(full_name),
                email: textOf(email),
                phone: textOf(phone),
            }),
    },
})
