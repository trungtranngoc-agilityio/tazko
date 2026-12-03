"""Every change to a board writes one event in the same transaction. One table
names a change for each write route on a board, so a route added without an
entry here fails the first test, and one that writes no event, or two, fails
the second. Fixtures: conftest.py (pia, launch); helpers: company.py and the
module tests."""

from __future__ import annotations

from collections.abc import Callable, Iterable, Iterator
from dataclasses import dataclass
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from starlette.routing import BaseRoute

from tazko.db.tenant import Tenants
from tazko.modules.users.service import User
from tests.integration.company import as_, company_rows, write
from tests.integration.oidc import FakeGoogle
from tests.integration.test_cards import add_card, add_list, make_board
from tests.integration.test_checklist_items import add_item
from tests.integration.test_checklists import add_checklist
from tests.integration.test_comments import add_comment
from tests.integration.test_labels import add_label

PREFIX = "/api/orgs/{slug}/projects/{project_id}/boards"


@dataclass
class Board:
    """A board with one of everything a change can point to, made by Pia."""

    client: TestClient
    path: str
    person: int
    todo: int
    done: int
    card: int
    label: int
    comment: int
    steps: int
    more: int
    item: int

    def put(self, route: str, body: Any = None) -> None:
        got = write(self.client, "PUT", f"{self.path}{route}", body)
        assert got.status_code < 300, got.text


@dataclass(frozen=True)
class Change:
    """One request that changes one thing; `given` prepares what it needs."""

    path: Callable[[Board], str]
    body: Callable[[Board], Any] = lambda b: None
    given: Callable[[Board], None] = lambda b: None


def _archived(b: Board) -> None:
    write(b.client, "PATCH", f"{b.path}/cards/{b.card}", {"archived": True})


CHANGES: dict[tuple[str, str], Change] = {
    ("POST", ""): Change(lambda b: b.path.rsplit("/", 1)[0], lambda b: {"name": "Next"}),
    ("PATCH", "/{board_id}"): Change(lambda b: b.path, lambda b: {"name": "Renamed"}),
    ("PUT", "/{board_id}/access"): Change(
        lambda b: f"{b.path}/access", lambda b: {"restricted": True, "people": []}
    ),
    ("PUT", "/{board_id}/star"): Change(lambda b: f"{b.path}/star"),
    ("DELETE", "/{board_id}/star"): Change(
        lambda b: f"{b.path}/star", given=lambda b: b.put("/star")
    ),
    ("POST", "/{board_id}/lists"): Change(lambda b: f"{b.path}/lists", lambda b: {"name": "Later"}),
    ("PATCH", "/{board_id}/lists/{list_id}"): Change(
        lambda b: f"{b.path}/lists/{b.todo}", lambda b: {"name": "Soon"}
    ),
    ("PUT", "/{board_id}/lists/{list_id}/position"): Change(
        lambda b: f"{b.path}/lists/{b.todo}/position", lambda b: {"after_id": b.done}
    ),
    ("POST", "/{board_id}/lists/{list_id}/cards"): Change(
        lambda b: f"{b.path}/lists/{b.todo}/cards", lambda b: {"title": "Another"}
    ),
    ("PATCH", "/{board_id}/cards/{card_id}"): Change(
        lambda b: f"{b.path}/cards/{b.card}", lambda b: {"title": "Retitled"}
    ),
    ("PUT", "/{board_id}/cards/{card_id}/position"): Change(
        lambda b: f"{b.path}/cards/{b.card}/position",
        lambda b: {"list_id": b.done, "after_id": None},
    ),
    ("PUT", "/{board_id}/cards/{card_id}/labels/{label_id}"): Change(
        lambda b: f"{b.path}/cards/{b.card}/labels/{b.label}"
    ),
    ("DELETE", "/{board_id}/cards/{card_id}/labels/{label_id}"): Change(
        lambda b: f"{b.path}/cards/{b.card}/labels/{b.label}",
        given=lambda b: b.put(f"/cards/{b.card}/labels/{b.label}"),
    ),
    ("PUT", "/{board_id}/cards/{card_id}/members/{person_id}"): Change(
        lambda b: f"{b.path}/cards/{b.card}/members/{b.person}"
    ),
    ("DELETE", "/{board_id}/cards/{card_id}/members/{person_id}"): Change(
        lambda b: f"{b.path}/cards/{b.card}/members/{b.person}",
        given=lambda b: b.put(f"/cards/{b.card}/members/{b.person}"),
    ),
    ("DELETE", "/{board_id}/cards/{card_id}"): Change(
        lambda b: f"{b.path}/cards/{b.card}", given=_archived
    ),
    ("POST", "/{board_id}/labels"): Change(
        lambda b: f"{b.path}/labels", lambda b: {"name": "Blocked", "color": "red"}
    ),
    ("PATCH", "/{board_id}/labels/{label_id}"): Change(
        lambda b: f"{b.path}/labels/{b.label}", lambda b: {"name": "Late"}
    ),
    ("DELETE", "/{board_id}/labels/{label_id}"): Change(lambda b: f"{b.path}/labels/{b.label}"),
    ("POST", "/{board_id}/cards/{card_id}/comments"): Change(
        lambda b: f"{b.path}/cards/{b.card}/comments", lambda b: {"body": "Looks good"}
    ),
    ("PATCH", "/{board_id}/comments/{comment_id}"): Change(
        lambda b: f"{b.path}/comments/{b.comment}", lambda b: {"body": "Looks fine"}
    ),
    ("DELETE", "/{board_id}/comments/{comment_id}"): Change(
        lambda b: f"{b.path}/comments/{b.comment}"
    ),
    ("POST", "/{board_id}/cards/{card_id}/checklists"): Change(
        lambda b: f"{b.path}/cards/{b.card}/checklists", lambda b: {"title": "Checks"}
    ),
    ("PATCH", "/{board_id}/checklists/{checklist_id}"): Change(
        lambda b: f"{b.path}/checklists/{b.steps}", lambda b: {"title": "Stages"}
    ),
    ("PUT", "/{board_id}/checklists/{checklist_id}/position"): Change(
        lambda b: f"{b.path}/checklists/{b.steps}/position", lambda b: {"after_id": b.more}
    ),
    ("DELETE", "/{board_id}/checklists/{checklist_id}"): Change(
        lambda b: f"{b.path}/checklists/{b.more}"
    ),
    ("POST", "/{board_id}/checklists/{checklist_id}/items"): Change(
        lambda b: f"{b.path}/checklists/{b.steps}/items", lambda b: {"text": "Proofread"}
    ),
    ("PATCH", "/{board_id}/checklist-items/{item_id}"): Change(
        lambda b: f"{b.path}/checklist-items/{b.item}", lambda b: {"text": "Print"}
    ),
    ("PUT", "/{board_id}/checklist-items/{item_id}/position"): Change(
        lambda b: f"{b.path}/checklist-items/{b.item}/position",
        lambda b: {"checklist_id": b.more, "after_id": None},
    ),
    ("DELETE", "/{board_id}/checklist-items/{item_id}"): Change(
        lambda b: f"{b.path}/checklist-items/{b.item}"
    ),
}


