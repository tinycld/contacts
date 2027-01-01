import { asyncStorage, create, persist } from '@tinycld/core/client/lib/store'

export type SortField = 'first_name' | 'last_name' | 'email' | 'phone' | 'company'
export type SortDirection = 'asc' | 'desc'

interface Focus {
    /** The list that the row is in. Another list starts with no focused row. */
    listKey: string
    index: number
}

interface ContactsUIState {
    /** The row that the keyboard chose, or null before the first press of `j` or `k`. */
    focus: Focus | null
    setFocus: (focus: Focus) => void
    sortField: SortField
    sortDirection: SortDirection
    /** The same field again turns the direction. Another field starts ascending. */
    toggleSort: (field: SortField) => void
}

export const useContactsUIStore = create<ContactsUIState>()(
    persist(
        set => ({
            focus: null,
            setFocus: focus => set({ focus }),
            sortField: 'first_name',
            sortDirection: 'asc',
            toggleSort: field =>
                set(state =>
                    state.sortField === field
                        ? { sortDirection: state.sortDirection === 'asc' ? 'desc' : 'asc' }
                        : { sortField: field, sortDirection: 'asc' }
                ),
        }),
        {
            name: 'tinycld_contacts_ui',
            storage: asyncStorage,
            partialize: state => ({
                sortField: state.sortField,
                sortDirection: state.sortDirection,
            }),
        }
    )
)
