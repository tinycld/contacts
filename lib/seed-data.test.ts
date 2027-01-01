// Here and not beside the data: Vitest runs no test of the `shared/` folder of a feature
import { describe, expect, test } from 'vitest'
import { CONTACTS, LABEL_ASSIGNMENTS, LABELS, OTHER_CONTACTS } from '../shared/seed-data'

const ALL = [...CONTACTS, ...OTHER_CONTACTS]

describe('the seed data of contacts', () => {
    test('each contact has a name, a UID and an email of its own', () => {
        for (const contact of ALL) {
            expect(`${contact.first_name}${contact.last_name}`).not.toBe('')
            expect(contact.uid).toMatch(/^urn:uuid:[0-9a-f-]{36}$/)
            expect(contact.email).toBe(contact.email.toLowerCase())
        }
        for (const field of ['uid', 'email'] as const) {
            const values = ALL.map(contact => contact[field])
            expect(new Set(values).size, field).toBe(values.length)
        }
        expect(ALL).not.toContainEqual(expect.objectContaining({ email: '' }))
    })

    test('each label of an assignment is there', () => {
        const labels = LABELS.map(label => label.name)
        const names = CONTACTS.map(contact => contact.first_name)
        for (const [name, assigned] of Object.entries(LABEL_ASSIGNMENTS)) {
            expect(names).toContain(name)
            for (const label of assigned) expect(labels).toContain(label)
        }
    })

    test('the owner has 21 contacts, and two of them are deleted', () => {
        expect(CONTACTS).toHaveLength(21)
        expect(CONTACTS.filter(contact => contact.deleted).map(c => c.first_name)).toEqual([
            'Henry',
            'Victor',
        ])
        expect(OTHER_CONTACTS).toHaveLength(2)
    })
})
