"""API contract for lists and cards."""

from __future__ import annotations

from datetime import UTC
from typing import Annotated

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    StrictBool,
    StringConstraints,
    model_validator,
)

from tazko.core.clock import iso
from tazko.core.fields import ColorKey, Id, Name
from tazko.modules.cards import archived, service

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=512)]
# HTML from the description editor; the service cleans it and checks the length again.
RichText = Annotated[str, StringConstraints(max_length=service.DESCRIPTION_CAP)]


def _says_what_changes(model: BaseModel, *fields: str, nullable: tuple[str, ...] = ()) -> None:
    sent = model.model_fields_set
    if not sent:
        raise ValueError(f"send at least one of: {', '.join(fields)}")
    nulls = sorted(n for n in sent if getattr(model, n) is None and n not in nullable)
    if nulls:
        raise ValueError(f"cannot be null: {', '.join(nulls)}")


class ListIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name


class ListPatch(BaseModel):
    """Only the fields sent change. `archived` archives or restores the list."""

    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    archived: bool | None = None

    @model_validator(mode="after")
    def _check(self) -> ListPatch:
        _says_what_changes(self, "name", "archived")
        return self


class ListPosition(BaseModel):
    """Right after the list `after_id` of the same board; null puts it first."""

    model_config = ConfigDict(extra="forbid")

    after_id: Id | None


class CardIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title


class CardPatch(BaseModel):
    """Only the fields sent change. Null clears `due_at` and `cover_color`;
    `done` marks the card done or not; `archived` archives or restores it."""

    model_config = ConfigDict(extra="forbid")

    title: Title | None = None
    description: RichText | None = None
    due_at: AwareDatetime | None = None
    done: StrictBool | None = None
    cover_color: ColorKey | None = None
    archived: bool | None = None

    @model_validator(mode="after")
    def _check(self) -> CardPatch:
        _says_what_changes(
            self,
            "title",
            "description",
            "due_at",
            "done",
            "cover_color",
            "archived",
            nullable=("due_at", "cover_color"),
        )
        if self.due_at is not None:
            try:
                utc = self.due_at.astimezone(UTC)
            except OverflowError:
                raise ValueError("due_at: out of range") from None
            if not 1970 <= utc.year <= 9998:
                raise ValueError("due_at: between 1970 and 9998")
        return self

    def fields(self) -> dict[str, str | None]:
        """The card columns sent, with the due date as UTC text."""
        sent = self.model_fields_set
        out: dict[str, str | None] = {}
        if "title" in sent:
            out["title"] = self.title
        if "description" in sent:
            out["description"] = self.description
        if "due_at" in sent:
            out["due_at"] = iso(self.due_at) if self.due_at else None
        if "cover_color" in sent:
            out["cover_color"] = self.cover_color
        return out


class CardPosition(BaseModel):
    """Into the list `list_id` of the same board, right after the card
    `after_id` of that list; null puts it on top."""

    model_config = ConfigDict(extra="forbid")

    list_id: Id
    after_id: Id | None


class CardOut(BaseModel):
    """What a card tile shows. `rank` sorts the cards of a list as plain text;
    `label_ids` are labels of the board and `member_ids` the people on the
    card, smallest id first; `checklist_items` counts the items of all its
    checklists, `checklist_done` the ticked ones and `comments` its comments."""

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
    label_ids: list[int]
    member_ids: list[int]
    checklist_items: int
    checklist_done: int
    comments: int

    @classmethod
    def of(cls, card: service.Card) -> CardOut:
        return cls(
            id=card.id,
            list_id=card.list_id,
            title=card.title,
            rank=card.rank,
            due_at=card.due_at,
            done_at=card.done_at,
            cover_color=card.cover_color,
            created_at=card.created_at,
            updated_at=card.updated_at,
            archived_at=card.archived_at,
            label_ids=list(card.label_ids),
            member_ids=list(card.member_ids),
            checklist_items=card.checklist_items,
            checklist_done=card.checklist_done,
            comments=card.comments,
        )


class CardDetailOut(CardOut):
    """A card as its dialog shows it: the tile's fields and the description,
    which is HTML already cleaned to the allow-list on the server."""

    description: str

    @classmethod
    def of_detail(cls, found: service.CardDetail) -> CardDetailOut:
        return cls(**CardOut.of(found.card).model_dump(), description=found.description)


class ListOut(BaseModel):
    """A list with its open cards in order."""

    id: int
    board_id: int
    name: str
    rank: str
    created_at: str
    archived_at: str | None
    cards: list[CardOut]

    @classmethod
    def of(cls, found: service.ListWithCards) -> ListOut:
        lst = found.row
        return cls(
            id=lst.id,
            board_id=lst.board_id,
            name=lst.name,
            rank=lst.rank,
            created_at=lst.created_at,
            archived_at=lst.archived_at,
            cards=[CardOut.of(card) for card in found.cards],
        )


# --- archived items -----------------------------------------------------------------------


def cursor_text(cursor: tuple[str, int] | None) -> str | None:
    """A page's `next`: when the last row was archived and its id, as `<time>~<id>`."""
    return None if cursor is None else f"{cursor[0]}~{cursor[1]}"


class ArchivedCardOut(BaseModel):
    """An archived card with the list it goes back to when restored;
    `list_archived` says that list must be restored first."""

    id: int
    title: str
    list_id: int
    list_name: str
    list_archived: bool
    archived_at: str


class ArchivedCardPage(BaseModel):
    """Newest archived first; `next` is the `before` for the next page, and
    `total` counts every archived card of the board."""

    items: list[ArchivedCardOut]
    next: str | None
    total: int

    @classmethod
    def of(cls, page: archived.Page[archived.ArchivedCard]) -> ArchivedCardPage:
        return cls(
            items=[
                ArchivedCardOut(
                    id=c.id,
                    title=c.title,
                    list_id=c.list_id,
                    list_name=c.list_name,
                    list_archived=c.list_archived,
                    archived_at=c.archived_at,
                )
                for c in page.items
            ],
            next=cursor_text(page.next),
            total=page.total,
        )


class ArchivedListOut(BaseModel):
    """An archived list; `cards` counts the open cards it hides."""

    id: int
    name: str
    cards: int
    archived_at: str


class ArchivedListPage(BaseModel):
    """As ArchivedCardPage, for lists."""

    items: list[ArchivedListOut]
    next: str | None
    total: int

    @classmethod
    def of(cls, page: archived.Page[archived.ArchivedList]) -> ArchivedListPage:
        return cls(
            items=[
                ArchivedListOut(id=x.id, name=x.name, cards=x.cards, archived_at=x.archived_at)
                for x in page.items
            ],
            next=cursor_text(page.next),
            total=page.total,
        )
