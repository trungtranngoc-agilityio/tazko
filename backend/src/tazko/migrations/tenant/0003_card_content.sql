-- readers: 1
-- Checklists, their items and comments on a card. Only adds tables, indexes
-- and triggers on new tables, so a release before it still runs on the file
-- after it; such a release never reads these rows, and deleting a card there
-- takes them with it through the foreign keys.
--
-- Checklists and items are ordered by a fractional rank, as lists and cards
-- are (tazko.db.rank; see 0002). An item moves between checklists of its own
-- card only, and a checklist or a comment never leaves its card (a missing
-- checklist is left to the foreign key, so the error says so). Checklists,
-- items and comments use AUTOINCREMENT: events name them by id. A comment
-- is plain text and stays when its author's copy is gone, with no author.

CREATE TABLE checklists (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id    INTEGER NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
    title      TEXT    NOT NULL CHECK (trim(title) <> '' AND length(title) <= 200),
    rank       TEXT    NOT NULL COLLATE BINARY CHECK (length(rank) BETWEEN 1 AND 32
                                       AND rank NOT GLOB '*[^0-9A-Za-z]*'
                                       AND rank NOT GLOB '*0'),
    created_at TEXT    NOT NULL
) STRICT;
CREATE INDEX checklists_by_card ON checklists (card_id, rank);

CREATE TABLE checklist_items (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    checklist_id INTEGER NOT NULL REFERENCES checklists (id) ON DELETE CASCADE,
    text         TEXT    NOT NULL CHECK (trim(text) <> '' AND length(text) <= 1000),
    rank         TEXT    NOT NULL COLLATE BINARY CHECK (length(rank) BETWEEN 1 AND 32
                                         AND rank NOT GLOB '*[^0-9A-Za-z]*'
                                         AND rank NOT GLOB '*0'),
    done_at      TEXT,
    created_at   TEXT    NOT NULL
) STRICT;
-- done_at in the index lets the board read count ticked items without the rows.
CREATE INDEX checklist_items_by_checklist ON checklist_items (checklist_id, rank, done_at);

CREATE TRIGGER checklists_stay_on_their_card
BEFORE UPDATE OF card_id ON checklists
WHEN NEW.card_id IS NOT OLD.card_id
BEGIN
    SELECT RAISE(ABORT, 'a checklist stays on its card');
END;

CREATE TRIGGER checklist_items_stay_on_their_card
BEFORE UPDATE OF checklist_id ON checklist_items
WHEN NEW.checklist_id IN (SELECT id FROM checklists)
 AND (SELECT card_id FROM checklists WHERE id = NEW.checklist_id)
     IS NOT (SELECT card_id FROM checklists WHERE id = OLD.checklist_id)
BEGIN
    SELECT RAISE(ABORT, 'a checklist item stays on its card');
END;

CREATE TABLE comments (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id    INTEGER NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
    author_id  INTEGER REFERENCES people (id) ON DELETE SET NULL,
    body       TEXT    NOT NULL CHECK (trim(body) <> '' AND length(body) <= 10000),  -- plain text
    created_at TEXT    NOT NULL,
    edited_at  TEXT
) STRICT;
CREATE INDEX comments_by_card ON comments (card_id, id);
CREATE INDEX comments_by_author ON comments (author_id);

CREATE TRIGGER comments_stay_on_their_card
BEFORE UPDATE OF card_id ON comments
WHEN NEW.card_id IS NOT OLD.card_id
BEGIN
    SELECT RAISE(ABORT, 'a comment stays on its card');
END;
