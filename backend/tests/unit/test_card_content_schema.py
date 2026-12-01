"""The company file's card content tables (migration 0003): checklists, their
items and comments. Constraints, cascades and rollback."""

from __future__ import annotations

import shutil
import sqlite3
from importlib.resources import as_file, files
from pathlib import Path

import pytest

from tazko.db import Database, rank
from tests.unit.tenant_rows import AT, add_board, add_card, add_list, add_person

CONTENT_TABLES = {"checklists", "checklist_items", "comments"}


def add_checklist(conn: sqlite3.Connection, card_id: int, title: str = "Tasks") -> int:
    checklist_id: int = conn.execute(
        "INSERT INTO checklists (card_id, title, rank, created_at) VALUES (?, ?, ?, ?)"
        " RETURNING id",
        (card_id, title, rank.at_end(conn, "checklist", card_id), AT),
    ).fetchone()[0]
    return checklist_id


def add_item(conn: sqlite3.Connection, checklist_id: int, text: str = "Step") -> int:
    item_id: int = conn.execute(
        "INSERT INTO checklist_items (checklist_id, text, rank, created_at) VALUES (?, ?, ?, ?)"
        " RETURNING id",
        (checklist_id, text, rank.at_end(conn, "item", checklist_id), AT),
    ).fetchone()[0]
    return item_id


def add_comment(conn: sqlite3.Connection, card_id: int, body: str = "Looks good") -> int:
    comment_id: int = conn.execute(
        "INSERT INTO comments (card_id, author_id, body, created_at) VALUES (?, 1, ?, ?)"
        " RETURNING id",
        (card_id, body, AT),
    ).fetchone()[0]
    return comment_id


def a_card(conn: sqlite3.Connection) -> int:
    add_person(conn)
    return add_card(conn, add_list(conn, add_board(conn)))


