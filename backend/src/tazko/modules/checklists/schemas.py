"""API contract for checklists and their items."""

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, ConfigDict, StrictBool, StringConstraints, model_validator

from tazko.core.fields import Id
from tazko.modules.checklists import service

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class ChecklistIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title


# Renaming takes the same body as making one.
ChecklistPatch = ChecklistIn


class ChecklistPosition(BaseModel):
    """Right after the checklist `after_id` of the same card; null puts it first."""

    model_config = ConfigDict(extra="forbid")

    after_id: Id | None


class ItemIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: Text


class ItemPatch(BaseModel):
    """Only the fields sent change; `done` ticks or unticks the item."""

    model_config = ConfigDict(extra="forbid")

    text: Text | None = None
    done: StrictBool | None = None

    @model_validator(mode="after")
    def _check(self) -> ItemPatch:
        sent = self.model_fields_set
        if not sent:
            raise ValueError("send at least one of: text, done")
        nulls = sorted(n for n in sent if getattr(self, n) is None)
        if nulls:
            raise ValueError(f"cannot be null: {', '.join(nulls)}")
        return self


class ItemPosition(BaseModel):
    """Into the checklist `checklist_id` of the same card, right after its item
    `after_id`; null puts it on top."""

    model_config = ConfigDict(extra="forbid")

    checklist_id: Id
    after_id: Id | None


class ItemOut(BaseModel):
    """`rank` sorts the items of a checklist as plain text; `done_at` is set
    while the item is ticked."""

    id: int
    checklist_id: int
    text: str
    rank: str
    done_at: str | None
    created_at: str

    @classmethod
    def of(cls, item: service.Item) -> ItemOut:
        return cls(
            id=item.id,
            checklist_id=item.checklist_id,
            text=item.text,
            rank=item.rank,
            done_at=item.done_at,
            created_at=item.created_at,
        )


class ChecklistOut(BaseModel):
    """A checklist with its items in order."""

    id: int
    card_id: int
    title: str
    rank: str
    created_at: str
    items: list[ItemOut]

    @classmethod
    def of(cls, found: service.ChecklistWithItems) -> ChecklistOut:
        k = found.row
        return cls(
            id=k.id,
            card_id=k.card_id,
            title=k.title,
            rank=k.rank,
            created_at=k.created_at,
            items=[ItemOut.of(i) for i in found.items],
        )
