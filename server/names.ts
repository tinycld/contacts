// What the server gives to each write of a contact. Only `before` hooks: contacts go in large numbers
import { hooks, reject } from 'ferrobase:server'
import { fullNameOf } from '../shared/contact-name'

const CONTACTS = 'contacts/contacts'
// The parts of a name, and the full name that they give
const NAME_FIELDS = ['first_name', 'last_name', 'company', 'full_name'] as const

type Names = { readonly [K in (typeof NAME_FIELDS)[number]]?: string | null }

// An empty text and no value are the same name
const isChanged = (record: Names, old: Names) =>
    NAME_FIELDS.some(field => (record[field] ?? '') !== (old[field] ?? ''))

function requireUid(uid: string) {
    if (uid.trim() === '') {
        throw reject('uid_required', 'A contact needs a UID.', { field: 'uid' })
    }
}

// A write with a new card is one of CardDAV, and the full name of the card stays. In each other write the server gives
// the full name: a client cannot choose it. A form can send the old value back, so the write is not refused
hooks.before(CONTACTS, 'create', ({ record }) => {
    requireUid(record.uid)
    record.updated = Date.now()
    if (!record.vcf) record.full_name = fullNameOf(record)
})

// A web edit of another field keeps the full name, which can be the one of a card from a phone
hooks.before(CONTACTS, 'update', ({ record, old }) => {
    requireUid(record.uid)
    record.updated = Date.now()
    if (record.vcf === old.vcf && isChanged(record, old)) record.full_name = fullNameOf(record)
})
