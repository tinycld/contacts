import { expect, test } from 'vitest'
import schema from '../schema'
import { shape } from './shape'

const COLLECTIONS = { 'contacts/contacts': 'contacts' } as const

test('the shape of the fields agrees with the schema', () => {
    for (const [address, name] of Object.entries(COLLECTIONS)) {
        const { fields } = schema.compiled.collections[name] ?? {}
        for (const [key, given] of Object.entries(shape[address]?.fields ?? {})) {
            const field = fields?.[key]
            const type = { bool: 'boolean', enum: 'select' }[String(field?.type)] ?? field?.type
            // The compiled schema names a collection of its own package with no package name
            const target = field?.type === 'relation' ? { target: `contacts/${field.target}` } : {}
            const options = field?.type === 'enum' ? { options: field.values } : {}
            const rule = field?.read === undefined ? {} : { hasReadRule: true }
            expect(given, key).toEqual({ type, ...target, ...options, ...rule })
        }
    }
    expect(Object.keys(shape)).toEqual(Object.keys(COLLECTIONS))
})

// A rule of a person reads as the session kind `server`, which gets these two
test('no rule can have the card of a contact', () => {
    const keys = Object.keys(shape['contacts/contacts']?.fields ?? {})
    expect(keys).not.toContain('vcf')
    expect(keys).not.toContain('vcf_mark')
})
