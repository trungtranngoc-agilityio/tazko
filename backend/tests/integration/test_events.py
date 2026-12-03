"""Every change to a board writes one event of its kind, on that board. One
table names the changes each write route on a board makes, every one of them,
so a route added without an entry fails the first test, and a change that
writes no event, two, or the wrong kind fails the second. Fixtures:
conftest.py (pia, launch); helpers: company.py and the module tests."""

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
    """One request that makes one change; `given` prepares what it needs."""

    method: str
    route: str
    kind: str
    path: Callable[[Board], str]
    body: Callable[[Board], Any] = lambda b: None
    given: Callable[[Board], None] = lambda b: None


def _patch(b: Board, route: str, body: Any) -> None:
    got = write(b.client, "PATCH", f"{b.path}{route}", body)
    assert got.status_code < 300, got.text


B, LIST, CARD = "/{board_id}", "/{board_id}/lists/{list_id}", "/{board_id}/cards/{card_id}"
ITEM = "/{board_id}/checklist-items/{item_id}"


def _board(kind: str, body: Any, given: Callable[[Board], None] = lambda b: None) -> Change:
    return Change("PATCH", B, kind, lambda b: b.path, lambda b: body, given)


def _list(kind: str, body: Any, given: Callable[[Board], None] = lambda b: None) -> Change:
    return Change("PATCH", LIST, kind, lambda b: f"{b.path}/lists/{b.todo}", lambda b: body, given)


def _card(kind: str, body: Any, given: Callable[[Board], None] = lambda b: None) -> Change:
    return Change("PATCH", CARD, kind, lambda b: f"{b.path}/cards/{b.card}", lambda b: body, given)


def _item(kind: str, body: Any, given: Callable[[Board], None] = lambda b: None) -> Change:
    return Change(
        "PATCH", ITEM, kind, lambda b: f"{b.path}/checklist-items/{b.item}", lambda b: body, given
    )


CHANGES: list[Change] = [
    Change(
        "POST", "", "board.created", lambda b: b.path.rsplit("/", 1)[0], lambda b: {"name": "Next"}
    ),
    _board("board.updated", {"name": "Renamed"}),
    _board("board.archived", {"archived": True}),
    _board("board.restored", {"archived": False}, lambda b: _patch(b, "", {"archived": True})),
    Change(
        "PUT",
        f"{B}/access",
        "board.access_changed",
        lambda b: f"{b.path}/access",
        lambda b: {"restricted": True, "people": []},
    ),
    Change("PUT", f"{B}/star", "board.starred", lambda b: f"{b.path}/star"),
    Change(
        "DELETE",
        f"{B}/star",
        "board.unstarred",
        lambda b: f"{b.path}/star",
        given=lambda b: b.put("/star"),
    ),
    Change(
        "POST",
        f"{B}/lists",
        "list.created",
        lambda b: f"{b.path}/lists",
        lambda b: {"name": "Later"},
    ),
    _list("list.updated", {"name": "Soon"}),
    _list("list.archived", {"archived": True}),
    _list(
        "list.restored",
        {"archived": False},
        lambda b: _patch(b, f"/lists/{b.todo}", {"archived": True}),
    ),
    Change(
        "PUT",
        f"{LIST}/position",
        "list.moved",
        lambda b: f"{b.path}/lists/{b.todo}/position",
        lambda b: {"after_id": b.done},
    ),
    Change(
        "POST",
        f"{LIST}/cards",
        "card.created",
        lambda b: f"{b.path}/lists/{b.todo}/cards",
        lambda b: {"title": "Another"},
    ),
    _card("card.updated", {"title": "Retitled"}),
    _card("card.completed", {"done": True}),
    _card(
        "card.reopened", {"done": False}, lambda b: _patch(b, f"/cards/{b.card}", {"done": True})
    ),
    _card("card.archived", {"archived": True}),
    _card(
        "card.restored",
        {"archived": False},
        lambda b: _patch(b, f"/cards/{b.card}", {"archived": True}),
    ),
    Change(
        "PUT",
        f"{CARD}/position",
        "card.moved",
        lambda b: f"{b.path}/cards/{b.card}/position",
        lambda b: {"list_id": b.done, "after_id": None},
    ),
    Change(
        "PUT",
        f"{CARD}/labels/{{label_id}}",
        "card.labeled",
        lambda b: f"{b.path}/cards/{b.card}/labels/{b.label}",
    ),
    Change(
        "DELETE",
        f"{CARD}/labels/{{label_id}}",
        "card.unlabeled",
        lambda b: f"{b.path}/cards/{b.card}/labels/{b.label}",
        given=lambda b: b.put(f"/cards/{b.card}/labels/{b.label}"),
    ),
    Change(
        "PUT",
        f"{CARD}/members/{{person_id}}",
        "card.assigned",
        lambda b: f"{b.path}/cards/{b.card}/members/{b.person}",
    ),
    Change(
        "DELETE",
        f"{CARD}/members/{{person_id}}",
        "card.unassigned",
        lambda b: f"{b.path}/cards/{b.card}/members/{b.person}",
        given=lambda b: b.put(f"/cards/{b.card}/members/{b.person}"),
    ),
    Change(
        "DELETE",
        CARD,
        "card.deleted",
        lambda b: f"{b.path}/cards/{b.card}",
        given=lambda b: _patch(b, f"/cards/{b.card}", {"archived": True}),
    ),
    Change(
        "POST",
        f"{B}/labels",
        "label.created",
        lambda b: f"{b.path}/labels",
        lambda b: {"name": "Blocked", "color": "red"},
    ),
    Change(
        "PATCH",
        f"{B}/labels/{{label_id}}",
        "label.updated",
        lambda b: f"{b.path}/labels/{b.label}",
        lambda b: {"name": "Late"},
    ),
    Change(
        "DELETE",
        f"{B}/labels/{{label_id}}",
        "label.deleted",
        lambda b: f"{b.path}/labels/{b.label}",
    ),
    Change(
        "POST",
        f"{CARD}/comments",
        "comment.created",
        lambda b: f"{b.path}/cards/{b.card}/comments",
        lambda b: {"body": "Looks good"},
    ),
    Change(
        "PATCH",
        f"{B}/comments/{{comment_id}}",
        "comment.edited",
        lambda b: f"{b.path}/comments/{b.comment}",
        lambda b: {"body": "Looks fine"},
    ),
    Change(
        "DELETE",
        f"{B}/comments/{{comment_id}}",
        "comment.deleted",
        lambda b: f"{b.path}/comments/{b.comment}",
    ),
    Change(
        "POST",
        f"{CARD}/checklists",
        "checklist.created",
        lambda b: f"{b.path}/cards/{b.card}/checklists",
        lambda b: {"title": "Checks"},
    ),
    Change(
        "PATCH",
        f"{B}/checklists/{{checklist_id}}",
        "checklist.renamed",
        lambda b: f"{b.path}/checklists/{b.steps}",
        lambda b: {"title": "Stages"},
    ),
    Change(
        "PUT",
        f"{B}/checklists/{{checklist_id}}/position",
        "checklist.moved",
        lambda b: f"{b.path}/checklists/{b.steps}/position",
        lambda b: {"after_id": b.more},
    ),
    Change(
        "DELETE",
        f"{B}/checklists/{{checklist_id}}",
        "checklist.deleted",
        lambda b: f"{b.path}/checklists/{b.more}",
    ),
    Change(
        "POST",
        f"{B}/checklists/{{checklist_id}}/items",
        "checklist.item_added",
        lambda b: f"{b.path}/checklists/{b.steps}/items",
        lambda b: {"text": "Proofread"},
    ),
    _item("checklist.item_updated", {"text": "Print"}),
    _item("checklist.item_completed", {"done": True}),
    _item(
        "checklist.item_reopened",
        {"done": False},
        lambda b: _patch(b, f"/checklist-items/{b.item}", {"done": True}),
    ),
    Change(
        "PUT",
        f"{ITEM}/position",
        "checklist.item_moved",
        lambda b: f"{b.path}/checklist-items/{b.item}/position",
        lambda b: {"checklist_id": b.more, "after_id": None},
    ),
    Change(
        "DELETE", ITEM, "checklist.item_deleted", lambda b: f"{b.path}/checklist-items/{b.item}"
    ),
]


