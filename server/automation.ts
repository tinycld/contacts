import { db, hooks, reject, rpc } from 'ferrobase:server'
import {
    provideAutomation,
    provideRuleCheck,
    type TriggerParts,
} from '@tinycld/core/server/automation/registry'
import { requirePackageWrite } from '@tinycld/core/server/pkgaccess'
import type { AutomationDefinitions, FieldRef } from '@tinycld/core/shared/lib/automation/types'
import { displayNameOf } from '../shared/contact-name'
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

// Contacts are private. A rule of the organization is of an owner or an admin, and it reads each field that a trigger
// names, also of a contact of another person. So only a personal rule uses this package
const PRIVATE = 'Contacts are private. Only a personal rule can use them.'

const isOfContacts = (ref: unknown) => typeof ref === 'string' && ref.startsWith('contacts:')

const refusal = (field: string) => reject('contacts_private', PRIVATE, { field })

// For each write of a person that leaves a rule on
provideRuleCheck(rule => {
    if (rule.scope === 'personal') return
    if (isOfContacts(rule.trigger_ref)) throw refusal('trigger_ref')
    const actions = (Array.isArray(rule.actions) ? rule.actions : []) as { ref?: unknown }[]
    if (actions.some(action => isOfContacts(action.ref))) throw refusal('actions')
})

// A contact has no field for a user: it belongs to the owner of its book
const contactEvents: TriggerParts = {
    ownerFields: ['book'],
    async owners(record, { db }) {
        const id = textOf(record.book)
        const book = id === null ? null : await db.get('contacts/books', id)
        return book === null ? [] : [book.owner]
    },
    accepts: record => record.kind === 'individual' && (record.deleted_at ?? null) === null,
    // For a rule of the organization that no check saw, such as one of server code. It is the only function of a
    // trigger that knows the scope (`ownerId` is null), and its error ends the run with no value and no action
    fields({ ownerId }) {
        if (ownerId === null) throw new Error(PRIVATE)
        return []
    },
}

provideAutomation('contacts', definitions, {
    server: { db, hooks, rpc },
    schema: shape,
    triggers: { 'contact-added': contactEvents, 'contact-updated': contactEvents },
    actions: {
        'add-contact': {
            async run({ rule, params, owner, write, skip }) {
                if (rule.scope !== 'personal') return skip(PRIVATE)
                const { first_name = '', last_name = '', email = '', company = '' } = params
                if ([first_name, last_name, company].every(name => name.trim() === '')) {
                    return skip('The contact has no name.')
                }
                // `defaultBookOf` has full authority, so a person with no write access would get a book from it
                await requirePackageWrite({ db, reject }, owner, 'contacts')
                const book = await defaultBookOf(db, owner.id)
                const uid = `urn:uuid:${crypto.randomUUID()}`
                const contact = { book, uid, first_name, last_name, email, company }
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