def _api_routes(routes: Iterable[BaseRoute]) -> Iterator[APIRoute]:
    """The app's routes, with each included router opened up."""
    for route in routes:
        if isinstance(route, APIRoute):
            yield route
        elif inner := getattr(route, "original_router", None):
            yield from _api_routes(inner.routes)


def board_write_routes(client: TestClient) -> set[tuple[str, str]]:
    """Every route that changes a board or something on it, as (method, path
    after the boards prefix)."""
    app = client.app
    assert isinstance(app, FastAPI)
    return {
        (method, route.path.removeprefix(PREFIX))
        for route in _api_routes(app.routes)
        if route.path.startswith(PREFIX)
        for method in (route.methods or set()) - {"GET", "HEAD"}
    }


@pytest.fixture
def board(client: TestClient, google: FakeGoogle, pia: User, launch: int) -> Board:
    as_(client, google, pia)
    path = make_board(client, launch)
    todo, done = add_list(client, path, "To do"), add_list(client, path, "Done")
    card = add_card(client, path, todo, "Write the brief")
    steps = add_checklist(client, path, card, "Steps")
    return Board(
        client=client,
        path=path,
        person=pia.id,
        todo=todo,
        done=done,
        card=card,
        label=add_label(client, path, "Urgent", "teal"),
        comment=add_comment(client, path, card, "Draft is ready."),
        steps=steps,
        more=add_checklist(client, path, card, "More"),
        item=add_item(client, path, steps, "Write"),
    )


def events(tenants: Tenants) -> list[tuple[str, int | None]]:
    return [
        (r[0], r[1]) for r in company_rows(tenants, "SELECT type, board_id FROM events ORDER BY id")
    ]


def test_every_write_route_on_a_board_names_a_change_here(client: TestClient) -> None:
    assert board_write_routes(client) == set(CHANGES)


@pytest.mark.parametrize("route", sorted(CHANGES), ids=lambda r: f"{r[0]} {r[1] or '/'}")
def test_every_change_to_a_board_writes_one_event_on_that_board(
    board: Board, tenants: Tenants, route: tuple[str, str]
) -> None:
    method, _ = route
    change = CHANGES[route]
    change.given(board)
    before = events(tenants)

    got = write(board.client, method, change.path(board), change.body(board))

    assert got.status_code < 300, got.text
    added = events(tenants)[len(before) :]
    assert len(added) == 1, added
    # A new board's event is on the new board; every other change is on this one.
    on = got.json()["id"] if route == ("POST", "") else int(board.path.rsplit("/", 1)[1])
    assert added[0][1] == on
