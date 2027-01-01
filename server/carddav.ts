// The address books of each user for CardDAV, at `/dav/card/...` and at the alias `/contacts`. The page of this package is
// at `/a/contacts`, not at the alias. At the alias, `dav` takes a request only when it is not a GET or a HEAD, or when it
// has Basic: the app answers all others.
import { registries } from 'ferrobase:server'

registries.provide('dav.addressbooks', {
    name: 'contacts',
    aliases: ['/contacts'],
    // The first one is the version of a card of the web
    versions: ['4.0', '3.0'],
    parent: {
        collection: 'contacts/books',
        owner: 'owner',
        name: 'name',
        description: 'description',
    },
    objects: {
        collection: 'contacts/contacts',
        parent: 'book',
        raw: 'vcf',
        mark: 'vcf_mark',
        href: 'dav_name',
        deletedAt: 'deleted_at',
        modified: 'updated',
        index: {
            uid: 'uid',
            fullName: 'full_name',
            givenName: 'first_name',
            familyName: 'last_name',
            email: 'email',
            phone: 'phone',
            org: 'company',
            title: 'job_title',
            note: 'notes',
            kind: 'kind',
        },
    },
})
