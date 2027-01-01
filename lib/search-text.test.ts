import { describe, expect, test } from 'vitest'
import { searchTextOf, serverSearchOf } from './search-text'

const bytes = (text: string) => new TextEncoder().encode(text).length

describe('serverSearchOf', () => {
    // The interim for G200
    test('one letter after a term stays on the device', () => {
        expect(serverSearchOf('alice.j')).toEqual({ text: 'alice', isPrefix: false })
        expect(serverSearchOf('zoe e\u0301')).toEqual({ text: 'zoe', isPrefix: false })
    })

    test('a longer last term, and a text of one term, go to the server', () => {
        expect(serverSearchOf('alice.jo')).toEqual({ text: 'alice jo', isPrefix: true })
        expect(serverSearchOf('j.')).toEqual({ text: 'j', isPrefix: true })
    })
})

describe('searchTextOf', () => {
    test('an email is one term for each part', () => {
        expect(searchTextOf('carol@example.com')).toBe('carol example com')
    })

    test('a hyphen at the start does not exclude a word', () => {
        expect(searchTextOf('-smith')).toBe('smith')
        expect(searchTextOf('Anne-Marie')).toBe('Anne Marie')
    })

    test('quotes are left out', () => {
        expect(searchTextOf('"acme corp')).toBe('acme corp')
        expect(searchTextOf("O'Connor")).toBe('O Connor')
    })

    test('it has at most 16 terms', () => {
        const words = Array.from({ length: 20 }, (_, index) => `w${index}`)
        expect(searchTextOf(words.join(' '))).toBe(words.slice(0, 16).join(' '))
    })

    test('it has at most 256 bytes, with whole terms', () => {
        const word = 'a'.repeat(100)
        expect(searchTextOf(`${word} ${word} ${word}`)).toBe(`${word} ${word}`)
    })

    test('one very long word is cut at a character', () => {
        const text = searchTextOf('é'.repeat(300))
        expect(text).toBe('é'.repeat(128))
        expect(bytes(text)).toBe(256)
    })

    test('a text of only signs has no term', () => {
        expect(searchTextOf(' @ - " . ')).toBe('')
    })

    test('letters with accents stay, in both forms', () => {
        expect(searchTextOf('Zoë Ångström')).toBe('Zoë Ångström')
        expect(searchTextOf('Zoe\u0308')).toBe('Zoe\u0308')
    })
})
