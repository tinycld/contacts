---
title: Getting started with Contacts
summary: A quick tour of your contact list and the Directory
tags: [intro, basics, tour]
order: 10
---

## What Contacts is

Contacts is your personal address book on this server. Every contact you create is **yours** — not visible to anyone else with an account here. Each person on the server has their own private address book.

If your account is suspended, you lose access to your contacts (in the app, over CardDAV, and from the command line) until an owner or admin re-enables it. The contacts themselves are kept.

The same contacts are also available through CardDAV, so you can read and write them from Apple Contacts, GNOME Contacts, Thunderbird, DAVx5, or any other CardDAV client.

## The sidebar

- **+ Create contact** — opens the new-contact form.
- **Contacts** — your full address book, with a count.
- **Favorites** — only the contacts you've starred.
- **Directory** — *people on this server* (everyone with an account), not your contacts. Useful for seeing roles and finding someone's email. See [Directory](help://contacts:directory).
- **Deleted** — soft-deleted contacts, recoverable for as long as you keep them. See [Favorites, deletion, and restore](help://contacts:favorites-and-deletion).
- **Labels** — colored tags you can apply to contacts. Same label system used by other packages. See [Labels](help://contacts:labels).

## The contact list

The list sorts by name. To reverse the order on a desktop, click the **Name** column header. At phone width, tap the sort button next to the search box, then choose **First name** or **Last name** in the **Sort by** menu. Choose the same item again to reverse the order. The list shows at most 950 contacts. In the list of all contacts, a search of 2 or more characters looks in all your contacts. A label with more than 950 contacts shows only a part of them, and a search in that label finds only these. TinyCld keeps your sort choice for your next visit. Search results have your sort order.

In the phone app, pull the list down to load all data again. A web browser at phone width does not have this gesture.

## A contact record

Each contact has: first name, last name, company, job title, email, phone, notes, and a favorite flag. It needs a first name, a last name or a company. A contact from a phone that has only a full name keeps that name until you enter a first or a last name. Behind the scenes each contact also gets a stable `UID` so re-imports from Google Takeout or other CardDAV clients deduplicate cleanly instead of creating copies.

## Where to go next

- [Adding contacts](help://contacts:adding-contacts) — the new-contact form
- [Search](help://contacts:search) — finding people fast, from the list or the `/` palette
- [Labels](help://contacts:labels) — colored tags
- [CardDAV](help://contacts:carddav) — connecting Apple Contacts, GNOME, Thunderbird, DAVx5
- [Importing from Google](help://contacts:importing) — bringing your existing contacts in
- [Contacts from the command line](help://contacts:command-line) — scripting, vCard export and import
