// What the server gives to each write of a contact. Only `before` hooks: contacts go in large numbers
import { hooks, reject, type Tx } from 'ferrobase:server'
// By the name of the package: a relative import would make the file server code, and the app imports it too
import { fullNameAfter, fullNameOf } from '@tinycld/contacts/shared/contact-name'

const CONTACTS = 'contacts/contacts'
// The parts of a name, and the full name that they give
const NAME_FIELDS = ['first_name', 'last_name', 'company', 'full_name'] as const

type Names = { readonly [K in (typeof NAME_FIELDS)[number]]?: string | null }

// An empty text and no value are the same name
const isChanged = (record: Names, old: Names) =>
    NAME_FIELDS.some(field => (record[field] ?? '') !== (old[field] ?? ''))

// A filter has no compare that ignores the case, so `address-lookup.ts` needs one case. A CardDAV write has it already
function normalizeEmail(record: { email?: string | null }) {
    if (record.email) record.email = record.email.trim().toLowerCase()
}

function requireUid(uid: string) {
    if (uid.trim() === '') {
        throw reject('uid_required', 'A contact needs a UID.', { field: 'uid' })
    }
}

// A UID is one time in the live rows of a book. No unique index can say this: a deleted contact keeps its UID, and a
// phone can then send the same card again
async function requireFreeUid(
    db: Pick<Tx, 'find'>,
    contact: { id: string; book: string; uid: string }
) {
    const [other] = await db.find(CONTACTS, {
        where: {
            book: { _eq: contact.book },
            uid: { _eq: contact.uid },
            deleted_at: { _is_null: true },
            id: { _neq: contact.id },
        },
        fields: ['id'],
        limit: 1,
    })
    if (other !== undefined) {
        throw reject('uid_taken', 'This address book already has this contact.', { field: 'uid' })
    }
}

// A write with a new card is one of CardDAV, and the full name of the card stays. In each other write the server gives
// the full name: a client cannot choose it. A form can send the old value back, so the write is not refused
hooks.before(CONTACTS, 'create', async ({ record, db }) => {
    requireUid(record.uid)
    if (record.deleted_at === null) await requireFreeUid(db, record)
    normalizeEmail(record)
    record.updated = Date.now()
    if (!record.vcf) record.full_name = fullNameOf(record)
})

// A web edit keeps the full name of a card from a phone until the first or the last name changes, see `fullNameAfter`
hooks.before(CONTACTS, 'update', async ({ record, old, db }) => {
    requireUid(record.uid)
    // `dav` does not write the UID of a stored card again, so the row and the card would then differ
    if (record.vcf === old.vcf && record.uid !== old.uid) {
        throw reject('uid_fixed', 'The UID of a contact cannot change.', { field: 'uid' })
    }
    const isNewInBook =
        old.deleted_at !== null || record.book !== old.book || record.uid !== old.uid
    if (record.deleted_at === null && isNewInBook) await requireFreeUid(db, record)
    normalizeEmail(record)
    record.updated = Date.now()
    if (record.vcf === old.vcf && isChanged(record, old)) {
        record.full_name = fullNameAfter(old, record)
    }
})
