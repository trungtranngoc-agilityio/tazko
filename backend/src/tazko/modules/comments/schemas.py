"""API contract for comments."""

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from tazko.modules.comments import service

# Plain text; line breaks are kept and shown as text.
Body = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10_000)]


class CommentIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    body: Body


# Editing takes the same body as writing one.
CommentPatch = CommentIn


class AuthorOut(BaseModel):
    id: int
    name: str


class CommentOut(BaseModel):
    """`author` is null when the author's copy is gone; `edited_at` is set
    once the text was changed."""

    id: int
    card_id: int
    author: AuthorOut | None
    body: str
    created_at: str
    edited_at: str | None

    @classmethod
    def of(cls, found: service.Comment) -> CommentOut:
        author = (
            AuthorOut(id=found.author_id, name=found.author_name or "")
            if found.author_id is not None
            else None
        )
        return cls(
            id=found.id,
            card_id=found.card_id,
            author=author,
            body=found.body,
            created_at=found.created_at,
            edited_at=found.edited_at,
        )


class CommentPage(BaseModel):
    """Newest first; `next` is the `before` for the next page, null at the end."""

    items: list[CommentOut]
    next: int | None
