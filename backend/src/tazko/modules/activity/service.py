"""Activity of a board or a card. Anyone who may open the board reads it,
observers too. An event names things by id; each is shown by its name now,
or not at all once it is gone, so text that was deleted never comes back."""

from __future__ import annotations

import builtins
import sqlite3
from dataclasses import dataclass, field

from tazko.modules.activity import repository as repo
from tazko.modules.activity.repository import Event
from tazko.modules.cards import service as cards
from tazko.modules.cards.service import Where


@dataclass(frozen=True)
class Named:
    id: int
    name: str


@dataclass(frozen=True)
class CardRef:
    id: int
    title: str


@dataclass(frozen=True)
class Label:
    id: int
    name: str
    color: str


@dataclass(frozen=True)
class Entry:
    id: int
    kind: str
    created_at: str
    actor: Named | None = None
    card: CardRef | None = None
    list: Named | None = None
    to_list: Named | None = None
    label: Label | None = None
    person: Named | None = None
    # `list` is a field name above, so the built-in is named in full.
    fields: builtins.list[str] = field(default_factory=builtins.list)


def _id(event: Event, key: str) -> int | None:
    value = event.payload.get(key)
    return value if isinstance(value, int) else None


@dataclass
class _Names:
    """The names one page of events points to, read in one query per kind."""

    people: dict[int, sqlite3.Row]
    cards: dict[int, sqlite3.Row]
    lists: dict[int, sqlite3.Row]
    labels: dict[int, sqlite3.Row]

    @classmethod
    def of(cls, conn: sqlite3.Connection, board_id: int, rows: list[Event]) -> _Names:
        def ids(*keys: str) -> set[int]:
            return {i for e in rows for k in keys if (i := _id(e, k)) is not None}

        actors = {e.actor_id for e in rows if e.actor_id is not None}
        return cls(
            people=repo.people(conn, actors | ids("person_id")),
            cards=repo.cards(conn, board_id, ids("card_id")),
            lists=repo.lists(conn, board_id, ids("list_id", "from_list", "to_list")),
            labels=repo.labels(conn, board_id, ids("label_id")),
        )

    def person(self, person_id: int | None) -> Named | None:
        row = self.people.get(person_id) if person_id is not None else None
        return Named(row["id"], row["name"]) if row else None

    def card(self, card_id: int | None) -> CardRef | None:
        row = self.cards.get(card_id) if card_id is not None else None
        return CardRef(row["id"], row["title"]) if row else None

    def list(self, list_id: int | None) -> Named | None:
        row = self.lists.get(list_id) if list_id is not None else None
        return Named(row["id"], row["name"]) if row else None

    def label(self, event: Event) -> Label | None:
        label_id = _id(event, "label_id")
        if label_id is None:
            return None
        if row := self.labels.get(label_id):
            return Label(label_id, row["name"], row["color"])
        # A deleted label's event keeps its name and colour, which are not text anyone wrote.
        name, color = event.payload.get("name"), event.payload.get("color")
        if isinstance(name, str) and isinstance(color, str):
            return Label(label_id, name, color)
        return None


def _entry(names: _Names, event: Event) -> Entry:
    fields = event.payload.get("fields")
    return Entry(
        id=event.id,
        kind=event.kind,
        created_at=event.created_at,
        actor=names.person(event.actor_id),
        card=names.card(_id(event, "card_id")),
        list=names.list(_id(event, "list_id") or _id(event, "from_list")),
        to_list=names.list(_id(event, "to_list")),
        label=names.label(event),
        person=names.person(_id(event, "person_id")),
        fields=[f for f in fields if isinstance(f, str)] if isinstance(fields, list) else [],
    )


def _page(
    at: Where, card_id: int | None, *, before: int | None, limit: int
) -> tuple[list[Entry], int | None]:
    def run(conn: sqlite3.Connection) -> list[Entry]:
        if card_id is None:
            cards.require_readable_board(conn, at)
        else:
            cards.require_readable_card(conn, at, card_id)
        rows = repo.page(conn, at.board_id, card_id=card_id, before=before, limit=limit + 1)
        names = _Names.of(conn, at.board_id, rows[:limit])
        return [_entry(names, e) for e in rows]

    entries = at.company.tenant.db.read(run)
    more = len(entries) > limit
    entries = entries[:limit]
    return entries, (entries[-1].id if more else None)


def board_activity(at: Where, *, before: int | None, limit: int) -> tuple[list[Entry], int | None]:
    """One page of the board's events, newest first, and the cursor for the next."""
    return _page(at, None, before=before, limit=limit)


def card_activity(
    at: Where, card_id: int, *, before: int | None, limit: int
) -> tuple[list[Entry], int | None]:
    """One page of the card's events, newest first, and the cursor for the next."""
    return _page(at, card_id, before=before, limit=limit)