def test_a_company_file_has_the_card_content_tables(company: Database) -> None:
    names = company.read(
        lambda c: {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    )
    assert names >= CONTENT_TABLES


@pytest.mark.parametrize(
    ("table", "value"),
    [
        ("checklists", ""),
        ("checklists", "  "),
        ("checklists", "x" * 201),
        ("checklist_items", ""),
        ("checklist_items", "x" * 1001),
        ("comments", " "),
        ("comments", "x" * 10_001),
    ],
)
def test_a_blank_or_oversized_text_is_refused(company: Database, table: str, value: str) -> None:
    def insert(conn: sqlite3.Connection) -> None:
        card = a_card(conn)
        if table == "checklists":
            add_checklist(conn, card, value)
        elif table == "checklist_items":
            add_item(conn, add_checklist(conn, card), value)
        else:
            add_comment(conn, card, value)

    with pytest.raises(sqlite3.IntegrityError, match="CHECK"):
        company.write(insert)


@pytest.mark.parametrize("table", ["checklists", "checklist_items"])
@pytest.mark.parametrize("bad", ["", "a0", "a-b", "x" * 33])
def test_a_malformed_checklist_or_item_rank_is_refused(
    company: Database, table: str, bad: str
) -> None:
    def insert(conn: sqlite3.Connection) -> None:
        checklist = add_checklist(conn, a_card(conn))
        if table == "checklists":
            conn.execute("UPDATE checklists SET rank = ? WHERE id = ?", (bad, checklist))
        else:
            item = add_item(conn, checklist)
            conn.execute("UPDATE checklist_items SET rank = ? WHERE id = ?", (bad, item))

    with pytest.raises(sqlite3.IntegrityError, match="CHECK"):
        company.write(insert)


def test_an_item_moves_between_checklists_of_its_card_only(company: Database) -> None:
    def setup(conn: sqlite3.Connection) -> tuple[int, int, int]:
        card = a_card(conn)
        first, second = add_checklist(conn, card), add_checklist(conn, card, "More")
        other = add_checklist(conn, add_card(conn, add_list(conn, add_board(conn))))
        item = add_item(conn, first)
        conn.execute("UPDATE checklist_items SET checklist_id = ? WHERE id = ?", (second, item))
        return item, second, other

    item, second, other = company.write(setup)

    with pytest.raises(sqlite3.IntegrityError, match="stays on its card"):
        company.write(
            lambda c: c.execute(
                "UPDATE checklist_items SET checklist_id = ? WHERE id = ?", (other, item)
            )
        )
    found = company.read(
        lambda c: c.execute("SELECT checklist_id FROM checklist_items WHERE id = ?", (item,))
    ).fetchone()
    assert found[0] == second


def test_a_checklist_stays_on_its_card(company: Database) -> None:
    def move(conn: sqlite3.Connection) -> None:
        checklist = add_checklist(conn, a_card(conn))
        other = add_card(conn, add_list(conn, add_board(conn)))
        conn.execute("UPDATE checklists SET card_id = ? WHERE id = ?", (other, checklist))

    with pytest.raises(sqlite3.IntegrityError, match="stays on its card"):
        company.write(move)


def test_deleting_a_card_removes_its_checklists_items_and_comments(company: Database) -> None:
    def seed(conn: sqlite3.Connection) -> None:
        card = a_card(conn)
        add_item(conn, add_checklist(conn, card))
        add_comment(conn, card)

    company.write(seed)
    company.write(lambda c: c.execute("DELETE FROM cards"))

    def counts(conn: sqlite3.Connection) -> dict[str, int]:
        return {
            t: conn.execute(f"SELECT count(*) FROM {t}").fetchone()[0]  # noqa: S608 (fixed names)
            for t in CONTENT_TABLES
        }

    assert company.read(counts) == dict.fromkeys(CONTENT_TABLES, 0)


def test_a_comment_stays_when_its_author_is_gone(company: Database) -> None:
    def seed(conn: sqlite3.Connection) -> int:
        return add_comment(conn, a_card(conn))

    comment = company.write(seed)
    company.write(lambda c: c.execute("DELETE FROM people"))

    row = company.read(
        lambda c: c.execute("SELECT author_id, body FROM comments WHERE id = ?", (comment,))
    ).fetchone()
    assert tuple(row) == (None, "Looks good")


def test_the_id_of_a_deleted_checklist_item_or_comment_is_never_given_again(
    company: Database,
) -> None:
    def churn(conn: sqlite3.Connection) -> list[tuple[int, int]]:
        card = a_card(conn)
        keep = add_checklist(conn, card)
        checklist, item = add_checklist(conn, card), add_item(conn, keep)
        comment = add_comment(conn, card)
        conn.execute("DELETE FROM checklists WHERE id = ?", (checklist,))
        conn.execute("DELETE FROM checklist_items WHERE id = ?", (item,))
        conn.execute("DELETE FROM comments WHERE id = ?", (comment,))
        return [
            (checklist, add_checklist(conn, card)),
            (item, add_item(conn, keep)),
            (comment, add_comment(conn, card)),
        ]

    for gone, new in company.write(churn):
        assert new > gone


def test_the_release_before_card_content_still_opens_the_file(tmp_path: Path) -> None:
    """0003 only adds tables, so a rollback to the release that knew 0002 keeps
    running on a file that a newer release migrated, and deleting a card there
    takes its checklists and comments with it."""
    path = tmp_path / "tazko.db"
    Database(path, "tenant").close()
    older = tmp_path / "older"
    older.mkdir()
    for name in ("0001_init.sql", "0002_boards.sql"):
        with as_file(files("tazko") / "migrations" / "tenant" / name) as source:
            shutil.copy(source, older / name)

    db = Database(path, "tenant", migrations=older)
    try:
        assert db.version >= 3

        def seed(conn: sqlite3.Connection) -> None:
            card = a_card(conn)
            add_item(conn, add_checklist(conn, card))
            add_comment(conn, card)

        db.write(seed)
        db.write(lambda c: c.execute("DELETE FROM lists"))
        left = db.read(
            lambda c: c.execute(
                "SELECT (SELECT count(*) FROM checklist_items) + (SELECT count(*) FROM comments)"
            ).fetchone()[0]
        )
        assert left == 0
    finally:
        db.close()


def test_an_item_moved_to_a_missing_checklist_is_a_foreign_key_error(company: Database) -> None:
    def move(conn: sqlite3.Connection) -> None:
        item = add_item(conn, add_checklist(conn, a_card(conn)))
        conn.execute("UPDATE checklist_items SET checklist_id = 999 WHERE id = ?", (item,))

    with pytest.raises(sqlite3.IntegrityError, match="FOREIGN KEY"):
        company.write(move)


def test_a_comment_stays_on_its_card(company: Database) -> None:
    def move(conn: sqlite3.Connection) -> None:
        comment = add_comment(conn, a_card(conn))
        other = add_card(conn, add_list(conn, add_board(conn)))
        conn.execute("UPDATE comments SET card_id = ? WHERE id = ?", (other, comment))

    with pytest.raises(sqlite3.IntegrityError, match="stays on its card"):
        company.write(move)
