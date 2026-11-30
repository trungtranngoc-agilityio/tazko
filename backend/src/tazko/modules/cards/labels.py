"""Labels on a card: put one on, take one off. The label must be of the
card's own board; adding twice or removing one the card does not wear
writes nothing."""

from __future__ import annotations

import sqlite3

from tazko.core.clock import now_iso
from tazko.db import events
from tazko.modules.cards import repository as repo
from tazko.modules.cards.service import Where, require_changeable_card
from tazko.modules.labels import service as labels


def put_label(at: Where, card_id: int, label_id: int) -> None:
    def run(conn: sqlite3.Connection) -> None:
        require_changeable_card(conn, at, card_id)
        labels.require_label(conn, at.board_id, label_id)
        if repo.add_label(conn, card_id, label_id):
            repo.touch_card(conn, card_id, now_iso())
            events.add(
                conn,
                "card.labeled",
                at.actor_id,
                board_id=at.board_id,
                card_id=card_id,
                label_id=label_id,
            )

    at.company.tenant.db.write(run)


def remove_label(at: Where, card_id: int, label_id: int) -> None:
    def run(conn: sqlite3.Connection) -> None:
        require_changeable_card(conn, at, card_id)
        labels.require_label(conn, at.board_id, label_id)
        if repo.remove_label(conn, card_id, label_id):
            repo.touch_card(conn, card_id, now_iso())
            events.add(
                conn,
                "card.unlabeled",
                at.actor_id,
                board_id=at.board_id,
                card_id=card_id,
                label_id=label_id,
            )

    at.company.tenant.db.write(run)
