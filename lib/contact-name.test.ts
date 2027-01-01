import { describe, expect, test } from 'vitest'
// Not beside its module: in a feature, Vitest reads tests only in `lib/` and `server/`
import { displayNameOf, fullNameOf } from '../shared/contact-name'

const person = {
    full_name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '+1 555 0100',
}

describe('fullNameOf', () => {
    test('gives the first and the last name with one space', () => {
        const names = { first_name: ' Ada ', last_name: ' Lovelace ', company: 'Engines' }
        expect(fullNameOf(names)).toBe('Ada Lovelace')
        expect(fullNameOf({ ...names, first_name: null })).toBe('Lovelace')
        expect(fullNameOf({ ...names, last_name: '' })).toBe('Ada')
    })

    test('gives the company when there is no name, and null with nothing', () => {
        expect(fullNameOf({ first_name: ' ', last_name: null, company: ' Engines ' })).toBe(
            'Engines'
        )
        expect(fullNameOf({ first_name: '', last_name: ' ', company: '\t' })).toBeNull()
        expect(fullNameOf({})).toBeNull()
    })
})

describe('displayNameOf', () => {
    test('takes the full name, then the email, then the phone', () => {
        expect(displayNameOf(person)).toBe('Ada Lovelace')
        expect(displayNameOf({ ...person, full_name: null })).toBe('ada@example.com')
        expect(displayNameOf({ ...person, full_name: null, email: '' })).toBe('+1 555 0100')
        expect(displayNameOf({})).toBe('Unnamed contact')
    })

    test('a value of white space only is no value', () => {
        expect(displayNameOf({ ...person, full_name: '  ' })).toBe('ada@example.com')
        expect(displayNameOf({ full_name: ' ', email: '\t', phone: ' 12 ' })).toBe('12')
        expect(displayNameOf({ full_name: ' ', email: ' ', phone: ' ' })).toBe('Unnamed contact')
    })
})
