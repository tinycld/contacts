import { defineSeed, type SeedContext } from '@ferrobase/client/seed'
import {
    BIG_BOOK,
    CONTACTS,
    CROWDED,
    crowdName,
    FAMILY_CONTACTS,
    GONE,
    goneName,
    LABEL_ASSIGNMENTS,
    LABELS,
    MANY,
    manyContact,
    manyLabels,
    OTHER_CONTACTS,
    PAGED,
    pagedName,
    type SeedContact,
} from '@tinycld/contacts/shared/seed-data'

const OWNER = 'user@tinycld.org'
const OTHER = 'collaborator@tinycld.org'

export default defineSeed(async ctx => {
    // A server that nobody has set up
    if (ctx.env === 'firstrun') return
    const owner = await userOf(ctx, OWNER)
    const ids = await putContacts(ctx, await putBook(ctx, OWNER, owner), CONTACTS)
    await putLabels(ctx, owner, ids)
    if (ctx.env === 'test-many-contacts') await putManyContacts(ctx, owner)
    // `test-setup-alone` has only the owner
    const other = await ctx.users.get(OTHER)
    if (other === null) return
    await putContacts(ctx, await putBook(ctx, OTHER, other.id), OTHER_CONTACTS)
    if (ctx.env === 'test-lists') await putListCases(ctx, owner, other.id)
    if (ctx.env === 'test-contacts-names') await putPhoneName(ctx, owner)
    if (ctx.env === 'test-contacts-bigbook') await putBigBook(ctx, owner)
    if (ctx.env === 'test-contacts-pages') await putPagedContacts(ctx)
    if (ctx.env === 'test-contacts-crowd') await putCrowdedLabel(ctx)
    if (ctx.env === 'test-contacts-deleted') await putGoneContacts(ctx, owner)
})

// A transaction has 1 s of CPU, and its hooks have limits of their own
const MANY_AT_ONCE = 100

// For `tests/measure/`. Thousands of `ctx.put` are one transaction each, so these rows go in batches with `ctx.db`. The
// seed does not own them: a second run finds a batch and leaves it
async function putManyContacts(ctx: SeedContext, owner: string) {
    const book = await putBook(ctx, OWNER, owner)
    for (let first = 1; first <= MANY.count; first += MANY_AT_ONCE) {
        if (await ctx.db.get('contacts/contacts', ctx.id(`contact:many${first}`))) continue
        const last = Math.min(first + MANY_AT_ONCE - 1, MANY.count)
        await ctx.db.transaction(async tx => {
            for (let number = first; number <= last; number += 1) {
                const id = ctx.id(`contact:many${number}`)
                await tx.create('contacts/contacts', { id, book, ...manyContact(number) })
                for (const name of manyLabels(number)) {
                    await tx.create('core/label_assignments', {
                        id: ctx.id(`assignment:many${number}:${name}`),
                        label: ctx.id(`label:${name}`),
                        user: owner,
                        collection: 'contacts/contacts',
                        record_id: id,
                    })
                }
            }
        })
    }
}

// For `contacts-books.spec.ts`
async function putBigBook(ctx: SeedContext, owner: string) {
    const book = ctx.id('book:big')
    await ctx.put('contacts/books', { id: book, owner, name: BIG_BOOK.name })
    // As `putManyContacts`: in batches, and a second run finds a batch and leaves it
    for (let first = 1; first <= BIG_BOOK.count; first += MANY_AT_ONCE) {
        if (await ctx.db.get('contacts/contacts', ctx.id(`contact:big${first}`))) continue
        const last = Math.min(first + MANY_AT_ONCE - 1, BIG_BOOK.count)
        await ctx.db.transaction(async tx => {
            for (let number = first; number <= last; number += 1) {
                const id = ctx.id(`contact:big${number}`)
                const first_name = `Big${String(number).padStart(3, '0')}`
                const uid = `urn:uuid:00000000-0000-4000-d000-${String(number).padStart(12, '0')}`
                await tx.create('contacts/contacts', { id, book, first_name, uid })
            }
        })
    }
}

