import { z } from '@tinycld/core/client/ui/form'

export const contactSchema = z
    .object({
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
    // A card from a phone can have no first name, so one of the three names the contact
    .superRefine(({ first_name, last_name, company }, ctx) => {
        if (first_name || last_name || company) return
        ctx.addIssue({
            code: 'custom',
            path: ['first_name'],
            message: 'Enter a first name, a last name or a company',
        })
    })

export type ContactValues = z.infer<typeof contactSchema>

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
