import { defineManifest } from '@ferrobase/client/manifest'

export default defineManifest({
    name: 'contacts',
    version: '1.0.0',
    description: 'Your personal contacts, private to you',
    // `dav` is a Rust package of the server binary, which the server installs at start. The entry of `dav.addressbooks`
    // in server/carddav.ts needs it as a peer.
    peerVersions: { ferrobase: '>=0.0.1 <1', core: '>=1.0.0 <2', dav: '>=0.0.1 <1' },
    server: 'server/index.ts',
    client: {
        nav: { label: 'Contacts', icon: 'users', order: 10 },
        slots: {
            'core.contactSuggestions': 'components/ContactSuggestions',
            'core.packageKey': 'client/package-key',
        },
    },
})
