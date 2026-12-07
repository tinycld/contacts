# contacts

Personal address book per user, with a native CardDAV endpoint so any standards-compliant address book client (Apple Contacts, GNOME Contacts / Evolution, DAVx5, Thunderbird) can read and write the same records.

A feature package for the [tinycld](https://tinycld.org/) ecosystem. Lives as a standalone git repo alongside the [`tinycld`](https://tinycld.org/) app shell and other sibling feature packages (`drive`, `mail`, `calendar`, `calc`, `text`, `google-takeout-import`). `@tinycld/core` is the shared runtime/UI library, nested inside the `tinycld` shell repo at `tinycld/core/` and imported as `@tinycld/core`.

## What it does

Stores contacts in a single `contacts` PocketBase collection, owned by the user who created them. CardDAV exposes the same collection at `/dav/contacts/` (and at the older `/contacts/`) as a single address book per user.

User-facing features:

- **Per-user address book** — contacts are owned by a `users` record (the `owner` relation), and PocketBase access rules (`@request.auth.disabled != true && owner = @request.auth.id`) enforce that other users can't see them and that a suspended account can't reach its own. CardDAV honors the same scope.
- **Rich contact fields** — `first_name` (required), `last_name`, `company`, `job_title`, `email` (one), `phone` (one), `notes` (an `editor`-type field, edited in the app as plain text), `favorite` flag. A contact's avatar is core's `Avatar` (initials with a deterministic color) — contact records carry no avatar image and there is nothing to upload. (The Directory view below lists deployment *users*, which do have uploaded avatars, resolved through core's `useAvatarUrl`.)
- **Favorites** — toggle a star; the **Favorites** sidebar view filters to starred contacts.
- **Soft delete with restore and permanent delete** — `deleted_at` is the source of truth; soft-deleted contacts move to a **Deleted** sidebar view; permanent delete removes the row, the FTS entry, and the vcard_uid.
- **Labels** — colored tags that live in `core`'s `labels` / `label_assignments` collections and work across packages. Contacts contributes nothing to the label system itself; it consumes core's `useLabels`, `useLabelMutations`, and `LabelManagerDialog`. A `label_assignments` row has `(record_id, collection, label, user)`, so a label's meaning is consistent across mail, contacts, etc.
- **Directory** — a separate sidebar view (`/a/contacts/directory`) listing the deployment's **users** (read from the local `users` collection — not PB `expand`, so a freshly-added user resolves from the optimistic store immediately), with role badges (owner / admin / member). Guests and disabled accounts are excluded — a share-link guest holds no org standing and a disabled account can't sign in. Users with no email are skipped too. With more than 5 members the view shows its own search box, which matches name or email on the client. This is read-only and orthogonal to the contact list — there's no "save member to contacts" action.
- **Search** — SQLite FTS5 across `first_name`, `last_name`, `email`, `company`, `phone`, and `notes` (HTML-stripped). Porter stemmer for English, prefix matches (typing `joh` matches `john`, `johnson`) via `"term"*` syntax. **Not indexed**: `job_title`, `favorite`, labels, `deleted_at`. Contacts has no search route of its own: it registers a source with core's federated `GET /api/search`, so the same index serves the contacts screen's search box (scoped with `pkg=contacts`), the cross-app search palette (`/` anywhere in the app, or a `contacts:` scope chip), and `tinycld contacts search`. The source never returns soft-deleted rows, so search matches the sidebar's main-list view; the Deleted view filters client-side.
- **Stable vCard identity** — every contact has a `vcard_uid`. A new UID is always `urn:uuid:` + a UUID v4, the form RFC 6350 recommends, whatever path creates the contact (see [vcard_uid generation and dedup](#vcard_uid-generation-and-dedup)). A partial unique index (`WHERE vcard_uid != ''`) guarantees uniqueness without breaking the empty-string fallback. This is how [Google Takeout import](https://tinycld.org/docs), vCard file import, and CardDAV re-syncs dedupe instead of creating duplicates.
- **vCard file export / import** — `GET /api/contacts/export` streams the caller's live contacts as one `.vcf`; `POST /api/contacts/import` upserts a `.vcf` on `UID`. Both are OAuth-bearer API routes (`server/vcard_endpoints.go`) that reuse the CardDAV field map, and they exist for the CLI's `export` / `import` commands — there is no in-app UI for them.
- **CardDAV** — full read-write CardDAV server at `/dav/contacts/`, served via `github.com/emersion/go-webdav/carddav` over HTTP Basic auth. It is mounted from Go (`carddav.Register` in `server/register.go`), not declared in `manifest.ts`; the Source sets `Prefix: "/dav/contacts"` and `Aliases: ["/contacts"]`. A single address book is exposed per user, at `/dav/contacts/u/ab/default/`. `/contacts/` is where the tree mounted before the move under `/dav`; it still serves the full protocol, with hrefs under `/contacts/`, so a client set up against it keeps syncing. Both prefixes are claimed in core's DAV prefix registry. There's a `/.well-known/carddav` redirect to `/dav/contacts/` for auto-discovery.
- **Sorting** — on desktop the Name / Email / Phone column headers sort the list; at phone width a **Sort by** menu offers first name, last name, email, phone, and company. The choice is saved (`stores/contacts-ui-store.ts`). Sorting applies to the local list, not to server search results, which keep their ranked order.
- **Pull to refresh** — at phone width, pulling the list down reloads all data (core's `refreshAllData`).
- **Sidebar actions** — besides the views and labels: **+ Create contact**, a gear that opens core's `LabelManagerDialog`, **Connect a device** (opens the `contacts:carddav` help topic), and **Help** (this package's help).
- **Keyboard shortcuts** — `t o` jumps to Contacts; `j` / `k` navigate the list; `Enter` opens the focused contact; `c` creates a new one.
- **Realtime updates** — edits made anywhere (web UI, mobile UI, CardDAV client) appear in other open sessions within seconds via PocketBase's built-in collection-realtime subscriptions, consumed through `useLiveQuery` from `@tanstack/react-db` (core's `useMyLiveQuery` wraps it) over `pbtsdb` collections, which hold one realtime subscription per query.
- **Audit logging** — every contact mutation goes through `core/audit`, labeled with the contact's first + last name.

## Automation rules

Contacts publishes two triggers and one action to the automation-rules engine:

- **`contacts:contact-added`** — "A contact is added". A `contacts` create. Condition fields: `first_name`, `last_name`, `email`, `phone`, `company`, `job_title`, `favorite`.
- **`contacts:contact-updated`** — "A contact changes". An update watching exactly `first_name`, `last_name`, `email`, `phone`, `company`, `job_title`, `favorite`, and `notes`. It deliberately excludes `vcard_uid` and `deleted_at`, so a CardDAV sync assigning an internal identifier, or a soft delete, does not count as a change.
- **`contacts:add-contact`** — "Add a contact". A `kind: 'record-op'` action: a create with `first_name`, `last_name`, `email`, and `company` params. `owner` is set from the engine's `{ context: 'owner' }`.

Contacts ships **no** `server/automation.go` at all. Because `contacts.owner` is a direct relation to `users`, the engine's owner auto-detection resolves personal-rule scoping with no Go resolver needed — the simplest possible case for a package joining the rules system.

The add-contact action does not check for duplicates: a rule saving every sender will save the same person once per message.

Rules are declared with `automation: { definitions: 'automation' }` in `manifest.ts` plus a `"./automation"` entry in the `package.json` exports map; the catalog lives in `tinycld/contacts/automation.ts`. In-app help is `help/rules.md`. See [Automation rules](https://tinycld.org/docs/automation-rules) and [the automation anatomy reference](https://tinycld.org/docs/anatomy/automation).

## Theory of operations

The short version: contacts is a single `contacts` PocketBase collection plus a SQLite FTS5 virtual table that mirrors it. Access control is enforced via PocketBase's `@request.auth.disabled != true && owner = @request.auth.id` rule. The generic Go — the CardDAV protocol server + vCard codec, the FTS index sync + query, and the federated search endpoint — lives once in core (`tinycld.org/core/{carddav,fts,search}`); contacts' `server/` drives it with a contacts-shaped config (`register.go`), registers a search source (`search_source.go`) and its OAuth scopes (`oauth_scopes.go`), registers an address-book lookup (`addressbook_lookup.go`) that tells other packages whether an email address is in a user's live contacts, adds the `vcard_uid` autogen hook, and mounts the two vCard file routes (`vcard_endpoints.go`). The CardDAV adapter authenticates via HTTP Basic, scopes everything to the authenticated user's id as the `owner`, and translates between vCards and `contacts` records.

```
┌──────────────────────────────────────────────────────────────────────┐
│  Client (React Native / web)                                         │
│                                                                      │
│   Sidebar  ContactList  ContactDetail  ContactForm  LabelManagerDialog│
│                       │                                              │
│                       ▼                                              │
│   useLiveQuery (TanStack DB) on pbtsdb collections                   │
│   +  useLabels / useLabelMutations (core)                            │
│                       │                                              │
│                       ▼                                              │
│   PocketBase REST + realtime subscriptions ──────┐                   │
└──────────────────────────────────────────────────┼───────────────────┘
                                                   │
┌──────────────────────────────────────────────────┼───────────────────┐
│  Server (Go, PocketBase + tinycld.org/core)      │                   │
│                                                  ▼                   │
│   Collections                                                        │
│     contacts            ── @request.auth.disabled != true            │
│                            && owner = @request.auth.id               │
│     fts_contacts        ── FTS5 virtual table                        │
│                                                                      │
│   Hooks (register.go + core/fts)                                     │
│     OnRecordCreate(contacts):              auto-generate vcard_uid   │
│     OnRecordAfter{Create,Update,Delete}Success: sync fts_contacts    │
│                                                                      │
│   Search (search_source.go → core/search)                            │
│     GET    /api/search?pkg=contacts   (core's federated endpoint;    │
│                                        contacts registers a Source)  │
│                                                                      │
│   API endpoints (vcard_endpoints.go)                                 │
│     GET    /api/contacts/export    (contacts:read,  .vcf download)   │
│     POST   /api/contacts/import    (contacts:write, .vcf upsert)     │
│                                                                      │
│   CardDAV                                                            │
│     ANY    /dav/contacts  /  /dav/contacts/{path...}                  │
│     ANY    /contacts  /  /contacts/{path...}       (older alias)      │
│     GET    /.well-known/carddav → 301 /dav/contacts/                  │
└──────────────────────────────────────────────────────────────────────┘
```

### Ownership model

`contacts.owner` is a relation straight to `users`. The collection's PocketBase access rules are *all* `@request.auth.disabled != true && owner = @request.auth.id` (set by `pb-migrations/1830000000_exclude_disabled_from_contacts.js`):

- **list / view** — only your contacts come back.
- **create** — you can only insert rows whose `owner` is your own user id.
- **update / delete** — only on your own contacts.
- **suspended accounts** — the `disabled != true` clause denies every operation to a disabled user. Core's guard only blocks token *issuance*, so without it a token minted before the suspension would keep working until it expired.

This is a hard isolation: there is no admin / owner / superuser path through the regular API that returns someone else's contacts. Two paths bypass the REST layer: CardDAV scopes every lookup by `owner` in its own queries and asks PocketBase's rule engine to judge each write (and `davauth` checks the disabled flag on every request), and the vCard export/import routes are raw `e.Router` routes, so `vcard_endpoints.go` scopes every query by `owner` and gates both with `requireEnabledAuth`, which re-reads `disabled` from the live user record.

### CardDAV authorization (the manual filter)

`github.com/emersion/go-webdav/carddav` uses the `Backend` interface, which calls core's `carddav.Backend` methods directly — it doesn't speak PocketBase's REST API, so it doesn't pass through the collection rules. Every `Backend` method except `CreateAddressBook` / `DeleteAddressBook` (which return an error without authenticating) resolves the caller via `davauth.Authenticate`; the object methods then scope by owner in their own query (`ownerId` is bound to the authenticated user's id):

- **List / query** (`ListAddressObjects`) — the Source's `ListFilter`, `owner = {:ownerId} && deleted_at = ''`.
- **One object by path** — `lookupObjectByPath` filters on `vcard_uid = {:uid} && owner = {:ownerId}`. `GET` and `DELETE` go through `resolveObjectByPath`, which also answers 404 when the record carries the Source's `SoftDeleteField` (`deleted_at`). `PUT` calls `lookupObjectByPath` directly, because it must see the trashed row, and answers 404 itself when the row is trashed (`src.isTrashed`). So a contact in the Deleted view is absent by path, as it is absent from the listing, and a `PUT` does not create a new contact with the UID of a trashed one; restore it in the app first.
- **Writes** — `PUT` and `DELETE` are refused with 403 when the user's `org_pkg_access` level for contacts is read-only (`requirePkgWrite`). A `PUT` then saves in a transaction and asks the collection's own create / update rule (`CanAccessRecord`) to admit it, so the write is judged by the same rule as the REST API. A `DELETE` sets `deleted_at` through the same authorized save, judged by the update rule. A Source with no `SoftDeleteField` hard-deletes, judged by the delete rule.

The route handler in core's `carddav/register.go` does the HTTP-Basic challenge (sending `WWW-Authenticate: Basic realm="TinyCld CardDAV"` on missing or bad creds). Credentials are `bcrypt`-verified by the shared `davauth` package against the `users` collection. The sign-in name is the username or an `@` address that a package resolves to its owner (for example, a mailbox address on the org's own mail domain), not the account email. An app password is always accepted. The account password is refused when MFA is on or required for the account, and when an admin-set password must be changed first (`help/carddav.md` tells users with two-step verification to use an app password). `davauth.WithRequestCache` memoizes the result for the request's lifetime, so a PROPFIND that fans out into many backend calls runs bcrypt once, not once per call. Repeated failures from one source are refused with HTTP 429 before spending bcrypt.

### CardDAV paths

The path layout is hand-rolled rather than auto-derived from the carddav library, so client behavior is predictable. The paths below are under `/dav/contacts`; under the `/contacts` alias the same paths answer with `/contacts` in front, and every href in a response stays under the prefix the client asked on:

- `/dav/contacts/u/` — `CurrentUserPrincipal`. Returned to clients that ask "who am I?".
- `/dav/contacts/u/ab/` — `AddressBookHomeSetPath`. The collection of address books.
- `/dav/contacts/u/ab/default/` — the caller's single address book (`Name = "Contacts"`). Its objects are the contacts the authenticated user owns.
- `/dav/contacts/u/ab/default/<vcard_uid>.vcf` — individual contact path. the file name is the contact's `vcard_uid` as stored: `urn:uuid:…` for a UID TinyCld generated, or the `UID` a CardDAV client or an imported file supplied. Contacts made in the app before UIDs were unified keep their bare-UUID UID (and so their path); lookup is by the stored value.

`CreateAddressBook` and `DeleteAddressBook` return errors — there is exactly one book per user and the set can't be mutated from a CardDAV client.

### vCard mapping

The translation is intentionally one-of-each-field, not full multi-value vCard:

| TinyCld field | vCard field | Notes |
|---|---|---|
| `first_name`, `last_name` | `N` (and `FN` for display) | `N` is `lastName;firstName;;;` |
| `email` | `EMAIL` | one only |
| `phone` | `TEL` | one only |
| `company` | `ORG` | |
| `job_title` | `TITLE` | |
| `notes` | `NOTE` | value copied as-is in both directions; only the FTS index strips HTML |
| `vcard_uid` | `UID` | stable across exports |
| `updated` (autodate) | `REV` | UTC, `20060102T150405Z` format |

Import (CardDAV `PUT` and `POST /api/contacts/import`, both via core's `ApplyVCardToRecord`) sets a mapped field only when the card's value is non-empty, so a property removed in a CardDAV client, or a card without it, leaves the TinyCld value in place. The name follows the same rule: `N:;John;;;` sets `first_name` and keeps `last_name`. When `N` is missing or has no given and no family part, `FN` is split at the first space; a one-word `FN` sets first name and leaves last name unchanged. A consequence: a CardDAV client cannot clear a field by sending it empty (a `PUT` is not applied as a full replacement); clear it in TinyCld instead.

`favorite`, `deleted_at`, and label assignments are TinyCld-side metadata and don't map to vCard. A contact starred in TinyCld will not be starred in Apple Contacts after a CardDAV sync — vCard has no native "favorite" concept.

When a vCard *with multiple* `EMAIL` / `TEL` entries is `PUT` from a client, only the first of each lands in TinyCld (the SDK call `card.Value(vcard.FieldEmail)` returns the first value of the multi-value field). This is a known asymmetry; if the user later edits the contact in TinyCld and the CardDAV client picks up the change, the additional values get dropped on the round-trip.

### vcard_uid generation and dedup

Every generated UID has the one form `urn:uuid:<UUID v4>`. The app's create form (`screens/new.tsx`) sets `vcard_uid` itself, to `urn:uuid:` + `crypto.randomUUID()`. For any other create that arrives without one (the CLI's `add`, seed data, other REST clients), `OnRecordCreate("contacts")` runs before persistence and stamps `vcard_uid = "urn:uuid:" + uuid.NewString()`. CardDAV `PUT` and vCard file import stamp the same `urn:uuid:` form in their own code when a card has no `UID`. Older contacts made in the app hold a bare UUID; they are not rewritten, because a new UID would move the contact to a new CardDAV path on every synced client and stop a re-import of an earlier export from matching it. Every lookup is by the stored value, so both forms work. This guarantees:

- Every contact has a UID, whatever path created it.
- CardDAV `PUT`s that supply their own `UID` (the normal case) are honored verbatim.
- vCard file imports (`POST /api/contacts/import`) upsert on `UID` within the caller's own book, so re-importing your own export updates rather than duplicates. A card carrying a UID that belongs to *another* user's contact gets a fresh UID and creates a new row — the unique index is global, so honoring it would let whoever imported a card first block everyone else.
- Google Takeout imports that carry their own UIDs round-trip cleanly: re-importing the same export finds the existing row with a `vcard_uid = {:uid}` filter and skips it instead of creating a duplicate.

A backfill loop in the `_add_vcard_uid` migration assigns UIDs to pre-existing rows. The unique index is partial (`WHERE vcard_uid != ''`) so the migration's two-step backfill (column-add followed by row-update) doesn't violate uniqueness mid-flight.

### Soft delete

`deleted_at` is an optional `Date` field. The migration that added it (`1712000004`) also indexed it. Three states matter:

- **Empty string** — live contact. The default for new rows.
- **A timestamp** — soft-deleted. Hidden from the main list, Favorites, and label views. Shown in the **Deleted** sidebar entry. Soft deletes still write to FTS (the row is updated, not deleted); the search source filters them out (`IncludeDeleted: false`), and the Deleted view's own search box filters client-side (`hooks/filter-contacts.ts`). A contact soft-deleted from a search result leaves the results at once: the screen shows a hit only while the live list holds its row. A CardDAV `DELETE` is a soft delete too: it sets `deleted_at` (the Source's `SoftDeleteField`), so the contact moves to the Deleted view and CardDAV listings stop showing it.
- **Hard delete (row gone)** — only from the Deleted view or from `tinycld contacts rm --permanent`. On desktop the row's hover action is "Delete permanently". At phone width a Deleted row shows a ⋯ menu with **Restore** and **Delete permanently** (on web and native; a phone browser has no hover and no swipe). On native a row also swipes to show actions: **Restore** / **Delete** in the Deleted view, and **Delete** (soft) / **Edit** / **Star** on live rows. Every permanent-delete action opens the same confirmation ("Permanently delete …? This cannot be undone.") first. The desktop soft delete asks too ("It moves to Deleted, where you can restore it."); it does not use core's `ConfirmTrash`, whose text promises removal after 30 days, because nothing purges deleted contacts. Removes the row, the FTS entry (via core/fts's `OnRecordAfterDeleteSuccess` hook), and the `vcard_uid`. There's no recovery path from this state.

Audit-log entries are retained even after permanent delete.

### FTS5 index

`fts_contacts` is a SQLite FTS5 virtual table with columns `(record_id UNINDEXED, first_name, last_name, email, company, phone, notes)` and `tokenize='porter unicode61'`. The sync hooks come from `core/fts`, bound from the `fts.Config` in `register.go`:

- **After create / update** — `syncRecord` does a `DELETE WHERE record_id = ?` (idempotent upsert) followed by an `INSERT`. The `notes` column is indexed with `Strip: true`, so core's `html.PlainText` reduces its HTML to plain text (entities decoded, `script` / `style` dropped) before indexing.
- **After delete** — `syncRecord` drops the row.

There is deliberately **no** `GET /api/contacts/search`: `register.go` calls `fts.RegisterSync` (index-sync hooks only) rather than `fts.Register`, which would also mount a per-package route. Querying goes through core's federated `GET /api/search`. `search_source.go` registers a `search.Source` (slug `contacts`, scope `contacts:read`) whose `Search` callback runs `fts.Search` against the same `ftsConfig`: core's sanitizer strips FTS5 special characters, splits on whitespace, wraps each term in double quotes and adds a `*` suffix for prefix matching, then queries `fts_contacts MATCH '"term1"* "term2"* ...'` joined back to `contacts`, scoped to rows whose `owner` is the caller's user id and excluding soft-deleted rows. The source maps each hit to a palette row (`title` = name or email, `subtitle` = email, `meta` = company) and also carries the raw columns (`first_name` / `last_name` / `email` / `phone` / `company` / `favorite`) in `fields`, for `tinycld contacts search`, whose table shows first and last name in their own columns, and for `--json` callers. The contacts screen reads only each hit's id: it shows the live row with that id from its own live list (`hooks/filter-contacts.ts`), in the server's ranked order, so an edit, a star or a delete shows at once, and a hit with no live row (soft-deleted or deleted since the search) is dropped. The screen does not re-sort these results. It deliberately does **not** emit a `snippet()`/highlight column — that would wrap raw user-entered contact data in `<mark>` tags and hand an XSS vector to any client that rendered it.

Three readers share this one implementation: the contacts screen's search box (`hooks/useContactSearch.ts` calls `/api/search` with `{ q, pkg: 'contacts' }` for queries of 2+ characters), the cross-app search palette, and `tinycld contacts search`. Paging (`limit` / `offset`) and result caps are core's `/api/search` contract, not something this package sets. `bindings.go` additionally exposes the same `fts.Search` to server-side TS hooks as `$contacts.search(userId, { q, limit, offset, includeDeleted })`.

### Labels (consumed from core)

Labels live in core. The schema is:

- `labels` — `(id, name, color, user)`. Owned by a user.
- `label_assignments` — `(id, record_id, collection, label, user)`. Labels can be assigned to records in *any* collection by reference (untyped FK).

Contacts uses both:

- The sidebar queries `label_assignments` filtered by `collection='contacts'` to compute per-label contact counts.
- The sidebar renders core's `LabelManagerDialog` (creating / renaming / deleting labels); the contact detail screen uses `useLabelMutations()` to assign and unassign them.
- A sidebar label entry opens the list with a `label=<labelId>` route param. `screens/index.tsx` reads it with `useLocalSearchParams` and passes it to `useContactList` as `activeLabelId`. The hook keeps only contacts that have a `label_assignments` row (`collection='contacts'`, the current user) for that label. The filter is client-side (`hooks/filter-contacts.ts`).

Labels are shared with any other package that uses core's label system (mail, for example). Deleting a label removes every assignment row referencing it, across all packages — there is no cascade scoped to a single collection.

### Realtime updates

Contacts has no custom WebSocket layer. PocketBase ships with a built-in realtime channel over server-sent events; the screens read through `useLiveQuery` from `@tanstack/react-db` (core's `useMyLiveQuery` wraps it), and the `pbtsdb` collection behind each query subscribes to the rows that query asks for and replays changes. The effect is that:

- Editing a contact in tab A immediately updates tab B.
- A CardDAV client `PUT`ing a contact causes the web UI to pick it up on the next realtime tick (typically <1 s).
- An audit-log change doesn't propagate this way — audit lives in a separate viewer outside contacts' surface.

### Audit

`audit.RegisterCollection(app, "contacts", ...)` wires contacts into core's audit subsystem. The `ExtractLabel` callback builds each audit row's label from `first_name` + `last_name`; since `first_name` is required by the schema, every contact has a non-empty audit label.

## Platform support

| Feature                              | Web | iPad |
|--------------------------------------|-----|------|
| List / view contacts                 | ✅  | ✅   |
| Create / edit / delete               | ✅  | ✅   |
| Favorites                            | ✅  | ✅   |
| Labels                               | ✅  | ✅   |
| Soft delete + restore                | ✅  | ✅   |
| Permanent delete                     | ✅  | ✅   |
| Directory                            | ✅  | ✅   |
| FTS search                           | ✅  | ✅   |
| Sort list                            | ✅ column headers | ✅ (Sort by menu at phone width) |
| Pull to refresh                      | —   | ✅ (phone width) |
| `j` / `k` / Enter / `c` shortcuts    | ✅  | external keyboard only |
| CardDAV mount                        | OS-native (Apple Contacts, DAVx5, Thunderbird, Evolution) | — |
| Realtime updates                     | ✅  | ✅   |

iPhone (small phone screens) isn't supported yet.

## Server package layout

```
server/
    register.go              Register — audit config, the core/fts config
                             (index sync only, via fts.RegisterSync), the
                             core/carddav Source, the search source, OAuth and
                             address-book lookup registration, and the
                             vcard_uid autogen hook
    addressbook_lookup.go    the core/addressbook lookup: is this email in the
                             owner's live contacts (case-insensitive)
    oauth_scopes.go          oauth.RegisterPackage input: contacts:read /
                             contacts:write, the collections and routes they gate
    search_source.go         the search.Source behind GET /api/search?pkg=contacts
    vcard_endpoints.go       GET /api/contacts/export, POST /api/contacts/import
                             (raw routes: owner scoping + requireEnabledAuth by hand)
    bindings.go              $contacts.* JS binding for server-side TS hooks
    *_test.go                tests: addressbook_lookup, disabled_rls,
                             oauth_scopes, search_source, vcard_endpoints
    go.mod, go.sum           the tinycld.org/packages/contacts module
    go.work, go.work.sum     local workspace file (gitignored) that points the
                             module at the workspace's core and PocketBase
```

The heavy, generic Go lives once in core: the CardDAV protocol server + vCard codec at `tinycld/core/server/carddav/`, the FTS5 index sync + query at `tinycld/core/server/fts/`, and the federated search endpoint at `tinycld/core/server/search/`. This package contributes the field maps, the search source, the address-book lookup, and the two vCard file routes.

Go module: `tinycld.org/packages/contacts`. Imports `tinycld.org/core/{addressbook,audit,carddav,coreserver,fts,oauth,search}`. `server/go.mod` has no `replace` lines. A standalone `go build` / `go test` in `server/` resolves core through the generated, gitignored `server/go.work`; the assembled build lists this module in the app shell's generated `tinycld/server/go.work` and takes core from the `replace` lines in `tinycld/server/go.mod`.

## Client package layout

```
manifest.ts                     package manifest, at the repo root (slug, nav, routes,
                                search, automation, cli, hooks, collections,
                                migrations, seed, tests, help, server)
tinycld/contacts/
    sidebar.tsx                 + Create contact, Contacts / Favorites / Directory /
                                Deleted, Labels (gear → LabelManagerDialog),
                                Connect a device, Help
    search-adapter.ts           palette onSelect → router (row shaping is server-side)
    automation.ts               trigger + action catalog for rules
    collections.ts              contacts pbtsdb registration (label_assignments is core-owned)
    types.ts                    ContactsSchema (merged into MergedSchema)
    seed.ts                     sample data
    screens/
        _layout.tsx             FrozenSlideStack wrapper for the route group
        index.tsx               main list (filter / label / search aware)
        directory.tsx           directory view of the deployment's users, with role badges
        [id].tsx                contact detail editor
        new.tsx                 create form
    components/
        ContactForm             shared between new + detail screens
        contactSchema.ts        zod schema (single source of truth for validation)
        ContactRow              list row with star + actions
        ContactAvatar           re-exports core's Avatar
    hooks/
        useContactList          list + filters + mutations (favorite / delete / restore)
        filter-contacts.ts      pure scope + search filtering (unit-tested)
        useContactSearch        /api/search?pkg=contacts hook
        useContactsShortcuts    j / k / Enter / c
    stores/
        contacts-ui-store       zustand: sort field + direction (persisted),
                                keyboard focus index (transient)
```

## Command line

This package contributes its own command group to the `tinycld` binary. The Go source lives in `cli/` and is declared by a `cli` block in `manifest.ts` naming the Go module. The OAuth scopes it needs (`contacts:read` for list/search/show/export, `contacts:write` for add/edit/rm/import) are registered from the Go server by `server/oauth_scopes.go` via `oauth.RegisterPackage`, not by the manifest. The server cross-compiles the binary; users download it from **Settings → About**.

Eight commands, under `tinycld contacts` (or the `contact` group alias):

```sh
tinycld contacts list       # alias ls; --favorites | --trashed (mutually exclusive), --limit N
tinycld contacts search     # federated /api/search scoped to pkg=contacts; --limit N
tinycld contacts show       # alias view
tinycld contacts add        # aliases new, create
tinycld contacts edit       # aliases update, set; --restore undoes a soft delete
tinycld contacts rm         # aliases delete, remove; soft delete; --permanent is the only hard delete
tinycld contacts export     # vCard to stdout unless --out FILE
tinycld contacts import     # upserts on the vCard UID
```

`add` and `edit` share one field flag set (`cli/fields.go`): `--first`, `--last`, `--email`, `--phone`, `--company`, `--title`, `--notes`, `--favorite`. `--first` is required by `add`; `edit` sends only the flags actually passed, so `--notes ""` clears a field and an unmentioned field is left alone.

`rm` is a soft delete — the round trip is `list --trashed` then `edit --restore`; `--permanent` is the only hard delete, and it confirms first (`--yes` skips the prompt). `import` upserts on the vCard UID, so re-importing updates rather than duplicating. `export` writes vCard to stdout unless `--out` is given; if the target file already exists it asks before overwriting, which `--yes` also skips.

In-app help is `help/command-line.md`. See [the command line tool](https://tinycld.org/docs/command-line-tool) and the [CLI reference](https://tinycld.org/docs/reference/cli-reference).

## Development

This package is a member of the TinyCld npm workspace. Clone the workspace
members as siblings under one root, then install at the **workspace root** (never
inside a member — members carry no `node_modules` of their own):

```sh
# Assemble the root and clone the members you want. `tinycld` is the app shell
# and carries @tinycld/core nested at tinycld/core — it is not a separate clone.
mkdir ~/code/tinycld && cd ~/code/tinycld
npx @tinycld/bootstrap@latest --assemble-only --with contacts

# Install at the WORKSPACE ROOT — links members + runs the generator (postinstall)
pnpm install

# Run the full stack (Expo + PocketBase behind a proxy)
cd tinycld && pnpm run dev
```

## Standalone checks

Run checks from **inside this package** — they scope to this package only:

```sh
cd ~/code/tinycld/contacts
pnpm run typecheck   # tsc against this package's tsconfig (extends the shared base)
pnpm run test        # vitest, this package's tests/ only
pnpm run check       # biome lint + typecheck + unit
pnpm run test:e2e    # Playwright against the app shell's live stack
```

These scripts delegate to `tinycld-pkg` (the `@tinycld/package-scripts` workspace
member): it locates the app shell, then runs the scoped command with the shell's
toolchain (so `@tinycld/core/*` imports, the `~/*` source alias, and the uniwind
type augmentation all resolve). No app-shell knowledge required.

To run checks across **every** member at once, from the app shell:

```sh
cd ~/code/tinycld/tinycld
pnpm run pkg:check      # biome lint + typecheck + unit, every member, with a per-package summary
pnpm run pkg:test:unit  # unit only, every member
pnpm run pkg:test:e2e   # e2e, every member with a Playwright project
```

## CI

`.github/workflows/ci.yml` (in this repo) assembles a workspace around the
checkout with `npx @tinycld/bootstrap@latest --assemble-only`, runs `pnpm install`
at the root, then `pnpm exec tinycld-pkg check` — biome lint + tsc + vitest for this
package only, exactly what you'd run locally. A separate `e2e` job runs
`pnpm exec tinycld-pkg test:e2e`.

## Package anatomy

- `manifest.ts` — single source of truth for capabilities (routes, nav, sidebar, search, automation, cli, hooks, collections, migrations, seed, tests, server module, help). CardDAV is not a manifest capability: `server/register.go` mounts it from Go (`carddav.Register`)
- `package.json` — name and exports map; framework deps are not declared here (devDependencies only — the workspace root provides them)
- `tsconfig.json` — typecheck config (a thin extend of core's `tsconfig.package-base.json`, at `tinycld/core/`)
- `pb-migrations/` — PocketBase migrations (symlinked into the app shell's server on `packages:generate`)
- `pb-hooks/` — server-side TS hooks (`*.pb.ts`, the manifest's `hooks` directory) that run on the jsvm alongside the Go; `contacts.pb.ts` documents the seam and the `$contacts.*` binding
- `server/` — Go server module, registered by the generator
- `cli/` — Go source for this package's `tinycld` command group
- `scripts/test-server-api.ts` — a manual smoke test that signs in as a user and exercises the CardDAV endpoints against a running server (usage in its header comment)
- `help/` — in-app help topics (markdown + frontmatter)
- `tests/` — vitest unit tests + Playwright e2e specs (run via `tinycld-pkg` from this dir)
- `vitest.config.ts` / `playwright.config.ts` — thin per-package configs inheriting the app shell's canonical config
- `tinycld/contacts/` — TypeScript source
- `tinycld/contacts/automation.ts` — the automation trigger + action catalog
