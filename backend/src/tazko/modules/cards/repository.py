"""SQL for lists and cards, in the company's own file. Ranks are written by
tazko.db.rank; every lookup here is scoped to one board."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

# Fixed caps instead of paging: the board is read whole, so these bound that read.
OPEN_LISTS_CAP = 200
OPEN_CARDS_CAP = 5000
# A card's labels, people, checklist and comment counts come with it, through
# the card_labels and card_members primary keys and the checklist and comment
# indexes, so every read of a card (the whole board included) needs no extra query.
CARD_COLUMNS = (
    "c.id, c.list_id, c.title, c.rank, c.due_at, c.done_at, c.cover_color,"
    " c.created_at, c.updated_at, c.archived_at,"
    " (SELECT group_concat(label_id) FROM card_labels WHERE card_id = c.id) AS label_ids,"
    " (SELECT group_concat(person_id) FROM card_members WHERE card_id = c.id) AS member_ids,"
    " (SELECT count(*) FROM checklists k JOIN checklist_items i ON i.checklist_id = k.id"
    "  WHERE k.card_id = c.id) AS checklist_items,"
    " (SELECT count(i.done_at) FROM checklists k JOIN checklist_items i ON i.checklist_id = k.id"
    "  WHERE k.card_id = c.id) AS checklist_done,"
    " (SELECT count(*) FROM comments WHERE card_id = c.id) AS comments"
)


@dataclass(frozen=True)
class List:
    id: int
    board_id: int
    name: str
    rank: str
    created_at: str
    archived_at: str | None


@dataclass(frozen=True)
class Card:
    id: int
    list_id: int
    title: str
    rank: str
    due_at: str | None
    done_at: str | None
    cover_color: str | None
    created_at: str
    updated_at: str
    archived_at: str | None
    label_ids: tuple[int, ...]
    member_ids: tuple[int, ...]
    checklist_items: int
    checklist_done: int
    comments: int


def _ids(joined: str | None) -> tuple[int, ...]:
    return tuple(sorted(int(i) for i in joined.split(","))) if joined else ()


def _list(row: sqlite3.Row) -> List:
    return List(
        id=row["id"],
        board_id=row["board_id"],
        name=row["name"],
        rank=row["rank"],
        created_at=row["created_at"],
        archived_at=row["archived_at"],
    )


def _card(row: sqlite3.Row) -> Card:
    return Card(
        id=row["id"],
        list_id=row["list_id"],
        title=row["title"],
        rank=row["rank"],
        due_at=row["due_at"],
        done_at=row["done_at"],
        cover_color=row["cover_color"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        archived_at=row["archived_at"],
        label_ids=_ids(row["label_ids"]),
        member_ids=_ids(row["member_ids"]),
        checklist_items=row["checklist_items"],
        checklist_done=row["checklist_done"],
        comments=row["comments"],
    )


def list_of(conn: sqlite3.Connection, board_id: int, list_id: int) -> List | None:
    """The list, only if it is on this board."""
    row = conn.execute(
        "SELECT id, board_id, name, rank, created_at, archived_at FROM lists"
        " WHERE id = ? AND board_id = ?",
        (list_id, board_id),
    ).fetchone()
    return _list(row) if row else None


def card_of(conn: sqlite3.Connection, board_id: int, card_id: int) -> Card | None:
    """The card, only if it is on this board."""
    row = conn.execute(
        f"SELECT {CARD_COLUMNS} FROM cards c JOIN lists l ON l.id = c.list_id"  # noqa: S608 (CARD_COLUMNS is a constant; values are bound)
        " WHERE c.id = ? AND l.board_id = ?",
        (card_id, board_id),
    ).fetchone()
    return _card(row) if row else None


def open_lists(conn: sqlite3.Connection, board_id: int) -> list[List]:
    rows = conn.execute(
        "SELECT id, board_id, name, rank, created_at, archived_at FROM lists"
        " WHERE board_id = ? AND archived_at IS NULL ORDER BY rank LIMIT ?",
        (board_id, OPEN_LISTS_CAP),
    )
    return [_list(row) for row in rows]


def open_cards(conn: sqlite3.Connection, board_id: int) -> list[Card]:
    """The open cards of the board's open lists, by list and rank."""
    rows = conn.execute(
        f"SELECT {CARD_COLUMNS} FROM cards c JOIN lists l ON l.id = c.list_id"  # noqa: S608 (CARD_COLUMNS is a constant; values are bound)
        " WHERE l.board_id = ? AND l.archived_at IS NULL AND c.archived_at IS NULL"
        " ORDER BY c.list_id, c.rank LIMIT ?",
        (board_id, OPEN_CARDS_CAP),
    )
    return [_card(row) for row in rows]


