"""Comments on a card. Reading needs only the board. Writing one needs what
a change to the card needs (`edit_cards`, an open board, an open card in an
open list), so observers only read, even their own earlier comments. Only
the author edits or deletes a comment; a comment whose author is gone stays
as it is. Every change counts as activity on the card."""

from __future__ import annotations

import sqlite3

from tazko.core.clock import now_iso
from tazko.core.errors import Forbidden, NotFound
from tazko.db import events
from tazko.modules.cards import service as cards
from tazko.modules.cards.service import Where
from tazko.modules.comments import repository as repo
from tazko.modules.comments.repository import Comment

__all__ = ["Comment", "Where"]


def _own(conn: sqlite3.Connection, at: Where, comment_id: int) -> Comment:
    """The comment on this board, the person may change its card, and wrote it."""
    found = repo.comment_of(conn, at.board_id, comment_id)
    if found is None:
        raise NotFound()
    cards.require_changeable_card(conn, at, found.card_id)
    if found.author_id != at.actor_id:
        raise Forbidden("only its author changes a comment", code="NOT_YOUR_COMMENT")
    return found


def _reload(conn: sqlite3.Connection, at: Where, comment_id: int) -> Comment:
    found = repo.comment_of(conn, at.board_id, comment_id)
    if found is None:
        raise RuntimeError("row vanished inside its own transaction")
    return found


def _changed(conn: sqlite3.Connection, at: Where, kind: str, card_id: int, comment_id: int) -> None:
    """One event, without the text: the comment holds it, and a deleted
    comment's text should not live on in the log."""
    cards.touch_card(conn, card_id, now_iso())
    events.add(
        conn, kind, at.actor_id, board_id=at.board_id, card_id=card_id, comment_id=comment_id
    )


def card_comments(
    at: Where, card_id: int, *, before: int | None, limit: int
) -> tuple[list[Comment], int | None]:
    """One page of the card's comments, newest first, and the cursor for the next."""

    def run(conn: sqlite3.Connection) -> list[Comment]:
        cards.require_readable_card(conn, at, card_id)
        return repo.page(conn, card_id, before=before, limit=limit + 1)

    rows = at.company.tenant.db.read(run)
    more = len(rows) > limit
    rows = rows[:limit]
    return rows, (rows[-1].id if more else None)


def create(at: Where, card_id: int, body: str) -> Comment:
    def run(conn: sqlite3.Connection) -> Comment:
        cards.require_changeable_card(conn, at, card_id)
        made = repo.insert(conn, card_id=card_id, author_id=at.actor_id, body=body, now=now_iso())
        _changed(conn, at, "comment.created", card_id, made)
        return _reload(conn, at, made)

    return at.company.tenant.db.write(run)


def edit(at: Where, comment_id: int, body: str) -> Comment:
    """The same text writes nothing and keeps the comment unedited."""

    def run(conn: sqlite3.Connection) -> Comment:
        found = _own(conn, at, comment_id)
        if body != found.body:
            repo.edit(conn, comment_id, body, now_iso())
            _changed(conn, at, "comment.edited", found.card_id, comment_id)
        return _reload(conn, at, comment_id)

    return at.company.tenant.db.write(run)


def delete(at: Where, comment_id: int) -> None:
    def run(conn: sqlite3.Connection) -> None:
        found = _own(conn, at, comment_id)
        repo.delete(conn, comment_id)
        _changed(conn, at, "comment.deleted", found.card_id, comment_id)

    at.company.tenant.db.write(run)
