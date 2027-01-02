# contacts

Address books for each user, in a TinyCld app on web, iOS and Android. A phone or computer reads and writes the same contacts over CardDAV.

This is a feature package. It lives in `packages/contacts/` of a TinyCld clone. It needs core and the `dav` package of the server.

## What it does

- A list of contacts, with pages, a search and a sort by first name or last name.
- A page to create a contact and a page to edit one.
- Favorites, labels (the labels of core) and address books.
- **Deleted**: a deleted contact stays there until you restore it or delete it permanently.
- **Directory**: the people of the organization. It does not use the contacts.
- Keyboard: `j` and `k` move in the list, `Enter` opens a contact, `c` creates one, and `t` then `o` opens the package.
- Suggestions for the recipient fields of other packages, and an answer to "is this email address in my contacts".
- CardDAV, and triggers and an action for automation rules.
- Help topics.

## Files

| Path | Content |
|---|---|
| `manifest.ts` | Name, version, peers, navigation entry and client slots |
| `schema.ts` | The two collections, their rules and their search index |
| `schema/` | The copy of the read rule of core for the access level |
| `migrations/` | The database migrations |
| `seed.ts` | Sample data, and the data of the test environments |
| `server/` | Server code: hooks, the `contacts.openBook` function, automation, audit, access, the address lookup and the CardDAV entry. Its tests are beside the modules |
| `shared/` | Pure code for server and client: the name of a contact and the data of the seed |
| `lib/` | Client code with no component: limits, search text, sort, form schema, suggestions. Its tests are beside the modules |
| `hooks/` | The hooks of the screens |
| `components/` | The list, the row, the form, the sidebar and the suggestions |
| `routes/` | The pages: the list, one contact, a new contact and the Directory |
| `stores/` | The sort and the keyboard focus of the list |
| `client/` | The entry of the key that opens the package |
| `tests/` | The e2e specs. `tests/measure/` has the speed measure |
| `help/` | The help topics in the app |

## Data

Two collections:

- `books`: an address book. It has an `owner`, a `name` and a `description`. Each user with write access has one default book (`default_for`).
- `contacts`: a contact in a book. It has a name (`first_name`, `last_name`, `full_name`), `email`, `phone`, `company`, `job_title`, `notes`, `favorite`, `kind` (a person or a group), `uid` and `deleted_at`.

Only the owner of a book reads and writes the book and its contacts. A rule of the organization is the exception: see "Rules". A user with read-only access cannot write. A user with the access **None** reads and writes nothing, also not over CardDAV (`schema/package-level.ts`, a copy of the file of core). When an admin removes a user and gives their work to another user, the books go to that user.

Some fields are for the server:

- Only server code with full authority writes `default_for`.
- `vcf` (the stored card) and `vcf_mark`: the app cannot read or write them.
- `dav_name`: no client writes it.
- The server gives `updated` and, except for a card from CardDAV, `full_name`. A later write makes `full_name` again only when the first or the last name changes, or, with neither, from the company (the name of a card stays). It stores `email` in lower case.

The audit log records that a book or a contact changed, with no text of the record.

## CardDAV

The `dav` package serves the books. This package gives it the two collections and the field of each card property (`server/carddav.ts`). The address is `/dav/`, and `/contacts` is an alias. The version of a card from the web is 4.0, and a device can also ask for 3.0.

The package adds these rules to a write, from CardDAV and from the app:

- An address book needs a name.
- A contact needs a UID. The app does not change it after the create. A device can change it with a new card.
- A book has one contact that is not deleted for each UID.
- The default book cannot be deleted.
- A book with more than 250 contacts, deleted ones too, cannot be deleted. The app says: "This address book has more than 250 contacts. Delete contacts permanently first."

A DELETE of a card moves the contact to **Deleted**. A DELETE of a book removes its contacts permanently. A device gets no message text when a rule of this package refuses a write.

## Rules

Automation rules:

- Trigger **A contact is added**.
- Trigger **A contact changes**: a name, the email, the phone, the company, the job title, the notes or the star. A delete or a restore does not start it.
- Action **Add a contact**: into the default book of the user that the rule runs as. It does not look for duplicates.

A personal rule sees only the contacts of its user. A rule of the organization sees the contacts of all users, and its run history shows values of them to each owner and admin.

## Limits

| Limit | Gap |
|---|---|
| One list can show tens of thousands of contacts, at most about 90,000, and then says that more contacts did not load. Search and filters find the others | None: a limit of the Ferrobase client |
| With more than 10,000 contacts, a part of the list that did not load does not load with "Try again", and a change of view (for example to Favorites and back) can show "Your contacts did not load." Reload the page; in the native app, close it and open it again | G233 |
| A label view shows at most 950 contacts and has no pages. The search there finds only those | G196 |
| The list sorts only by first name or last name. If more than 10,000 contacts have the same value of the name that sorts the list, or none, the list stops at those contacts | G195 |
| An address book with more than 250 contacts, deleted ones too, cannot be deleted | G199 |
| The server reads a last search term of one letter as a whole word, so the device reads that letter in the rows that came | G200 |
| The number beside a label also counts contacts in Deleted | G197 |
| When the app removes a value, CardDAV removes only the first line of that property from a stored card | G192 |

A search shows at most 200 results. Each G number is a file of core in `docs/v1/gaps/`, for example `docs/v1/gaps/G233.md`.

## Tests

Run each command in the root of the TinyCld clone.

```sh
pnpm run check --package contacts
FERROBASE_BIN="$PWD/../ferrobase/ferrobase" pnpm exec vitest run packages/contacts
pnpm run e2e packages/contacts/tests/contacts-list.spec.ts
```

Give all the spec files of a change to one `e2e` command.

## Speed measure

`tests/measure/speed.measure.ts` measures the built web app with 5,000 contacts: the first list, a search, a CardDAV `PUT` and a CardDAV multiget of 100 cards. Each number is the middle of 20 runs. It is not part of the normal e2e run.

A search has two numbers: the time from the last key to the rows, and the time of the work after the wait for the end of typing. Only the work has a target: below 200 ms.

The first command makes the web build.

```sh
pnpm run e2e packages/contacts/tests/contacts-list.spec.ts
pnpm exec playwright test -c packages/contacts/tests/measure/playwright.config.ts
```

The seed environment `test-many-contacts` gives the test user the 5,000 contacts.

## Numbers

Measured on 2027-01-01 on a MacBook Pro M4 Pro with 48 GB, with 5,000 contacts. Each number is the middle of 20 runs, with the lowest and the highest in brackets. The old stack ran under a higher machine load.

| | old stack (`main`) | `v1` |
|---|---|---|
| First list, ms | 521 (517–532), loads all contacts | 73 (67–80), first page of 190 |
| Search, last key to rows, ms | 317 (311–322), waits 300 ms | 221 (214–227), waits 200 ms |
| Search, work after the wait, ms | 17 (11–22) | 21 |
| CardDAV PUT of one card, ms | 3.9 (3.4–12.9) | 2.0 (1.6–3.8) |
| CardDAV multiget of 100 cards, ms | 76 (62–93) | 4.7 (4.3–9.0) |
| Seed of 5,000 contacts, s | 18.2 | 2.5 |

To run the measure again, see "Speed measure".

## Waits for

- A result in the search of the whole app (G59).
- Import and export of files (G155).
- Commands of its own for a terminal (G34). `help/command-line.md` shows the general commands.
- A test with a real phone.
