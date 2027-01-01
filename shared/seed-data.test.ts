import { describe, expect, test } from 'vitest'
import {
    CONTACTS,
    LABEL_ASSIGNMENTS,
    LABELS,
    MANY,
    manyContact,
    manyLabels,
    OTHER_CONTACTS,
} from './seed-data'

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

    test('the many contacts have names, UIDs and emails of their own', () => {
        const many = Array.from({ length: MANY.count }, (_, index) => manyContact(index + 1))
        const all = [...ALL, ...many]
        for (const field of ['uid', 'email'] as const) {
            expect(new Set(all.map(contact => contact[field])).size, field).toBe(all.length)
        }
        expect(MANY.count).toBe(5_000)
        const names = many.map(contact => `${contact.first_name} ${contact.last_name}`)
        expect(new Set(names).size).toBe(MANY.count)
        for (const contact of many) {
            expect(contact.email).toBe(contact.email.toLowerCase())
            expect(contact.uid).toMatch(/^urn:uuid:[0-9a-f-]{36}$/)
        }
    })

    test('some of the many contacts have notes, a star or labels', () => {
        const numbers = Array.from({ length: MANY.count }, (_, index) => index + 1)
        const many = numbers.map(manyContact)
        for (const has of [
            many.filter(contact => contact.notes !== ''),
            many.filter(contact => contact.favorite),
            numbers.filter(number => manyLabels(number).length > 0),
        ]) {
            expect(has.length).toBeGreaterThan(0)
            expect(has.length).toBeLessThan(MANY.count / 2)
        }
        const used = new Set(numbers.flatMap(manyLabels))
        expect([...used].sort()).toEqual(LABELS.map(label => label.name).sort())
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
