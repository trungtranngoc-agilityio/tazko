"""Items of a checklist over HTTP: add, edit, tick, reorder (also across
checklists of the card), delete; who may, and what the board tiles count.
Fixtures: conftest.py (pia, max_, launch); helpers: test_checklists.py."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from tazko.db.tenant import Tenants
from tazko.modules.checklists import repository as checklists_repo
from tazko.modules.checklists import service as checklists_service
from tazko.modules.users.service import User
from tests.integration.company import as_, join, write
from tests.integration.oidc import FakeGoogle
from tests.integration.test_cards import add_card, add_list, event_types, make_board
from tests.integration.test_checklists import a_card, add_checklist, checklists, payloads


@pytest.fixture
def board(client: TestClient, google: FakeGoogle, pia: User, max_: User, launch: int) -> str:
    """A board of Launch, where Max is a member; signed in as Max at the end."""
    join(client, google, launch, max_, "member", by=pia)
    path = make_board(client, launch)
    as_(client, google, max_)
    return path


def add_item(client: TestClient, board: str, checklist: int, text: str) -> int:
    made = write(client, "POST", f"{board}/checklists/{checklist}/items", {"text": text})
    assert made.status_code == 201, made.text
    item_id: int = made.json()["id"]
    return item_id


def counts(client: TestClient, board: str, card: int) -> tuple[int, int]:
    """The tile's checklist badge: (items, ticked items)."""
    found = next(
        c for lst in client.get(f"{board}/lists").json() for c in lst["cards"] if c["id"] == card
    )
    return found["checklist_items"], found["checklist_done"]


# --- adding and counting ------------------------------------------------------------------


