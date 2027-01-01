import { hooks } from 'ferrobase:server'
import { auditCollection } from '@tinycld/core/server/audit'

// Each manager reads the audit log, and a manager cannot read a book or a contact of another user. So the log says that a
// change happened, by whom and when, and has no label and no text. Each new text field goes in `redact`.
auditCollection({ hooks }, 'contacts/books', { label: [], redact: ['name', 'description'] })

auditCollection({ hooks }, 'contacts/contacts', {
    label: [],
    redact: [
        'first_name',
        'last_name',
        'full_name',
        'email',
        'phone',
        'company',
        'job_title',
        'notes',
        'uid',
        'dav_name',
        'vcf',
        'vcf_mark',
    ],
})