def _api_routes(routes: Iterable[BaseRoute]) -> Iterator[APIRoute]:
    """The app's routes, with each included router opened up."""
    for route in routes:
        if isinstance(route, APIRoute):
            yield route
        # FastAPI keeps an included router whole; its routes are on `original_router`.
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


def board_id(board: Board) -> int:
    return int(board.path.rsplit("/", 1)[1])


def events(tenants: Tenants) -> list[tuple[str, int | None]]:
    return [
        (r[0], r[1]) for r in company_rows(tenants, "SELECT type, board_id FROM events ORDER BY id")
    ]


def test_every_write_route_on_a_board_names_its_changes_here(client: TestClient) -> None:
    assert board_write_routes(client) == {(c.method, c.route) for c in CHANGES}


@pytest.mark.parametrize("change", CHANGES, ids=lambda c: f"{c.method} {c.route or '/'} {c.kind}")
def test_every_change_to_a_board_writes_one_event_of_its_kind_on_that_board(
    board: Board, tenants: Tenants, change: Change
) -> None:
    change.given(board)
    before = events(tenants)

    got = write(board.client, change.method, change.path(board), change.body(board))

    assert got.status_code < 300, got.text
    # A new board's event is on the new board; every other change is on this one.
    on = got.json()["id"] if change.kind == "board.created" else board_id(board)
    assert events(tenants)[len(before) :] == [(change.kind, on)]


def test_a_request_that_makes_several_changes_writes_one_event_for_each(
    board: Board, tenants: Tenants
) -> None:
    before = events(tenants)

    got = write(
        board.client,
        "PATCH",
        f"{board.path}/cards/{board.card}",
        {"title": "Final brief", "done": True, "archived": True},
    )

    assert got.status_code == 200, got.text
    on = board_id(board)
    assert events(tenants)[len(before) :] == [
        ("card.updated", on),
        ("card.completed", on),
        ("card.archived", on),
    ]
