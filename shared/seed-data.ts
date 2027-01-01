// The data of the seed. The seed, the unit test and the specs read it
import type { DaySpec, SeedInterval } from '@ferrobase/client/seed'

export interface SeedContact {
    first_name: string
    last_name: string
    email: string
    phone: string
    company: string
    job_title: string
    favorite: boolean
    notes: string
    uid: string
    /** A contact of Deleted: when it went there. */
    deleted?: { day: DaySpec; time: SeedInterval }
}

export const LABELS = [
    { name: 'Work', color: '#3949ab' },
    { name: 'Personal', color: '#43a047' },
    { name: 'Important', color: '#d81b60' },
] as const

/** By first name. Specs assert that these contacts have these labels. */
export const LABEL_ASSIGNMENTS: Record<string, readonly string[]> = {
    Alice: ['Work', 'Important'],
    Bob: ['Work'],
    Carol: ['Work', 'Important'],
    Eva: ['Work'],
    Frank: ['Personal'],
    Grace: ['Work'],
    Isabelle: ['Work'],
}

const uid = (number: number) =>
    `urn:uuid:00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

/** The contacts of `user@tinycld.org`. */
export const CONTACTS: readonly SeedContact[] = [
    {
        first_name: 'Alice',
        last_name: 'Johnson',
        email: 'alice.johnson@example.com',
        phone: '(555) 123-4567',
        company: 'Acme Corp',
        job_title: 'Product Manager',
        favorite: true,
        notes: 'Met at the annual conference.',
        uid: uid(1),
    },
    {
        first_name: 'Bob',
        last_name: 'Smith',
        email: 'bob.smith@example.com',
        phone: '(555) 234-5678',
        company: 'Globex Inc',
        job_title: 'Software Engineer',
        favorite: false,
        notes: '',
        uid: uid(2),
    },
    {
        first_name: 'Carol',
        last_name: 'Williams',
        email: 'carol.w@example.com',
        phone: '(555) 345-6789',
        company: 'Initech',
        job_title: 'VP of Sales',
        favorite: true,
        notes: 'Key partner contact.',
        uid: uid(3),
    },
    {
        first_name: 'David',
        last_name: 'Brown',
        email: 'david.brown@example.com',
        phone: '',
        company: 'Umbrella LLC',
        job_title: 'Designer',
        favorite: false,
        notes: '',
        uid: uid(4),
    },
    {
        first_name: 'Eva',
        last_name: 'Martinez',
        email: 'eva.m@example.com',
        phone: '(555) 567-8901',
        company: 'Acme Corp',
        job_title: 'CTO',
        favorite: false,
        notes: 'Introduced by Alice.',
        uid: uid(5),
    },
    {
        first_name: 'Frank',
        last_name: 'Lee',
        email: 'frank.lee@example.com',
        phone: '(555) 678-9012',
        company: '',
        job_title: 'Freelance Consultant',
        favorite: true,
        notes: '',
        uid: uid(6),
    },
    {
        first_name: 'Grace',
        last_name: 'Kim',
        email: 'grace.kim@example.com',
        phone: '(555) 789-0123',
        company: 'Stark Industries',
        job_title: 'Marketing Director',
        favorite: false,
        notes: '',
        uid: uid(7),
    },
    {
        first_name: 'Henry',
        last_name: 'Taylor',
        email: 'henry.t@example.com',
        phone: '(555) 890-1234',
        company: 'Wayne Enterprises',
        job_title: 'Accountant',
        favorite: false,
        notes: 'Old vendor contact.',
        uid: uid(8),
        deleted: { day: { days: -3 }, time: '+10h' },
    },
    {
        first_name: 'Isabelle',
        last_name: 'Nguyen',
        email: 'isabelle.nguyen@example.com',
        phone: '(555) 901-2345',
        company: 'Acme Corp',
        job_title: 'UX Researcher',
        favorite: false,
        notes: 'Works closely with Alice on user studies.',
        uid: uid(9),
    },
    {
        first_name: 'James',
        last_name: "O'Connor",
        email: 'james.oconnor@example.com',
        phone: '(555) 012-3456',
        company: 'Globex Inc',
        job_title: 'DevOps Lead',
        favorite: true,
        notes: '',
        uid: uid(10),
    },
    {
        first_name: 'Karen',
        last_name: 'Patel',
        email: 'karen.patel@example.com',
        phone: '(555) 111-2233',
        company: 'Soylent Corp',
        job_title: 'Head of HR',
        favorite: false,
        notes: 'Handles vendor onboarding.',
        uid: uid(11),
    },
    {
        first_name: 'Leo',
        last_name: 'Chen',
        email: 'leo.chen@example.com',
        phone: '(555) 222-3344',
        company: 'Stark Industries',
        job_title: 'Data Scientist',
        favorite: false,
        notes: '',
        uid: uid(12),
    },
    {
        first_name: 'Maria',
        last_name: 'Santos',
        email: 'maria.santos@example.com',
        phone: '(555) 333-4455',
        company: 'Cyberdyne Systems',
        job_title: 'QA Manager',
        favorite: true,
        notes: 'Met at QA Summit 2025.',
        uid: uid(13),
    },
    {
        first_name: 'Nathan',
        last_name: 'Wright',
        email: 'nathan.wright@example.com',
        phone: '',
        company: 'Wayne Enterprises',
        job_title: 'Legal Counsel',
        favorite: false,
        notes: '',
        uid: uid(14),
    },
    {
        first_name: 'Olivia',
        last_name: 'Fernandez',
        email: 'olivia.f@example.com',
        phone: '(555) 444-5566',
        company: 'Initech',
        job_title: 'Sales Director',
        favorite: false,
        notes: 'Reports to Carol Williams.',
        uid: uid(15),
    },
    {
        first_name: 'Paul',
        last_name: 'Anderson',
        email: 'paul.anderson@example.com',
        phone: '(555) 555-6677',
        company: '',
        job_title: 'Independent Contractor',
        favorite: false,
        notes: '',
        uid: uid(16),
    },
    {
        first_name: 'Quinn',
        last_name: 'Rivera',
        email: 'quinn.r@example.com',
        phone: '(555) 666-7788',
        company: 'Umbrella LLC',
        job_title: 'Frontend Developer',
        favorite: false,
        notes: 'Works with David on the design system.',
        uid: uid(17),
    },
    {
        first_name: 'Rachel',
        last_name: 'Moore',
        email: 'rachel.moore@example.com',
        phone: '(555) 777-8899',
        company: 'Globex Inc',
        job_title: 'Product Designer',
        favorite: true,
        notes: '',
        uid: uid(18),
    },
    {
        first_name: 'Sam',
        last_name: 'Hoffman',
        email: 'sam.hoffman@example.com',
        phone: '(555) 888-9900',
        company: 'Soylent Corp',
        job_title: 'Backend Engineer',
        favorite: false,
        notes: '',
        uid: uid(19),
    },
    {
        first_name: 'Tina',
        last_name: 'Park',
        email: 'tina.park@example.com',
        phone: '(555) 999-0011',
        company: 'Cyberdyne Systems',
        job_title: 'Program Manager',
        favorite: false,
        notes: 'Coordinates cross-team initiatives.',
        uid: uid(20),
    },
    {
        first_name: 'Victor',
        last_name: 'Huang',
        email: 'victor.huang@example.com',
        phone: '',
        company: 'Acme Corp',
        job_title: 'Security Engineer',
        favorite: false,
        notes: '',
        uid: uid(21),
        deleted: { day: { days: -10 }, time: '+10h' },
    },
]

/** The contacts of `collaborator@tinycld.org`: a spec sees that they are not in the list of the owner. */
export const OTHER_CONTACTS: readonly SeedContact[] = [
    {
        first_name: 'Wanda',
        last_name: 'Ortiz',
        email: 'wanda.ortiz@example.com',
        phone: '(555) 121-3434',
        company: 'Hooli',
        job_title: 'Office Manager',
        favorite: false,
        notes: '',
        uid: uid(101),
    },
    {
        first_name: 'Xavier',
        last_name: 'Bell',
        email: 'xavier.bell@example.com',
        phone: '(555) 565-7878',
        company: 'Vehement Capital',
        job_title: 'Analyst',
        favorite: false,
        notes: '',
        uid: uid(102),
    },
]

/**
 * A user of the environment `test-contacts-pages`, with more contacts than one page of the list has. Their first names
 * sort by their number. One favorite and one labelled contact are on the second page.
 */
export const PAGED = {
    email: 'pages@tinycld.org',
    count: 220,
    favorite: 215,
    labelled: 218,
    label: { name: 'Far away', color: '#3949ab' },
} as const

export const pagedName = (number: number) => `Paged${String(number).padStart(3, '0')}`

/** Four digits, so that the names of the contacts of `CROWDED` sort by their number. */
export const crowdName = (number: number) => `Crowd${String(number).padStart(4, '0')}`

/**
 * A user of the environment `test-contacts-crowd`, with two labels on each of more contacts than the label view shows. No contact name
 * has a word of a label name. The list of all of them has more rows than one window of the server (1,000).
 */
export const CROWDED = {
    email: 'crowd@tinycld.org',
    count: 1050,
    label: { name: 'Green team', color: '#43a047' },
    second: { name: 'Night shift', color: '#3949ab' },
} as const

/**
 * The contacts that `user@tinycld.org` has more of in Deleted, only in the environment `test-contacts-deleted`: more than
 * the screen shows, so that the list uses its rows again.
 */
export const GONE = { count: 40 } as const

export const goneName = (number: number) => `Gone${String(number).padStart(2, '0')}`

/** A second book of `user@tinycld.org` that is too large to delete, only in the environment `test-contacts-bigbook`. */
export const BIG_BOOK = { name: 'Big book', count: 251 } as const

/** The contacts of a second book of `user@tinycld.org`, only in the environment `test-lists`. */
export const FAMILY_CONTACTS: readonly SeedContact[] = [
    {
        first_name: 'Yara',
        last_name: 'Stone',
        email: 'yara.stone@example.com',
        phone: '',
        company: '',
        job_title: '',
        favorite: false,
        notes: '',
        uid: uid(201),
    },
]

const MANY_FIRST_NAMES = (
    'Ada Amir Anna Bela Boris Cara Chen Dara Dmitri Elena Emil Farah Felix Gita Goran Hana Hugo Ines Ivan ' +
    'Jana Jonas Kaito Karin Lars Lena Marek Mira Nadia Nils Olga Omar Petra Pavel Qadir Rosa Ruben Sana ' +
    'Sven Tara Timo Uma Ulric Vera Viktor Wim Wren Yusuf Yara Zoran Zita'
).split(' ')

const MANY_LAST_NAMES = (
    'Abbott Acker Adler Ahmed Albers Amsel Arndt Avila Baird Barta Bauer Beck Berg Blum Boone Brandt Braun ' +
    'Busch Carver Cerny Cole Conti Cruz Dahl Dalton Decker Diaz Dietz Doyle Dubois Eder Egger Ellis Engel ' +
    'Faber Falk Fink Fischer Flores Frank Franz Frey Fuchs Gale Garza Geier Gold Graf Gross Gruber Haas Hahn ' +
    'Hale Hartl Haupt Heller Hess Hirsch Hoff Holm Horn Huber Hunt Ito Jager Jahn Jensen Jung Kade Kahn Kaiser ' +
    'Keller Kern Kirby Klein Koch Kohl Kolar Kraus Kruger Kuhn Lang Lantos Lehmann Lorenz Lutz Maas Mahler ' +
    'Maier Marx Meyer Moreau Moser Nagel Neumann Novak Oster Pohl Reuter Roth'
).split(' ')

const MANY_COMPANIES = ['', 'Acme Corp', 'Globex Inc', 'Initech', 'Umbrella LLC', 'Hooli']
const MANY_JOBS = ['', 'Designer', 'Software Engineer', 'Product Manager', 'Analyst']

/**
 * The contacts that `user@tinycld.org` has more of, only in the environment `test-many-contacts`. The measure of
 * `tests/measure/` uses them.
 */
export const MANY = { count: MANY_FIRST_NAMES.length * MANY_LAST_NAMES.length } as const

const pick = (values: readonly string[], index: number) => values[index % values.length] ?? ''

/** Contact `number`, from 1 to `MANY.count`. Each number gives another name and email. */
export function manyContact(number: number): SeedContact {
    const index = number - 1
    const first_name = pick(MANY_FIRST_NAMES, index)
    const last_name = pick(MANY_LAST_NAMES, Math.floor(index / MANY_FIRST_NAMES.length))
    return {
        first_name,
        last_name,
        email: `${first_name}.${last_name}.${number}@example.com`.toLowerCase(),
        phone: `(555) ${String(number).padStart(7, '0')}`,
        company: pick(MANY_COMPANIES, index),
        job_title: pick(MANY_JOBS, index),
        favorite: number % 11 === 0,
        notes: number % 7 === 0 ? `Met ${first_name} at a conference.` : '',
        uid: `urn:uuid:00000000-0000-4000-c000-${String(number).padStart(12, '0')}`,
    }
}

/** The names of the labels of contact `number` of `MANY`. */
export function manyLabels(number: number): string[] {
    const steps = [5, 10, 50]
    return LABELS.filter((_, index) => number % (steps[index] ?? 0) === 0).map(label => label.name)
}
