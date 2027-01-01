import { z } from '@tinycld/core/client/ui/form'
import { hasCardName, type NameParts } from '../shared/contact-name'

const fields = z.object({
    first_name: z.string().trim(),
    last_name: z.string().trim(),
    email: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.literal('').or(z.email('Invalid email address'))),
    phone: z.string().trim(),
    company: z.string().trim(),
    job_title: z.string().trim(),
    notes: z.string().trim(),
})

export type ContactValues = z.infer<typeof fields>

/** The rules of the form. `stored` is the row that the form changes; a new contact has none. */
export function contactSchemaOf(stored?: NameParts) {
    // The server keeps the name of a card while the first and the last name are empty
    const isNamed = stored !== undefined && hasCardName(stored)
    // A card from a phone can have no first name, so one of the three names the contact
    return fields.superRefine(({ first_name, last_name, company }, ctx) => {
        if (isNamed || first_name || last_name || company) return
        ctx.addIssue({
            code: 'custom',
            path: ['first_name'],
            message: 'Enter a first name, a last name or a company',
        })
    })
}

export const contactSchema = contactSchemaOf()

type Field = keyof ContactValues

export const EMPTY_CONTACT: ContactValues = {
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    company: '',
    job_title: '',
    notes: '',
}

/** The values of the form for a stored row. An input has an empty text for a column with no value. */
export function valuesOf(row: { readonly [K in Field]?: string | null }): ContactValues {
    const values = { ...EMPTY_CONTACT }
    for (const field of Object.keys(values) as Field[]) values[field] = row[field] ?? ''
    return values
}

/** The columns that a save writes: only the given fields, and null for an empty text. */
export function columnsOf<V extends Partial<ContactValues>>(values: V) {
    const entries = Object.entries(values).map(([field, value]) => [field, value || null])
    return Object.fromEntries(entries) as { [K in keyof V]: string | null }
}
