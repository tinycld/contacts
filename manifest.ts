import { defineManifest } from '@ferrobase/client/manifest'

export default defineManifest({
    name: 'contacts',
    version: '1.0.0',
    description: 'Your personal contacts, private to you',
    peerVersions: { ferrobase: '>=0.0.1 <1', core: '>=1.0.0 <2' },
    server: 'server/index.ts',
    client: {
        nav: { label: 'Contacts', icon: 'users', order: 10 },
    },
})