def cards_of_list(conn: sqlite3.Connection, list_id: int) -> list[Card]:
    """The open cards of one list, whatever the list's own state, by rank."""
    rows = conn.execute(
        f"SELECT {CARD_COLUMNS} FROM cards c"  # noqa: S608 (CARD_COLUMNS is a constant; values are bound)
        " WHERE c.list_id = ? AND c.archived_at IS NULL ORDER BY c.rank LIMIT ?",
        (list_id, OPEN_CARDS_CAP),
    )
    return [_card(row) for row in rows]


def count_open_lists(conn: sqlite3.Connection, board_id: int) -> int:
    row = conn.execute(
        "SELECT count(*) FROM lists WHERE board_id = ? AND archived_at IS NULL", (board_id,)
    ).fetchone()
    return int(row[0])


def count_open_cards(conn: sqlite3.Connection, board_id: int) -> int:
    """Open cards on any list of the board, so restoring a list never goes past the cap."""
    row = conn.execute(
        "SELECT count(*) FROM cards c JOIN lists l ON l.id = c.list_id"
        " WHERE l.board_id = ? AND c.archived_at IS NULL",
        (board_id,),
    ).fetchone()
    return int(row[0])


def insert_list(conn: sqlite3.Connection, *, board_id: int, name: str, rank: str, now: str) -> int:
    list_id: int = conn.execute(
        "INSERT INTO lists (board_id, name, rank, created_at) VALUES (?, ?, ?, ?) RETURNING id",
        (board_id, name, rank, now),
    ).fetchone()[0]
    return list_id


def insert_card(
    conn: sqlite3.Connection, *, list_id: int, title: str, rank: str, created_by: int, now: str
) -> int:
    card_id: int = conn.execute(
        "INSERT INTO cards (list_id, title, rank, created_by, created_at, updated_at)"
        " VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
        (list_id, title, rank, created_by, now, now),
    ).fetchone()[0]
    return card_id


def rename_list(conn: sqlite3.Connection, list_id: int, name: str) -> None:
    conn.execute("UPDATE lists SET name = ? WHERE id = ?", (name, list_id))


def set_list_archived(conn: sqlite3.Connection, list_id: int, at: str | None) -> None:
    conn.execute("UPDATE lists SET archived_at = ? WHERE id = ?", (at, list_id))


# The card columns a change may set; the names come from here, never from a request.
CARD_FIELDS = ("title", "description", "due_at", "done_at", "cover_color")


def description_of(conn: sqlite3.Connection, card_id: int) -> str:
    row = conn.execute("SELECT description FROM cards WHERE id = ?", (card_id,)).fetchone()
    return str(row[0])


def detail_of(conn: sqlite3.Connection, board_id: int, card_id: int) -> tuple[Card, str] | None:
    """The card with its description, only if it is on this board: one query for the dialog."""
    row = conn.execute(
        f"SELECT {CARD_COLUMNS}, c.description FROM cards c JOIN lists l ON l.id = c.list_id"  # noqa: S608 (CARD_COLUMNS is a constant; values are bound)
        " WHERE c.id = ? AND l.board_id = ?",
        (card_id, board_id),
    ).fetchone()
    return (_card(row), str(row["description"])) if row else None


def set_card_fields(
    conn: sqlite3.Connection, card_id: int, values: dict[str, str | None], now: str
) -> None:
    """Set the named columns of CARD_FIELDS and count it as activity."""
    if not values:
        return
    unknown = set(values) - set(CARD_FIELDS)
    if unknown:
        raise ValueError(f"not a card field: {sorted(unknown)}")
    names = [n for n in CARD_FIELDS if n in values]
    sets = ", ".join(f"{n} = ?" for n in names)
    conn.execute(
        f"UPDATE cards SET {sets}, updated_at = ? WHERE id = ?",  # noqa: S608 (names come from CARD_FIELDS; values are bound)
        (*(values[n] for n in names), now, card_id),
    )


def set_card_archived(conn: sqlite3.Connection, card_id: int, at: str | None, now: str) -> None:
    conn.execute(
        "UPDATE cards SET archived_at = ?, updated_at = ? WHERE id = ?", (at, now, card_id)
    )


