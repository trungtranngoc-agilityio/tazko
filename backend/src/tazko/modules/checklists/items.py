"""Items of a checklist: add, edit, tick, reorder (also into another
checklist of the same card), delete. Every change needs what a change to the
card needs and counts as activity on it; an item named by id is looked up on
this board only (404)."""

from __future__ import annotations

import sqlite3

from tazko.core.clock import now_iso
from tazko.core.errors import Conflict, Invalid, NotFound
from tazko.db import rank
from tazko.modules.cards import service as cards
from tazko.modules.checklists import repository as repo
from tazko.modules.checklists import service as checklists
from tazko.modules.checklists.service import Item, Where


def _item(conn: sqlite3.Connection, at: Where, item_id: int) -> Item:
    """The item on this board, and the person may change its card."""
    found = repo.item_of(conn, at.board_id, item_id)
    if found is None:
        raise NotFound()
    cards.require_changeable_card(conn, at, found.card_id)
    return found


def _reload_item(conn: sqlite3.Connection, at: Where, item_id: int) -> Item:
    found = repo.item_of(conn, at.board_id, item_id)
    if found is None:
        raise RuntimeError("row vanished inside its own transaction")
    return found


def _room_for_items(conn: sqlite3.Connection, checklist_id: int) -> None:
    if repo.count_items(conn, checklist_id) >= repo.ITEMS_CAP:
        raise Conflict(
            f"checklist: holds {repo.ITEMS_CAP} items; delete some first", code="TOO_MANY_ITEMS"
        )


def add_item(at: Where, checklist_id: int, text: str) -> Item:
    """A new item goes after the checklist's others."""

    def run(conn: sqlite3.Connection) -> Item:
        found = checklists.require_checklist(conn, at, checklist_id)
        _room_for_items(conn, checklist_id)
        key = rank.at_end(conn, "item", checklist_id)
        made = repo.insert_item(conn, checklist_id=checklist_id, text=text, rank=key, now=now_iso())
        checklists.record_change(
            conn,
            at,
            "checklist.item_added",
            found.card_id,
            checklist_id=checklist_id,
            item_id=made,
            text=text,
        )
        return _reload_item(conn, at, made)

    return at.company.tenant.db.write(run)


def update_item(at: Where, item_id: int, *, text: str | None, done: bool | None) -> Item:
    """Only what differs is written. New text writes `checklist.item_updated`;
    ticking writes `checklist.item_completed` and unticking
    `checklist.item_reopened`."""

    def run(conn: sqlite3.Connection) -> Item:
        found = _item(conn, at, item_id)
        new_text = found.text if text is None else text
        was_done = found.done_at is not None
        now_done = was_done if done is None else done
        if new_text == found.text and now_done == was_done:
            return found
        done_at = found.done_at if now_done == was_done else (now_iso() if now_done else None)
        repo.set_item(conn, item_id, text=new_text, done_at=done_at)
        ids = {"checklist_id": found.checklist_id, "item_id": item_id}
        if new_text != found.text:
            checklists.record_change(
                conn, at, "checklist.item_updated", found.card_id, **ids, text=new_text
            )
        if now_done != was_done:
            kind = "checklist.item_completed" if now_done else "checklist.item_reopened"
            checklists.record_change(conn, at, kind, found.card_id, **ids)
        return _reload_item(conn, at, item_id)

    return at.company.tenant.db.write(run)


def move_item(at: Where, item_id: int, *, checklist_id: int, after_id: int | None) -> Item:
    """Into the checklist `checklist_id` of the same card, right after its item
    `after_id`; None puts it on top."""

    def run(conn: sqlite3.Connection) -> Item:
        found = _item(conn, at, item_id)
        target = repo.checklist_of(conn, at.board_id, checklist_id)
        if target is None or target.card_id != found.card_id:
            raise Invalid("checklist_id: not a checklist of this card", field="checklist_id")
        if checklist_id != found.checklist_id:
            _room_for_items(conn, checklist_id)
        try:
            rank.move(conn, "item", item_id, checklist_id, after_id)
        except LookupError:
            raise Invalid(
                "after_id: not another item of that checklist", field="after_id"
            ) from None
        checklists.record_change(
            conn,
            at,
            "checklist.item_moved",
            found.card_id,
            checklist_id=checklist_id,
            item_id=item_id,
            previous_checklist_id=found.checklist_id,
            after_id=after_id,
        )
        return _reload_item(conn, at, item_id)

    return at.company.tenant.db.write(run)


def delete_item(at: Where, item_id: int) -> None:
    """The event keeps the text, since the item is gone afterwards."""

    def run(conn: sqlite3.Connection) -> None:
        found = _item(conn, at, item_id)
        repo.delete_item(conn, item_id)
        checklists.record_change(
            conn,
            at,
            "checklist.item_deleted",
            found.card_id,
            checklist_id=found.checklist_id,
            item_id=item_id,
            text=found.text,
        )

    at.company.tenant.db.write(run)
