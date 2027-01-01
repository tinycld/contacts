import { describe, expect, test } from 'vitest'
import { type ContactFilter, filterContacts } from './filter-contacts'

type Row = ContactFilter['contacts'][number]

function contact(over: Partial<Row> & { id: string }): Row {
    return {
        book: 'main',
        first_name: '',
        last_name: '',
        email: '',
        company: '',
        favorite: false,
        deleted_at: null,
        ...over,
    }
}

const alice = contact({
    id: 'alice',
    first_name: 'Alice',
    last_name: 'Smith',
    email: 'alice@example.com',
    favorite: true,
})
const bob = contact({
    id: 'bob',
    first_name: 'Bob',
    last_name: 'Jones',
    email: 'bob@globex.io',
    company: 'Globex',
    book: 'family',
})
const carol = contact({
    id: 'carol',
    first_name: 'Carol',
    last_name: 'Nguyen',
    email: 'carol@initech.dev',
    favorite: true,
})
const dave = contact({ id: 'dave', first_name: 'Dave', deleted_at: 1_700_000_000_000 })

const everyone = [alice, bob, carol]
const ids = (input: Partial<ContactFilter>) =>
    filterContacts({ contacts: everyone, ...input }).map(row => row.id)

describe('filterContacts', () => {
    test('with no scope it gives the live contacts', () => {
        expect(ids({ contacts: [alice, bob, carol, dave] })).toEqual(['alice', 'bob', 'carol'])
    })

    test('the Deleted view has only deleted contacts', () => {
        expect(ids({ contacts: [alice, dave], view: 'deleted' })).toEqual(['dave'])
    })

    test('favorites, a label and a book each narrow the list', () => {
        expect(ids({ view: 'favorites' })).toEqual(['alice', 'carol'])
        expect(ids({ labelIds: new Set(['bob']) })).toEqual(['bob'])
        expect(ids({ bookId: 'family' })).toEqual(['bob'])
    })

    test('one letter matches the name, the email and the company', () => {
        expect(ids({ letter: 'a' })).toEqual(['alice', 'carol'])
        expect(ids({ letter: 'x' })).toEqual(['alice', 'bob'])
        expect(ids({ letter: '  ' })).toEqual(['alice', 'bob', 'carol'])
    })

    test('the found ids narrow the list and keep its order', () => {
        expect(ids({ foundIds: new Set(['carol', 'alice']) })).toEqual(['alice', 'carol'])
        expect(ids({ foundIds: new Set() })).toEqual([])
    })

    test('a scope also holds for the found ids', () => {
        const foundIds = new Set(['alice', 'bob'])
        expect(ids({ foundIds, view: 'favorites' })).toEqual(['alice'])
        expect(ids({ foundIds, labelIds: new Set(['bob']) })).toEqual(['bob'])
    })
})
