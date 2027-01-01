import { asyncStorage, create, persist } from '@tinycld/core/client/lib/store'
import { DEFAULT_SORT, type SortDirection, type SortField, savedSortOf } from '../lib/sort'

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
            ...DEFAULT_SORT,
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
            merge: (saved, state) => ({ ...state, ...savedSortOf(saved) }),
        }
    )
)
