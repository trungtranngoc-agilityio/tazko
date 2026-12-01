"""People on a card: assign someone, unassign them. Only people who may
open the board are assigned, never observers; assigning twice or
unassigning someone not on the card writes nothing."""

from __future__ import annotations

import sqlite3

from tazko.core.clock import now_iso
from tazko.core.errors import Conflict, NotFound
from tazko.db import events
from tazko.modules.boards import service as boards
from tazko.modules.cards import repository as repo
from tazko.modules.cards.service import Where, require_changeable_card


def _require_assignable(conn: sqlite3.Connection, at: Where, person_id: int) -> None:
    role = boards.role_on_board(conn, at.project_id, at.board_id, person_id)
    if role is None:
        raise NotFound()
    if role == "observer":
        raise Conflict("person: an observer is never on a card", code="OBSERVER_NOT_ASSIGNED")


def assign(at: Where, card_id: int, person_id: int) -> None:
    def run(conn: sqlite3.Connection) -> None:
        require_changeable_card(conn, at, card_id)
        _require_assignable(conn, at, person_id)
        if repo.add_member(conn, card_id, person_id):
            repo.touch_card(conn, card_id, now_iso())
            events.add(
                conn,
                "card.assigned",
                at.actor_id,
                board_id=at.board_id,
                card_id=card_id,
                person_id=person_id,
            )

    at.company.tenant.db.write(run)


def unassign(at: Where, card_id: int, person_id: int) -> None:
    """No check on the person: whoever is on the card can be taken off it."""

    def run(conn: sqlite3.Connection) -> None:
        require_changeable_card(conn, at, card_id)
        if repo.remove_member(conn, card_id, person_id):
            repo.touch_card(conn, card_id, now_iso())
            events.add(
                conn,
                "card.unassigned",
                at.actor_id,
                board_id=at.board_id,
                card_id=card_id,
                person_id=person_id,
            )

    at.company.tenant.db.write(run)