// For `contacts-delete.spec.ts`: a long Deleted
async function putGoneContacts(ctx: SeedContext, owner: string) {
    const contacts: SeedContact[] = Array.from({ length: GONE.count }, (_, index) => {
        const number = index + 1
        return {
            first_name: goneName(number),
            last_name: '',
            email: `gone${number}@example.com`,
            phone: '',
            company: '',
            job_title: '',
            notes: '',
            favorite: false,
            uid: `urn:uuid:00000000-0000-4000-e000-${String(number).padStart(12, '0')}`,
            deleted: { day: { days: -1 }, time: '+10h' },
        }
    })
    await putContacts(ctx, await putBook(ctx, OWNER, owner), contacts)
}

// For `contacts-names.spec.ts`: a contact as a phone makes it, with only a full name. The server keeps that name only
// for a write that has a card. The form trims a phone, so a save that writes this untouched one would change it
async function putPhoneName(ctx: SeedContext, owner: string) {
    const uid = 'urn:uuid:00000000-0000-4000-b000-000000000001'
    await ctx.put('contacts/contacts', {
        id: ctx.id('contact:phone-name'),
        book: await putBook(ctx, OWNER, owner),
        uid,
        full_name: 'Mom',
        phone: ' 555-0000 ',
        vcf: `BEGIN:VCARD\r\nVERSION:4.0\r\nUID:${uid}\r\nFN:Mom\r\nEND:VCARD\r\n`,
    })
}

// For `contacts-crowd.spec.ts`: a label with more contacts than its view shows
async function putCrowdedLabel(ctx: SeedContext) {
    const { email, label, second, count } = CROWDED
    const { id: user } = await ctx.users.create({
        email,
        password: 'TestUser1234!',
        name: 'Crowded Person',
        role: 'member',
    })
    const book = await putBook(ctx, email, user)
    const labelId = ctx.id(`label:${label.name}`)
    await ctx.put('core/labels', { id: labelId, ...label, scope: 'personal', user })
    const secondId = ctx.id(`label:${second.name}`)
    await ctx.put('core/labels', { id: secondId, ...second, scope: 'personal', user })
    // In batches, as `putManyContacts`: with one transaction for each of these rows, the servers that start at the same
    // time are not ready in the time of a test. Each contact has three rows, so a batch has fewer contacts
    const atOnce = MANY_AT_ONCE / 2
    for (let first = 1; first <= count; first += atOnce) {
        if (await ctx.db.get('contacts/contacts', ctx.id(`contact:crowd${first}`))) continue
        const last = Math.min(first + atOnce - 1, count)
        await ctx.db.transaction(async tx => {
            for (let number = first; number <= last; number += 1) {
                const id = ctx.id(`contact:crowd${number}`)
                await tx.create('contacts/contacts', {
                    id,
                    book,
                    first_name: crowdName(number),
                    uid: `urn:uuid:00000000-0000-4000-a000-${String(number).padStart(12, '0')}`,
                })
                await tx.create('core/label_assignments', {
                    id: ctx.id(`assignment:crowd${number}`),
                    label: labelId,
                    user,
                    collection: 'contacts/contacts',
                    record_id: id,
                })
                await tx.create('core/label_assignments', {
                    id: ctx.id(`assignment:second:crowd${number}`),
                    label: secondId,
                    user,
                    collection: 'contacts/contacts',
                    record_id: id,
                })
            }
        })
    }
}

// For `contacts-pages.spec.ts`
async function putPagedContacts(ctx: SeedContext) {
    const { email, label } = PAGED
    const { id: user } = await ctx.users.create({
        email,
        password: 'TestUser1234!',
        name: 'Paged Person',
        role: 'member',
    })
    const contacts = Array.from({ length: PAGED.count }, (_, index) => {
        const number = index + 1
        return {
            first_name: pagedName(number),
            last_name: '',
            email: `paged${number}@example.com`,
            phone: '',
            company: '',
            job_title: '',
            notes: '',
            favorite: number === PAGED.favorite,
            uid: `urn:uuid:00000000-0000-4000-9000-${String(number).padStart(12, '0')}`,
        }
    })
    const ids = await putContacts(ctx, await putBook(ctx, email, user), contacts)
    const labelId = ctx.id(`label:${label.name}`)
    await ctx.put('core/labels', { id: labelId, ...label, scope: 'personal', user })
    await ctx.put('core/label_assignments', {
        id: ctx.id('assignment:paged'),
        label: labelId,
        user,
        collection: 'contacts/contacts',
        record_id: ids.get(pagedName(PAGED.labelled)) ?? '',
    })
}