def test_a_member_adds_items_and_the_checklist_reads_them_in_order(
    client: TestClient, tenants: Tenants, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = a_card(client, board)
    qa = add_checklist(client, board, card, "QA")
    monkeypatch.setattr(checklists_service, "now_iso", lambda: "2099-01-01T00:00:00.000Z")

    made = write(client, "POST", f"{board}/checklists/{qa}/items", {"text": " Tab order "})
    add_item(client, board, qa, "Narrow screens")

    assert made.status_code == 201
    assert made.headers["location"] == f"{board}/checklist-items/{made.json()['id']}"
    assert (made.json()["checklist_id"], made.json()["text"], made.json()["done_at"]) == (
        qa,
        "Tab order",
        None,
    )
    assert checklists(client, board, card) == [("QA", ["Tab order", "Narrow screens"])]
    assert client.get(f"{board}/cards/{card}").json()["updated_at"] == "2099-01-01T00:00:00.000Z"
    assert event_types(tenants)[-2:] == ["checklist.item_added", "checklist.item_added"]
    assert payloads(tenants, "checklist.item_added")[0]["text"] == "Tab order"


def test_the_tiles_count_checklist_items_and_the_done_ones(client: TestClient, board: str) -> None:
    card, bare = a_card(client, board), a_card(client, board)
    first, second = add_checklist(client, board, card), add_checklist(client, board, card)
    ticked, other = add_item(client, board, first, "One"), add_item(client, board, first, "Two")
    add_item(client, board, second, "Three")

    write(client, "PATCH", f"{board}/checklist-items/{ticked}", {"done": True})
    after_tick = counts(client, board, card)
    write(client, "DELETE", f"{board}/checklist-items/{other}")
    write(client, "DELETE", f"{board}/checklists/{second}")

    assert after_tick == (3, 1)
    assert counts(client, board, card) == (1, 1)
    assert counts(client, board, bare) == (0, 0)


# --- changing -----------------------------------------------------------------------------


def test_a_member_edits_ticks_and_deletes_items(
    client: TestClient, tenants: Tenants, board: str
) -> None:
    card = a_card(client, board)
    qa = add_checklist(client, board, card, "QA")
    first, second = add_item(client, board, qa, "Tab order"), add_item(client, board, qa, "Zoom")

    edited = write(client, "PATCH", f"{board}/checklist-items/{first}", {"text": "Tabs"})
    ticked = write(client, "PATCH", f"{board}/checklist-items/{first}", {"done": True})
    write(client, "PATCH", f"{board}/checklist-items/{second}", {"done": True})
    unticked = write(client, "PATCH", f"{board}/checklist-items/{second}", {"done": False})
    gone = write(client, "DELETE", f"{board}/checklist-items/{second}")

    assert (edited.status_code, edited.json()["text"]) == (200, "Tabs")
    assert ticked.json()["done_at"] is not None
    assert unticked.json()["done_at"] is None
    assert gone.status_code == 204
    assert checklists(client, board, card) == [("QA", ["Tabs ✓"])]
    assert event_types(tenants)[-5:] == [
        "checklist.item_updated",
        "checklist.item_completed",
        "checklist.item_completed",
        "checklist.item_reopened",
        "checklist.item_deleted",
    ]
    assert payloads(tenants, "checklist.item_deleted")[-1]["text"] == "Zoom"


def test_deleting_a_checklist_takes_its_items(
    client: TestClient, tenants: Tenants, board: str
) -> None:
    card = a_card(client, board)
    qa, docs = add_checklist(client, board, card, "QA"), add_checklist(client, board, card, "Docs")
    add_item(client, board, qa, "A")
    add_item(client, board, docs, "B")
    add_item(client, board, docs, "C")

    write(client, "DELETE", f"{board}/checklists/{docs}")

    assert checklists(client, board, card) == [("QA", ["A"])]
    deleted = payloads(tenants, "checklist.deleted")[-1]
    assert (deleted["title"], deleted["items"]) == ("Docs", 2)


@pytest.mark.parametrize(
    "body", [{"text": "Tabs"}, {"done": False}, {"text": "Tabs", "done": False}]
)
def test_an_item_change_that_changes_nothing_writes_nothing(
    client: TestClient,
    tenants: Tenants,
    board: str,
    monkeypatch: pytest.MonkeyPatch,
    body: dict[str, Any],
) -> None:
    card = a_card(client, board)
    item = add_item(client, board, add_checklist(client, board, card), "Tabs")
    before = client.get(f"{board}/cards/{card}").json()
    events = len(event_types(tenants))
    monkeypatch.setattr(checklists_service, "now_iso", lambda: "2099-03-03T00:00:00.000Z")

    same = write(client, "PATCH", f"{board}/checklist-items/{item}", body)

    assert same.status_code == 200
    assert client.get(f"{board}/cards/{card}").json() == before
    assert len(event_types(tenants)) == events


def test_items_reorder_also_across_checklists(
    client: TestClient, tenants: Tenants, board: str
) -> None:
    card = a_card(client, board)
    qa, docs = add_checklist(client, board, card, "QA"), add_checklist(client, board, card, "Docs")
    a, b = add_item(client, board, qa, "A"), add_item(client, board, qa, "B")
    c = add_item(client, board, docs, "C")

    across = write(
        client,
        "PUT",
        f"{board}/checklist-items/{a}/position",
        {"checklist_id": docs, "after_id": c},
    )
    top = write(
        client,
        "PUT",
        f"{board}/checklist-items/{c}/position",
        {"checklist_id": docs, "after_id": None},
    )

    assert (across.status_code, top.status_code) == (200, 200)
    assert across.json()["checklist_id"] == docs
    assert checklists(client, board, card) == [("QA", ["B"]), ("Docs", ["C", "A"])]
    moved = payloads(tenants, "checklist.item_moved")
    assert [(m["item_id"], m["previous_checklist_id"], m["after_id"]) for m in moved] == [
        (a, qa, c),
        (c, docs, None),
    ]
    assert b not in [m["item_id"] for m in moved]


def test_an_item_moves_only_next_to_items_of_a_checklist_of_its_card(
    client: TestClient, board: str
) -> None:
    card, other_card = a_card(client, board), a_card(client, board)
    qa, docs = add_checklist(client, board, card), add_checklist(client, board, card)
    elsewhere = add_checklist(client, board, other_card)
    item, beside = add_item(client, board, qa, "A"), add_item(client, board, docs, "B")
    to = f"{board}/checklist-items/{item}/position"

    foreign = write(client, "PUT", to, {"checklist_id": elsewhere, "after_id": None})
    wrong_after = write(client, "PUT", to, {"checklist_id": qa, "after_id": beside})

    assert (foreign.status_code, foreign.json()["error"]["details"][0]["field"]) == (
        422,
        "checklist_id",
    )
    assert (wrong_after.status_code, wrong_after.json()["error"]["details"][0]["field"]) == (
        422,
        "after_id",
    )
    assert checklists(client, board, card)[0][1] == ["A"]


@pytest.mark.parametrize(
    ("target", "method", "body"),
    [
        ("checklist", "POST", {}),
        ("checklist", "POST", {"text": ""}),
        ("checklist", "POST", {"text": "x" * 1001}),
        ("item", "PATCH", {}),
        ("item", "PATCH", {"done": "yes"}),
        ("item", "PATCH", {"text": None}),
        ("item", "PATCH", {"text": "A", "checklist_id": 1}),
        ("position", "PUT", {"after_id": None}),
    ],
)
def test_items_must_be_well_formed(
    client: TestClient, board: str, target: str, method: str, body: dict[str, Any]
) -> None:
    qa = add_checklist(client, board, a_card(client, board))
    item = add_item(client, board, qa, "A")
    path = {
        "checklist": f"{board}/checklists/{qa}/items",
        "item": f"{board}/checklist-items/{item}",
        "position": f"{board}/checklist-items/{item}/position",
    }[target]

    assert write(client, method, path, body).status_code == 422


def test_a_checklist_holds_a_bounded_number_of_items(
    client: TestClient, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(checklists_repo, "ITEMS_CAP", 1)
    card = a_card(client, board)
    qa, docs = add_checklist(client, board, card), add_checklist(client, board, card)
    item = add_item(client, board, qa, "A")
    add_item(client, board, docs, "B")
    to = f"{board}/checklist-items/{item}/position"

    full = write(client, "POST", f"{board}/checklists/{qa}/items", {"text": "C"})
    into_full = write(client, "PUT", to, {"checklist_id": docs, "after_id": None})
    in_place = write(client, "PUT", to, {"checklist_id": qa, "after_id": None})

    assert (full.status_code, full.json()["error"]["code"]) == (409, "TOO_MANY_ITEMS")
    assert (into_full.status_code, into_full.json()["error"]["code"]) == (409, "TOO_MANY_ITEMS")
    assert in_place.status_code == 200


# --- who may, and when --------------------------------------------------------------------


def test_an_observer_reads_items_but_cannot_change_them(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    as_(client, google, pia)
    board = make_board(client, launch, "Observed")
    card = a_card(client, board)
    qa = add_checklist(client, board, card, "QA")
    item = add_item(client, board, qa, "A")
    join(client, google, launch, max_, "observer", by=pia)
    as_(client, google, max_)
    events = len(event_types(tenants))

    assert checklists(client, board, card) == [("QA", ["A"])]
    for method, path, body in [
        ("POST", f"{board}/checklists/{qa}/items", {"text": "Mine"}),
        ("PATCH", f"{board}/checklist-items/{item}", {"done": True}),
        ("PUT", f"{board}/checklist-items/{item}/position", {"checklist_id": qa, "after_id": None}),
        ("DELETE", f"{board}/checklist-items/{item}", None),
    ]:
        assert write(client, method, path, body).status_code == 403, (method, path)
    assert len(event_types(tenants)) == events
    assert checklists(client, board, card) == [("QA", ["A"])]


def test_an_archived_card_or_list_refuses_item_changes(client: TestClient, board: str) -> None:
    todo, later = add_list(client, board, "To do"), add_list(client, board, "Later")
    card, parked = add_card(client, board, todo, "Plan"), add_card(client, board, later, "Park")
    on_card, in_list = add_checklist(client, board, card), add_checklist(client, board, parked)
    item, parked_item = add_item(client, board, on_card, "A"), add_item(client, board, in_list, "B")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    write(client, "PATCH", f"{board}/lists/{later}", {"archived": True})

    for method, path, body, code in [
        ("PATCH", f"{board}/checklist-items/{item}", {"done": True}, "CARD_ARCHIVED"),
        ("POST", f"{board}/checklists/{on_card}/items", {"text": "New"}, "CARD_ARCHIVED"),
        ("DELETE", f"{board}/checklist-items/{parked_item}", None, "LIST_ARCHIVED"),
    ]:
        got = write(client, method, path, body)
        assert (got.status_code, got.json()["error"]["code"]) == (409, code), path
    assert checklists(client, board, card) == [("Tasks", ["A"])]


def test_an_item_of_another_board_is_not_found_on_this_one(
    client: TestClient, launch: int, board: str
) -> None:
    other = make_board(client, launch, "Other")
    card = a_card(client, other)
    theirs = add_checklist(client, other, card, "Theirs")
    item = add_item(client, other, theirs, "A")

    for method, path, body in [
        ("POST", f"{board}/checklists/{theirs}/items", {"text": "Mine"}),
        ("PATCH", f"{board}/checklist-items/{item}", {"done": True}),
        ("DELETE", f"{board}/checklist-items/{item}", None),
    ]:
        assert write(client, method, path, body).status_code == 404, (method, path)
    assert checklists(client, other, card) == [("Theirs", ["A"])]
