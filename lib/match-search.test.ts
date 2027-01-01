import { describe, expect, test } from 'vitest'
import { matchesSearch } from './match-search'

const zoe = {
    full_name: 'Zoé Smith-Jones',
    email: 'zoe.j@example.com',
    phone: '(555) 123-4567',
    company: 'Acme Corp',
    job_title: 'Data Scientist',
    notes: null,
}

const matches = (typed: string) => matchesSearch(zoe, typed)

describe('matchesSearch', () => {
    test('the last term is the start of a word', () => {
        expect(matches('sci')).toBe(true)
        expect(matches('s')).toBe(true)
        expect(matches('cientist')).toBe(false)
    })

    test('each term before the last one is a whole word', () => {
        expect(matches('data sci')).toBe(true)
        expect(matches('dat scientist')).toBe(false)
    })

    test('accents and capitals do not count', () => {
        expect(matches('ZOE')).toBe(true)
        expect(matches('zoé')).toBe(true)
    })

    test('an email address can skip a word', () => {
        expect(matches('zoe@example.com')).toBe(true)
    })

    test('the terms can be in different fields', () => {
        expect(matches('acme smith 4567')).toBe(true)
    })

    test('a text of signs alone finds nothing', () => {
        expect(matches('@@')).toBe(false)
    })
})