// For `contacts-access.spec.ts`: a second book, and a user who only reads
async function putListCases(ctx: SeedContext, owner: string, reader: string) {
    const book = ctx.id('book:family')
    await ctx.put('contacts/books', { id: book, owner, name: 'Family' })
    await putContacts(ctx, book, FAMILY_CONTACTS)
    await ctx.put('core/org_pkg_access', {
        id: ctx.id('access:reader'),
        user: reader,
        pkg: 'contacts',
        access: 'readonly',
    })
}

async function userOf(ctx: SeedContext, email: string) {
    const user = await ctx.users.get(email)
    if (user === null) throw new Error(`the seed of core makes ${email}`)
    return user.id
}

async function findDefaultBook(ctx: SeedContext, owner: string) {
    const [book] = await ctx.db.find('contacts/books', {
        where: { default_for: { _eq: owner } },
        fields: ['id'],
        limit: 1,
    })
    return book?.id ?? null
}

// The unique index on `default_for`: the hook made a book since the read
const isTaken = (error: unknown) =>
    error instanceof Error && 'code' in error && error.code === 'conflict'

// The hook of a new user can run before the seed of this package, or during it. A book of the hook is not one of the seed,
// and `put` refuses such a row. So the seed then uses that book, and changes nothing of it
async function putBook(ctx: SeedContext, email: string, owner: string) {
    const id = ctx.id(`book:${email}`)
    const found = await findDefaultBook(ctx, owner)
    // A later run puts the book of the seed again: else the seed deletes it
    if (found !== null && found !== id) return found
    try {
        await ctx.put('contacts/books', { id, owner, default_for: owner, name: 'Contacts' })
        return id
    } catch (error) {
        if (!isTaken(error)) throw error
        const made = await findDefaultBook(ctx, owner)
        if (made === null) throw error
        return made
    }
}

// An id of the seed is one for each environment, and a UID is one for all. So after a run of another environment, the
// book has the contact with its old id. A run keeps the rows of another environment, and the server takes a UID one time
// in the live rows of a book, so the old row goes first. These UIDs are of the seed only
async function freeUid(ctx: SeedContext, book: string, uid: string, id: string) {
    const old = await ctx.db.find('contacts/contacts', {
        where: { book: { _eq: book }, uid: { _eq: uid }, id: { _neq: id } },
        fields: ['id'],
    })
    for (const row of old) await ctx.db.delete('contacts/contacts', row.id)
}

/** Gives the ids by first name. */
async function putContacts(ctx: SeedContext, book: string, contacts: readonly SeedContact[]) {
    const ids = new Map<string, string>()
    for (const { deleted, ...values } of contacts) {
        const id = ctx.id(`contact:${values.email}`)
        const deletedAt = deleted ? ctx.clock.at(deleted.time, ctx.clock.dayAt(deleted.day)) : null
        await freeUid(ctx, book, values.uid, id)
        await ctx.put('contacts/contacts', { id, book, ...values, deleted_at: deletedAt })
        ids.set(values.first_name, id)
    }
    return ids
}

async function putLabels(ctx: SeedContext, user: string, contacts: Map<string, string>) {
    for (const { name, color } of LABELS) {
        const id = ctx.id(`label:${name}`)
        await ctx.put('core/labels', { id, name, color, scope: 'personal', user })
    }
    for (const [firstName, names] of Object.entries(LABEL_ASSIGNMENTS)) {
        const record = contacts.get(firstName)
        if (record === undefined) throw new Error(`the seed has no contact ${firstName}`)
        for (const name of names) {
            await ctx.put('core/label_assignments', {
                id: ctx.id(`assignment:${firstName}:${name}`),
                label: ctx.id(`label:${name}`),
                user,
                collection: 'contacts/contacts',
                record_id: record,
            })
        }
    }
}
