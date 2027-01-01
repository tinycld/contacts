-- ferrobase migration, format 1
-- up
CREATE TABLE "contacts_books" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "default_for" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
    "description" TEXT,
    "name" TEXT NOT NULL,
    "owner" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "_version" INTEGER NOT NULL DEFAULT 1,
    "_seq" INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX "ix_contacts_books:owner" ON "contacts_books" ("owner");
CREATE UNIQUE INDEX "ix_contacts_books:default_for" ON "contacts_books" ("default_for");
CREATE INDEX "ix_contacts_books:_seq" ON "contacts_books" ("_seq");
CREATE TABLE "contacts_contacts" (
    "id" TEXT NOT NULL UNIQUE,
    "book" TEXT NOT NULL REFERENCES "contacts_books"("id") ON DELETE CASCADE,
    "company" TEXT,
    "dav_name" TEXT,
    "deleted_at" INTEGER CONSTRAINT "ck_contacts_contacts_deleted_at" CHECK ("deleted_at" BETWEEN -8640000000000000 AND 8640000000000000),
    "email" TEXT,
    "favorite" INTEGER NOT NULL DEFAULT 0 CONSTRAINT "ck_contacts_contacts_favorite" CHECK ("favorite" IN (0, 1)),
    "first_name" TEXT,
    "full_name" TEXT,
    "job_title" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'individual' CONSTRAINT "ck_contacts_contacts_kind" CHECK ("kind" IN ('individual', 'group')),
    "last_name" TEXT,
    "notes" TEXT,
    "phone" TEXT,
    "uid" TEXT NOT NULL,
    "updated" INTEGER CONSTRAINT "ck_contacts_contacts_updated" CHECK ("updated" BETWEEN -8640000000000000 AND 8640000000000000),
    "vcf" TEXT CONSTRAINT "ck_contacts_contacts_vcf" CHECK (octet_length("vcf") <= 10485760),
    "vcf_mark" TEXT,
    "_version" INTEGER NOT NULL DEFAULT 1,
    "_seq" INTEGER NOT NULL DEFAULT 0,
    "_doc" INTEGER PRIMARY KEY
) STRICT;
CREATE UNIQUE INDEX "ix_contacts_contacts:book,dav_name" ON "contacts_contacts" ("book", "dav_name");
CREATE UNIQUE INDEX "ix_contacts_contacts:book,uid" ON "contacts_contacts" ("book", "uid");
CREATE INDEX "ix_contacts_contacts:book,email" ON "contacts_contacts" ("book", "email");
CREATE INDEX "ix_contacts_contacts:_seq" ON "contacts_contacts" ("_seq");
CREATE VIRTUAL TABLE "_contacts_contacts:fts" USING fts5(
    "full_name", "email", "phone", "company", "job_title", "notes",
    content='contacts_contacts', content_rowid='_doc',
    tokenize='unicode61 remove_diacritics 2', prefix='2 3'
);
CREATE TRIGGER "_contacts_contacts:fts_ai" AFTER INSERT ON "contacts_contacts" BEGIN
    INSERT INTO "_contacts_contacts:fts"(rowid, "full_name", "email", "phone", "company", "job_title", "notes") VALUES (new."_doc", new."full_name", new."email", new."phone", new."company", new."job_title", new."notes");
END;
CREATE TRIGGER "_contacts_contacts:fts_ad" AFTER DELETE ON "contacts_contacts" BEGIN
    INSERT INTO "_contacts_contacts:fts"("_contacts_contacts:fts", rowid, "full_name", "email", "phone", "company", "job_title", "notes") VALUES ('delete', old."_doc", old."full_name", old."email", old."phone", old."company", old."job_title", old."notes");
END;
CREATE TRIGGER "_contacts_contacts:fts_au" AFTER UPDATE OF "full_name", "email", "phone", "company", "job_title", "notes", "_doc" ON "contacts_contacts"
WHEN old."full_name" IS NOT new."full_name" OR old."email" IS NOT new."email" OR old."phone" IS NOT new."phone" OR old."company" IS NOT new."company" OR old."job_title" IS NOT new."job_title" OR old."notes" IS NOT new."notes" OR old."_doc" IS NOT new."_doc" BEGIN
    INSERT INTO "_contacts_contacts:fts"("_contacts_contacts:fts", rowid, "full_name", "email", "phone", "company", "job_title", "notes") VALUES ('delete', old."_doc", old."full_name", old."email", old."phone", old."company", old."job_title", old."notes");
    INSERT INTO "_contacts_contacts:fts"(rowid, "full_name", "email", "phone", "company", "job_title", "notes") VALUES (new."_doc", new."full_name", new."email", new."phone", new."company", new."job_title", new."notes");
END;
-- down
-- This step loses the data of: contacts_books, contacts_contacts
DROP TABLE "contacts_books";
DROP TRIGGER "_contacts_contacts:fts_ad";
DROP TRIGGER "_contacts_contacts:fts_ai";
DROP TRIGGER "_contacts_contacts:fts_au";
DROP TABLE "_contacts_contacts:fts";
DROP TABLE "contacts_contacts";
