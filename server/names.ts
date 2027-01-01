// What the server gives to each write of a contact. Only `before` hooks: contacts go in large numbers
import { hooks, reject } from 'ferrobase:server'
import { fullNameOf } from '../lib/contact-name'

const CONTACTS = 'contacts/contacts'
const NAME_PARTS = ['first_name', 'last_name', 'company'] as const

type NameParts = { readonly [K in (typeof NAME_PARTS)[number]]?: string | null }

// An empty text and no value are the same name
const isRenamed = (record: NameParts, old: NameParts) =>
    NAME_PARTS.some(part => (record[part] ?? '') !== (old[part] ?? ''))

function requireUid(uid: string) {
    if (uid.trim() === '') {
        throw reject('uid_required', 'A contact needs a UID.', { field: 'uid' })
    }
}

// A write with a new card is one of CardDAV, and the full name of the card stays
hooks.before(CONTACTS, 'create', ({ record }) => {
    requireUid(record.uid)
    record.updated = Date.now()
    if (!record.vcf && isRenamed(record, {})) record.full_name = fullNameOf(record)
})

hooks.before(CONTACTS, 'update', ({ record, old }) => {
    requireUid(record.uid)
    record.updated = Date.now()
    if (record.vcf === old.vcf && isRenamed(record, old)) record.full_name = fullNameOf(record)
})
