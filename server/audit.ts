import { hooks } from 'ferrobase:server'
import { auditCollection } from '@tinycld/core/server/audit'

auditCollection({ hooks }, 'contacts/books')

// Each manager reads the audit log, and a manager cannot read the contact
auditCollection({ hooks }, 'contacts/contacts', {
    label: ['full_name'],
    redact: ['notes', 'phone', 'email', 'vcf', 'vcf_mark'],
})
