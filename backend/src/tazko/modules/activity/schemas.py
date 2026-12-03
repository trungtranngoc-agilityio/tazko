"""API contract for activity."""

from __future__ import annotations

import builtins

from pydantic import BaseModel, ConfigDict

from tazko.modules.activity import service


class NamedOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class CardRefOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str


class LabelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    color: str


class EntryOut(BaseModel):
    """One event. `kind` is what happened (`card.moved`); each name is null when
    the event has none or the thing is gone. `list` is the card's list, or the
    list it left; `to_list` the list a card moved to; `person` the one put on
    or taken off a card; `fields` what an update changed."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str
    created_at: str
    actor: NamedOut | None
    card: CardRefOut | None
    list: NamedOut | None
    to_list: NamedOut | None
    label: LabelOut | None
    person: NamedOut | None
    # `list` is a field name above, so the built-in is named in full.
    fields: builtins.list[str]

    @classmethod
    def of(cls, entry: service.Entry) -> EntryOut:
        return cls.model_validate(entry)


class ActivityPage(BaseModel):
    """Newest first; `next` is the `before` for the next page, null at the end."""

    items: list[EntryOut]
    next: int | None
