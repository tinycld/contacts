import { describe, expect, test } from 'vitest'
import { displayNameOf, fullNameAfter, fullNameOf, hasCardName } from './contact-name'

const mom = { first_name: null, last_name: null, company: null, full_name: 'Mom' }

describe('the name of a card', () => {
    test('stays while the first and the last name are empty', () => {
        const named = fullNameAfter(mom, { ...mom, company: 'Acme' })
        expect(named).toBe('Mom')
        expect(fullNameAfter({ ...mom, company: 'Acme' }, mom)).toBe('Mom')
        expect(displayNameOf({ full_name: named })).toBe('Mom')
    })

    test('a first or a last name replaces it', () => {
        expect(fullNameAfter(mom, { ...mom, first_name: 'Mary' })).toBe('Mary')
        expect(fullNameAfter(mom, { ...mom, last_name: 'Smith' })).toBe('Smith')
    })

    // The same text as the company is the name of the company rule, so it follows the company
    test('a name that the company or a person name gave is not one of a card', () => {
        const company = { ...mom, company: 'Acme', full_name: 'Acme' }
        expect(hasCardName(company)).toBe(false)
        expect(fullNameAfter(company, { ...company, company: 'Bolt' })).toBe('Bolt')
        const person = { ...mom, first_name: 'Ada', full_name: 'Ada' }
        expect(hasCardName(person)).toBe(false)
        expect(fullNameAfter(person, { ...mom, company: 'Acme' })).toBe('Acme')
        expect(hasCardName({ ...mom, full_name: ' ' })).toBe(false)
        expect(hasCardName(mom)).toBe(true)
    })
})

const augusta = {
    first_name: 'Ada',
    last_name: 'Byron',
    company: null,
    full_name: 'Ada Augusta Byron',
}

describe('the full name of a person', () => {
    test('stays while the first and the last name do not change', () => {
        expect(fullNameAfter(augusta, { ...augusta, company: 'Acme' })).toBe('Ada Augusta Byron')
        // An input trims, so white space alone is no change
        expect(fullNameAfter(augusta, { ...augusta, first_name: ' Ada ' })).toBe(
            'Ada Augusta Byron'
        )
    })

    test('a person with no stored full name gets one from the names at the next write', () => {
        for (const full_name of [null, '', ' ']) {
            const unnamed = { ...augusta, full_name }
            expect(fullNameAfter(unnamed, { ...unnamed, company: 'Acme' })).toBe('Ada Byron')
        }
    })

    test('a changed first name makes the full name again', () => {
        expect(fullNameAfter(augusta, { ...augusta, first_name: 'Augusta' })).toBe('Augusta Byron')
    })

    test('a changed last name makes the full name again', () => {
        expect(fullNameAfter(augusta, { ...augusta, last_name: 'King' })).toBe('Ada King')
    })

    test('with both names removed, the company gives the name', () => {
        const cleared = { ...augusta, first_name: null, last_name: null, company: 'Acme' }
        expect(fullNameAfter(augusta, cleared)).toBe('Acme')
    })
})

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
