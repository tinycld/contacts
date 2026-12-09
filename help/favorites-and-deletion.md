---
title: Favorites, deletion, and restore
summary: Starring contacts, soft-delete, restoring, and permanent delete
tags: [favorite, star, delete, trash, restore]
order: 40
---

## Favorites

Tap the star on any contact row to mark it as a favorite. The **Favorites** sidebar entry shows only starred contacts, with a count badge.

You can also tap the star in the header of the contact's detail view. The star toggles immediately — you don't need to save the form.

Stars are per-contact, not per-list — every place the contact appears (main list, label view, search) shows the star.

## Deleting a contact (soft delete)

Point to the contact's row and choose **Delete**. TinyCld asks you to confirm: **Delete "name"? It moves to Deleted, where you can restore it.** Choose **Delete** to continue. In the phone app you can also swipe the row and tap **Delete**; this does not ask first, because you can restore the contact.

In a browser at phone width, a row has no **Delete** action and you cannot swipe it. To delete a contact there, make the window wider.

After you delete it, the contact is **soft-deleted**:

- It disappears from the main list, Favorites, and any label views.
- It moves to **Deleted** in the sidebar, with a count badge.
- It still exists in the database; the `deleted_at` timestamp is what hides it.
- CardDAV clients see it as deleted and will eventually drop it.
- It stays in **Deleted** until you restore it or delete it permanently. It is never removed automatically.

## Restoring a deleted contact

Open **Deleted** in the sidebar, find the contact, and choose **Restore** from its row actions (on a phone, tap the row's **⋯** button). It returns to your main list with all its fields, labels, and favorite status intact.

## Permanent deletion

To delete forever, open **Deleted**, find the contact, and choose **Delete permanently**. On a phone, tap the row's **⋯** button and choose **Delete permanently**; in the phone app you can also swipe the row and tap **Delete**. TinyCld asks you to confirm first. After you confirm:

- The row is removed from the database, including its `vcard_uid`. CardDAV clients see the contact as gone.
- The search index entry is removed.
- It cannot be recovered through the app.

There's no automatic cleanup of the Deleted bin — soft-deleted contacts stay there until you permanently delete them.

## See also

- [Editing contacts](help://contacts:editing-contacts)
- [Search](help://contacts:search)
