---
title: Contact rules
summary: Add contacts automatically when something happens
tags: [rules, automation, workflow]
order: 110
---

Contacts works with [automation rules](help://core:rules) in two ways. A new or
changed contact can start a rule. A rule can also add a contact.

## When a contact is added

The trigger **A contact is added** starts when you, a device or another rule adds
a contact. Conditions can use first name, last name, email, phone, company, job
title and favorite.

For example, add the action **Send me a notification** for contacts of one
company.

## When a contact changes

The trigger **A contact changes** starts when a change touches a name, the email,
the phone, the company, the job title, the notes or the star. A change from a
device starts it too.

A delete or a restore does not start it.

## Add a contact from a rule

1. Open **Settings → Rules** and choose **New rule**.
2. Type a name, and pick a trigger.
3. Choose **add action**, then **Add a contact**.
4. Fill in the first name, last name, email and company.
5. Choose **Save**.

The `{ }` button puts a value of the trigger into a field.

The first name, last name or company must have a value. If all three are empty,
the rule skips the action.

The contact goes into the default address book of the person that the rule runs
as. For a personal rule, that is you. For a rule of the organization, that is the
person after **Runs as** in the list of rules.

## Who sees your contacts in a rule

A **personal rule** sees only your own contacts.

A **rule of the organization** sees the contacts of all people. Only an owner or
an admin can make one. Its run history shows values of these contacts to each
owner and admin. This includes contacts that they cannot open in Contacts. The run
history keeps these values also after the contact is deleted, until the history
entry is removed. Before you save such a rule, make sure that this is what you
want.

## Duplicates are not checked

A rule does not look for a contact that is there already. If a rule runs three
times with the same values, you get three contacts.

To prevent this, add conditions to the rule. You can also
[delete the extra contacts](help://contacts:favorites-and-deletion).

## What rules cannot do

- A rule cannot change or delete a contact.
- A rule cannot search your contacts. For example, it cannot find contacts that
  you did not change for six months.