def add_label(conn: sqlite3.Connection, card_id: int, label_id: int) -> bool:
    """True when the card did not wear the label yet."""
    cur = conn.execute(
        "INSERT OR IGNORE INTO card_labels (card_id, label_id) VALUES (?, ?)", (card_id, label_id)
    )
    return cur.rowcount == 1


def remove_label(conn: sqlite3.Connection, card_id: int, label_id: int) -> bool:
    """True when the card wore the label."""
    cur = conn.execute(
        "DELETE FROM card_labels WHERE card_id = ? AND label_id = ?", (card_id, label_id)
    )
    return cur.rowcount == 1


def add_member(conn: sqlite3.Connection, card_id: int, person_id: int) -> bool:
    """True when the person was not on the card yet."""
    cur = conn.execute(
        "INSERT OR IGNORE INTO card_members (card_id, person_id) VALUES (?, ?)",
        (card_id, person_id),
    )
    return cur.rowcount == 1


def remove_member(conn: sqlite3.Connection, card_id: int, person_id: int) -> bool:
    """True when the person was on the card."""
    cur = conn.execute(
        "DELETE FROM card_members WHERE card_id = ? AND person_id = ?", (card_id, person_id)
    )
    return cur.rowcount == 1


def touch_card(conn: sqlite3.Connection, card_id: int, now: str) -> None:
    """Card aging counts a move as activity."""
    conn.execute("UPDATE cards SET updated_at = ? WHERE id = ?", (now, card_id))


# --- archived items -----------------------------------------------------------------------
# Newest archived first; two rows archived in the same millisecond go by id.
# A cursor is the (archived_at, id) of the last row of the previous page.
Cursor = tuple[str, int]


def _after(before: Cursor | None) -> tuple[str | None, str | None, int | None]:
    """The bound values of the cursor clause; no cursor matches every row."""
    return (None, None, None) if before is None else (before[0], *before)


@dataclass(frozen=True)
class ArchivedCard:
    id: int
    title: str
    list_id: int
    list_name: str
    list_archived: bool
    archived_at: str


@dataclass(frozen=True)
class ArchivedList:
    id: int
    name: str
    cards: int
    archived_at: str


def archived_cards(
    conn: sqlite3.Connection, board_id: int, before: Cursor | None, limit: int
) -> list[ArchivedCard]:
    rows = conn.execute(
        "SELECT c.id, c.title, c.list_id, l.name, l.archived_at IS NOT NULL, c.archived_at"
        " FROM cards c JOIN lists l ON l.id = c.list_id"
        " WHERE l.board_id = ? AND c.archived_at IS NOT NULL"
        " AND (? IS NULL OR (c.archived_at, c.id) < (?, ?))"
        " ORDER BY c.archived_at DESC, c.id DESC LIMIT ?",
        (board_id, *_after(before), limit),
    )
    return [ArchivedCard(r[0], r[1], r[2], r[3], bool(r[4]), r[5]) for r in rows]


def count_archived_cards(conn: sqlite3.Connection, board_id: int) -> int:
    row = conn.execute(
        "SELECT count(*) FROM cards c JOIN lists l ON l.id = c.list_id"
        " WHERE l.board_id = ? AND c.archived_at IS NOT NULL",
        (board_id,),
    ).fetchone()
    return int(row[0])


def archived_lists(
    conn: sqlite3.Connection, board_id: int, before: Cursor | None, limit: int
) -> list[ArchivedList]:
    """Each with the open cards it hides, which come back when it is restored."""
    rows = conn.execute(
        "SELECT l.id, l.name,"
        " (SELECT count(*) FROM cards c WHERE c.list_id = l.id AND c.archived_at IS NULL),"
        " l.archived_at FROM lists l"
        " WHERE l.board_id = ? AND l.archived_at IS NOT NULL"
        " AND (? IS NULL OR (l.archived_at, l.id) < (?, ?))"
        " ORDER BY l.archived_at DESC, l.id DESC LIMIT ?",
        (board_id, *_after(before), limit),
    )
    return [ArchivedList(r[0], r[1], r[2], r[3]) for r in rows]


def count_archived_lists(conn: sqlite3.Connection, board_id: int) -> int:
    row = conn.execute(
        "SELECT count(*) FROM lists WHERE board_id = ? AND archived_at IS NOT NULL", (board_id,)
    ).fetchone()
    return int(row[0])


def delete_card(conn: sqlite3.Connection, card_id: int) -> None:
    """Its labels, people, watchers, checklists and comments go with it (foreign keys)."""
    conn.execute("DELETE FROM cards WHERE id = ?", (card_id,))
