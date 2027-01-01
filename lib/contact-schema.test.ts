import { hexToRgba } from '@tinycld/core/shared/lib/color-utils'
import { describe, expect, it } from 'vitest'
import { columnsOf, contactSchema, valuesOf } from './contact-schema'

const blank = {
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    company: '',
    job_title: '',
    notes: '',
}

const NEEDS_NAME = 'Enter a first name, a last name or a company'

describe('contactSchema', () => {
    it('needs a first name, a last name or a company', () => {
        const result = contactSchema.safeParse(blank)
        expect(result.error?.issues.map(issue => [issue.path, issue.message])).toEqual([
            [['first_name'], NEEDS_NAME],
        ])
    })

    it('accepts a valid contact', () => {
        const result = contactSchema.safeParse({
            ...blank,
            first_name: 'Ada',
            last_name: 'Lovelace',
            email: 'ada@example.com',
        })
        expect(result.success).toBe(true)
    })

    it('a company alone is enough', () => {
        expect(contactSchema.safeParse({ ...blank, company: 'Analytical' }).success).toBe(true)
        expect(contactSchema.safeParse({ ...blank, last_name: 'Lovelace' }).success).toBe(true)
    })

    it('only white space is not enough', () => {
        const result = contactSchema.safeParse({
            ...blank,
            first_name: '   ',
            last_name: ' ',
            company: '\t',
        })
        expect(result.error?.issues[0]?.path).toEqual(['first_name'])
    })

    it('trims every free-text field and makes the email lower case', () => {
        const result = contactSchema.parse({
            first_name: '  Ada ',
            last_name: ' Lovelace ',
            email: ' Ada@Example.com ',
            phone: ' 555 ',
            company: ' Analytical ',
            job_title: ' Engineer ',
            notes: ' hello ',
        })
        expect(result).toEqual({
            first_name: 'Ada',
            last_name: 'Lovelace',
            email: 'ada@example.com',
            phone: '555',
            company: 'Analytical',
            job_title: 'Engineer',
            notes: 'hello',
        })
    })

    it('accepts a blank or whitespace-only email as empty', () => {
        const result = contactSchema.parse({ ...blank, first_name: 'Ada', email: '   ' })
        expect(result.email).toBe('')
    })

    it('rejects an invalid email', () => {
        const result = contactSchema.safeParse({ ...blank, first_name: 'Ada', email: 'nope' })
        expect(result.success).toBe(false)
        expect(result.error?.issues[0]?.path).toEqual(['email'])
    })
})

describe('the values of the form', () => {
    it('gives an empty text for a column with no value', () => {
        expect(valuesOf({ first_name: 'Ada', last_name: null })).toEqual({
            ...blank,
            first_name: 'Ada',
        })
    })

    it('saves an empty text as null, and only the given fields', () => {
        expect(columnsOf({ first_name: 'Ada', phone: '' })).toEqual({
            first_name: 'Ada',
            phone: null,
        })
    })
})

describe('cross-package import from @tinycld/core', () => {
    it('resolves a core util', () => {
        expect(hexToRgba('#ffffff', 0.5)).toBe('rgba(255, 255, 255, 0.5)')
    })
})
