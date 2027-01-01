import type { FieldShape, SchemaShape } from '@tinycld/core/server/automation/registry'

const text: FieldShape = { type: 'text' }

/**
 * The fields that the rules use. Server code cannot import the value of `schema.ts`, so a test compares the two.
 *
 * Never `vcf` or `vcf_mark`: core gives a rule each small field of this list when a record is too large to read.
 */
export const shape: SchemaShape = {
    'contacts/contacts': {
        fields: {
            book: { type: 'relation', target: 'contacts/books' },
            first_name: text,
            last_name: text,
            email: text,
            phone: text,
            company: text,
            job_title: text,
            favorite: { type: 'boolean' },
            notes: text,
            kind: { type: 'select', options: ['individual', 'group'] },
            deleted_at: { type: 'date' },
        },
    },
}
