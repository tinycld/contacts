---
title: Connecting an address book app (CardDAV)
summary: Sync your contacts with the address book of a phone or computer
tags: [carddav, sync, apple-contacts, davx5, thunderbird, gnome]
order: 80
---

## What you need

- The address: `https://{{server-host}}/dav/`
- Your user name: the email address of your account.
- A password: make an [app password](help://core:security-app-passwords).

Some apps need only the server name, `{{server-host}}`.

If an owner or an admin sets your access to Contacts to **None**, your device
gets no address book and no contact.

## Apple Contacts on macOS

1. In **Contacts**, open the account settings and add an account.
2. Choose another contacts account of the type **CardDAV**.
3. Type your email, the app password and the server `{{server-host}}`.

## iPhone and iPad

1. In **Settings**, add a contacts account of the type **CardDAV**.
2. Server: `{{server-host}}`.
3. Type your email and the app password.

## Android with DAVx5

1. In DAVx5, add an account with a URL and a user name.
2. Base URL: `https://{{server-host}}/dav/`.
3. Type your email and the app password.
4. Turn on the address books that you want to sync.

## Thunderbird and GNOME

Add a CardDAV address book. Use the address `https://{{server-host}}/dav/`, your
email and the app password.

## Address books

The app on your device can have more than one address book. TinyCld shows the
contacts of all your books in one list. The sidebar also shows each book.

**If you delete an address book, on a device or in TinyCld, its contacts are
removed for good. They do not come back, and they do not go to Deleted.** You
cannot delete your default address book.

You cannot delete an address book with more than 250 contacts. Delete contacts
permanently first. Contacts in **Deleted** also count, until you delete them permanently. A
device says only that it cannot delete the book.

To delete a book in TinyCld, choose it in the sidebar, then choose **Delete
address book**.

## What syncs

| TinyCld | vCard |
|---|---|
| First name, last name | `N`, `FN` |
| Email | `EMAIL` |
| Phone | `TEL` |
| Company | `ORG` |
| Job title | `TITLE` |
| Notes | `NOTE` |
| UID | `UID` |

The star and the labels do not sync.

A device can send a photo or more than one email and phone. These stay on the
device and in the card, but TinyCld does not show them. It shows the preferred
email and phone, or else the first.

If you remove a value on a device, TinyCld removes it too.

A contact from a phone can have only a full name. It keeps that name until you
enter a first or a last name in TinyCld.

## Delete a contact on a device

The contact moves to **Deleted** in TinyCld. A contact in **Deleted** does not
sync. To get it back on your devices, restore it in TinyCld. See
[Favorites, deletion, and restore](help://contacts:favorites-and-deletion).

## See also

- [Getting started](help://contacts:getting-started)
