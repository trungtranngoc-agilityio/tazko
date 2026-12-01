"""Checklists on a card. Reading needs only the board; every change needs
what a change to the card needs (`edit_cards`, an open board, an open card
in an open list) and counts as activity on the card. A checklist named by
id is looked up on this board only (404)."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from tazko.core.clock import now_iso
from tazko.core.errors import Conflict, Invalid, NotFound
from tazko.db import events, rank
from tazko.modules.cards import service as cards
from tazko.modules.cards.service import Where
from tazko.modules.checklists import repository as repo
from tazko.modules.checklists.repository import Checklist, Item

__all__ = ["Checklist", "ChecklistWithItems", "Item", "Where", "record_change", "require_checklist"]


@dataclass(frozen=True)
class ChecklistWithItems:
    row: Checklist
    items: list[Item]


def require_checklist(conn: sqlite3.Connection, at: Where, checklist_id: int) -> Checklist:
    """Inside the caller's transaction: the checklist on this board, and the
    person may change its card."""
    found = repo.checklist_of(conn, at.board_id, checklist_id)
    if found is None:
        raise NotFound()
    cards.require_changeable_card(conn, at, found.card_id)
    return found


def _reload_checklist(conn: sqlite3.Connection, at: Where, checklist_id: int) -> ChecklistWithItems:
    found = repo.checklist_of(conn, at.board_id, checklist_id)
    if found is None:
        raise RuntimeError("row vanished inside its own transaction")
    return ChecklistWithItems(found, repo.items_of_checklist(conn, checklist_id))


def record_change(
    conn: sqlite3.Connection, at: Where, kind: str, card_id: int, **payload: object
) -> None:
    """Inside the caller's transaction: one event for the change, and the card
    counts it as activity."""
    cards.touch_card(conn, card_id, now_iso())
    events.add(conn, kind, at.actor_id, board_id=at.board_id, card_id=card_id, **payload)


def card_checklists(at: Where, card_id: int) -> list[ChecklistWithItems]:
    """The card's checklists in order, each with its items in order; the card's
    caps bound the answer."""

    def run(conn: sqlite3.Connection) -> list[ChecklistWithItems]:
        cards.require_readable_card(conn, at, card_id)
        items = repo.items_of_card(conn, card_id)
        return [
            ChecklistWithItems(k, [i for i in items if i.checklist_id == k.id])
            for k in repo.checklists_of(conn, card_id)
        ]

    return at.company.tenant.db.read(run)


def create_checklist(at: Where, card_id: int, title: str) -> ChecklistWithItems:
    """A new checklist goes after the card's others."""

    def run(conn: sqlite3.Connection) -> ChecklistWithItems:
        cards.require_changeable_card(conn, at, card_id)
        if repo.count_checklists(conn, card_id) >= repo.CHECKLISTS_CAP:
            raise Conflict(
                f"card: holds {repo.CHECKLISTS_CAP} checklists; delete some first",
                code="TOO_MANY_CHECKLISTS",
            )
        key = rank.at_end(conn, "checklist", card_id)
        made = repo.insert_checklist(conn, card_id=card_id, title=title, rank=key, now=now_iso())
        record_change(conn, at, "checklist.created", card_id, checklist_id=made, title=title)
        return _reload_checklist(conn, at, made)

    return at.company.tenant.db.write(run)


def rename_checklist(at: Where, checklist_id: int, title: str) -> ChecklistWithItems:
    def run(conn: sqlite3.Connection) -> ChecklistWithItems:
        found = require_checklist(conn, at, checklist_id)
        if title != found.title:
            repo.rename_checklist(conn, checklist_id, title)
            record_change(
                conn,
                at,
                "checklist.renamed",
                found.card_id,
                checklist_id=checklist_id,
                title=title,
                previous=found.title,
            )
        return _reload_checklist(conn, at, checklist_id)

    return at.company.tenant.db.write(run)


def move_checklist(at: Where, checklist_id: int, after_id: int | None) -> ChecklistWithItems:
    """Right after another checklist of the same card; None puts it first."""

    def run(conn: sqlite3.Connection) -> ChecklistWithItems:
        found = require_checklist(conn, at, checklist_id)
        try:
            rank.move(conn, "checklist", checklist_id, found.card_id, after_id)
        except LookupError:
            raise Invalid(
                "after_id: not another checklist of this card", field="after_id"
            ) from None
        record_change(
            conn,
            at,
            "checklist.moved",
            found.card_id,
            checklist_id=checklist_id,
            after_id=after_id,
        )
        return _reload_checklist(conn, at, checklist_id)

    return at.company.tenant.db.write(run)


def delete_checklist(at: Where, checklist_id: int) -> None:
    """Its items go with it. The event keeps the title and how many items it
    held, since the checklist is gone afterwards."""

    def run(conn: sqlite3.Connection) -> None:
        found = require_checklist(conn, at, checklist_id)
        held = repo.count_items(conn, checklist_id)
        repo.delete_checklist(conn, checklist_id)
        record_change(
            conn,
            at,
            "checklist.deleted",
            found.card_id,
            checklist_id=checklist_id,
            title=found.title,
            items=held,
        )

    at.company.tenant.db.write(run)
