---
title: Contacts from the command line
summary: Read and change your contacts from a terminal with ferrobase remote
tags: [cli, terminal, automation, script]
order: 120
---

To read or change contacts from a terminal, use `ferrobase remote`. Contacts has
no commands of its own. The commands need the `ferrobase` program of your
server's version, from your administrator.

## Sign in

Put your password in a variable, then sign in:

```
read -rs PASSWORD
printf '%s\n' "$PASSWORD" | ferrobase remote login --url https://{{server-host}} --email YOUR_EMAIL --password-stdin
ferrobase remote status
```

If your account has two-step verification, give the code of the second factor
too:

```
read -rs PASSWORD
read -r CODE
printf '%s\n%s\n' "$PASSWORD" "$CODE" | ferrobase remote login --url https://{{server-host}} --email YOUR_EMAIL --password-stdin --mfa-code-stdin
```

## List contacts

```
ferrobase remote record list contacts/contacts --fields first_name,last_name,email --order first_name --limit 20
ferrobase remote record list contacts/contacts --all --fields first_name,last_name
```

These lists also have groups that a device made, which the app hides.

These lists also have deleted contacts. To leave them out, add
`--where '{"deleted_at":{"_is_null":true}}'`.

## Find a contact

The command line has no text search. A filter finds an exact value:

```
ferrobase remote record list contacts/contacts --where '{"email":{"_eq":"ada@example.com"}}'
ferrobase remote record list contacts/contacts --where '{"last_name":{"_eq":"Lovelace"}}'
```

Type email addresses in lower case. Each result has an `id`. To see one contact:

```
ferrobase remote record get contacts/contacts CONTACT_ID
```

## Add a contact

First, find the id of your address book:

```
ferrobase remote record list contacts/books --fields name,default_for
```

Each contact needs a book and a new UID:

```
ferrobase remote record create contacts/contacts --data '{"book":"BOOK_ID","uid":"urn:uuid:'"$(uuidgen | tr A-Z a-z)"'","first_name":"Ada","last_name":"Lovelace","email":"ada@example.com"}'
```

The fields are `first_name`, `last_name`, `company`, `job_title`, `email`,
`phone`, `notes` and `favorite`. Fill in a first name, a last name or a company.

## Change a contact

```
ferrobase remote record update contacts/contacts CONTACT_ID --data '{"phone":"555-0100"}'
ferrobase remote record update contacts/contacts CONTACT_ID --data '{"phone":null}'
```

The second command empties the field.

## Delete and restore

To move a contact to **Deleted**, set `deleted_at` to the time in milliseconds:

```
ferrobase remote record update contacts/contacts CONTACT_ID --data '{"deleted_at":'"$(date +%s)"'000}'
```

To see deleted contacts, and to restore one:

```
ferrobase remote record list contacts/contacts --where '{"deleted_at":{"_is_null":false}}'
ferrobase remote record update contacts/contacts CONTACT_ID --data '{"deleted_at":null}'
```

**This command deletes a contact for good. You cannot get it back:**

```
ferrobase remote record delete contacts/contacts CONTACT_ID --yes
```

## Scripts

Add `--json` to get one JSON document.

```
ferrobase remote --json record list contacts/contacts --limit 5
```

## Sign out

```
ferrobase remote logout
```
