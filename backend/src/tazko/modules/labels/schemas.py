"""API contract for a board's labels."""

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator

from tazko.core.fields import ColorKey
from tazko.modules.labels import service

# A label may be a colour only, so the name may be empty.
LabelName = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]


class LabelIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: LabelName = ""
    color: ColorKey


class LabelPatch(BaseModel):
    """Only the fields sent change."""

    model_config = ConfigDict(extra="forbid")

    name: LabelName | None = None
    color: ColorKey | None = None

    @model_validator(mode="after")
    def _check(self) -> LabelPatch:
        sent = self.model_fields_set
        if not sent:
            raise ValueError("send at least one of: name, color")
        nulls = sorted(n for n in sent if getattr(self, n) is None)
        if nulls:
            raise ValueError(f"cannot be null: {', '.join(nulls)}")
        return self


class LabelOut(BaseModel):
    id: int
    board_id: int
    name: str
    color: str
    created_at: str

    @classmethod
    def of(cls, label: service.Label) -> LabelOut:
        return cls(
            id=label.id,
            board_id=label.board_id,
            name=label.name,
            color=label.color,
            created_at=label.created_at,
        )
