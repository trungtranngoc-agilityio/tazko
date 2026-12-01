"""Checklists on a card over HTTP: add, read, rename, reorder, delete, and who
may. Fixtures: conftest.py (pia, max_, launch); helpers: test_cards.py and company.py."""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tazko.db.tenant import Tenants
from tazko.modules.checklists import repository as checklists_repo
from tazko.modules.checklists import service as checklists_service
from tazko.modules.users.service import User
from tests.integration.company import as_, company_rows, join, write
from tests.integration.oidc import FakeGoogle
from tests.integration.test_cards import add_card, add_list, event_types, make_board


@pytest.fixture
def board(client: TestClient, google: FakeGoogle, pia: User, max_: User, launch: int) -> str:
    """A board of Launch, where Max is a member; signed in as Max at the end."""
    join(client, google, launch, max_, "member", by=pia)
    path = make_board(client, launch)
    as_(client, google, max_)
    return path


def a_card(client: TestClient, board: str) -> int:
    return add_card(client, board, add_list(client, board, "To do"), "Plan")


def add_checklist(client: TestClient, board: str, card: int, title: str = "Tasks") -> int:
    made = write(client, "POST", f"{board}/cards/{card}/checklists", {"title": title})
    assert made.status_code == 201, made.text
    checklist_id: int = made.json()["id"]
    return checklist_id


def checklists(client: TestClient, board: str, card: int) -> list[tuple[str, list[str]]]:
    """Each checklist's title with its items' text, in order; a ticked item ends in " ✓"."""
    got = client.get(f"{board}/cards/{card}/checklists")
    assert got.status_code == 200, got.text
    return [
        (k["title"], [i["text"] + (" ✓" if i["done_at"] else "") for i in k["items"]])
        for k in got.json()
    ]


def payloads(tenants: Tenants, kind: str) -> list[dict[str, Any]]:
    rows = company_rows(tenants, "SELECT payload FROM events WHERE type = ? ORDER BY id", kind)
    return [json.loads(r[0]) for r in rows]


# --- adding, reading, changing ------------------------------------------------------------


def test_a_member_adds_checklists_and_the_card_reads_them(
    client: TestClient, tenants: Tenants, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = a_card(client, board)
    monkeypatch.setattr(checklists_service, "now_iso", lambda: "2099-01-01T00:00:00.000Z")

    made = write(client, "POST", f"{board}/cards/{card}/checklists", {"title": " QA "})
    qa = made.json()["id"]
    docs = add_checklist(client, board, card, "Docs")

    assert (made.status_code, made.headers["location"]) == (201, f"{board}/checklists/{qa}")
    assert (made.json()["card_id"], made.json()["title"], made.json()["items"]) == (card, "QA", [])
    assert checklists(client, board, card) == [("QA", []), ("Docs", [])]
    assert client.get(f"{board}/cards/{card}").json()["updated_at"] == "2099-01-01T00:00:00.000Z"
    assert event_types(tenants)[-2:] == ["checklist.created", "checklist.created"]
    assert payloads(tenants, "checklist.created")[-1] == {
        "card_id": card,
        "checklist_id": docs,
        "title": "Docs",
    }


def test_a_member_renames_and_deletes_a_checklist(
    client: TestClient, tenants: Tenants, board: str
) -> None:
    card = a_card(client, board)
    qa, docs = add_checklist(client, board, card, "QA"), add_checklist(client, board, card, "Docs")

    renamed = write(client, "PATCH", f"{board}/checklists/{qa}", {"title": "Checks"})
    gone = write(client, "DELETE", f"{board}/checklists/{docs}")

    assert (renamed.status_code, renamed.json()["title"]) == (200, "Checks")
    assert gone.status_code == 204
    assert checklists(client, board, card) == [("Checks", [])]
    assert event_types(tenants)[-2:] == ["checklist.renamed", "checklist.deleted"]
    assert payloads(tenants, "checklist.renamed")[-1]["previous"] == "QA"
    deleted = payloads(tenants, "checklist.deleted")[-1]
    assert (deleted["title"], deleted["items"]) == ("Docs", 0)


def test_renaming_a_checklist_to_its_title_writes_nothing(
    client: TestClient, tenants: Tenants, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = a_card(client, board)
    qa = add_checklist(client, board, card, "QA")
    before = client.get(f"{board}/cards/{card}").json()
    events = len(event_types(tenants))
    monkeypatch.setattr(checklists_service, "now_iso", lambda: "2099-03-03T00:00:00.000Z")

    same = write(client, "PATCH", f"{board}/checklists/{qa}", {"title": "QA"})

    assert same.status_code == 200
    assert client.get(f"{board}/cards/{card}").json() == before
    assert len(event_types(tenants)) == events


def test_checklists_reorder_on_their_card(client: TestClient, tenants: Tenants, board: str) -> None:
    card = a_card(client, board)
    qa, docs = add_checklist(client, board, card, "QA"), add_checklist(client, board, card, "Docs")
    add_checklist(client, board, card, "Ship")

    first = write(client, "PUT", f"{board}/checklists/{docs}/position", {"after_id": None})
    after = write(client, "PUT", f"{board}/checklists/{qa}/position", {"after_id": docs})

    assert (first.status_code, after.status_code) == (200, 200)
    assert [title for title, _ in checklists(client, board, card)] == ["Docs", "QA", "Ship"]
    moved = payloads(tenants, "checklist.moved")
    assert [(m["checklist_id"], m["after_id"]) for m in moved] == [(docs, None), (qa, docs)]


def test_a_checklist_moves_only_next_to_another_of_its_card(client: TestClient, board: str) -> None:
    card, other_card = a_card(client, board), a_card(client, board)
    qa = add_checklist(client, board, card)
    elsewhere = add_checklist(client, board, other_card)
    to = f"{board}/checklists/{qa}/position"

    foreign = write(client, "PUT", to, {"after_id": elsewhere})
    itself = write(client, "PUT", to, {"after_id": qa})

    for got in (foreign, itself):
        assert (got.status_code, got.json()["error"]["details"][0]["field"]) == (422, "after_id")


@pytest.mark.parametrize(
    ("target", "method", "body"),
    [
        ("card", "POST", {}),
        ("card", "POST", {"title": "  "}),
        ("card", "POST", {"title": "x" * 201}),
        ("card", "POST", {"title": "QA", "card_id": 3}),
        ("checklist", "PATCH", {}),
        ("checklist", "PATCH", {"title": None}),
        ("position", "PUT", {}),
        ("position", "PUT", {"after_id": 0}),
    ],
)
def test_checklists_must_be_well_formed(
    client: TestClient, board: str, target: str, method: str, body: dict[str, Any]
) -> None:
    card = a_card(client, board)
    qa = add_checklist(client, board, card)
    path = {
        "card": f"{board}/cards/{card}/checklists",
        "checklist": f"{board}/checklists/{qa}",
        "position": f"{board}/checklists/{qa}/position",
    }[target]

    assert write(client, method, path, body).status_code == 422


def test_a_card_holds_a_bounded_number_of_checklists(
    client: TestClient, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(checklists_repo, "CHECKLISTS_CAP", 2)
    card = a_card(client, board)
    add_checklist(client, board, card)
    add_checklist(client, board, card)

    third = write(client, "POST", f"{board}/cards/{card}/checklists", {"title": "C"})

    assert (third.status_code, third.json()["error"]["code"]) == (409, "TOO_MANY_CHECKLISTS")
    assert len(checklists(client, board, card)) == 2


# --- who may, and when --------------------------------------------------------------------


def test_an_observer_reads_checklists_but_cannot_change_them(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    as_(client, google, pia)
    board = make_board(client, launch, "Observed")
    card = a_card(client, board)
    qa = add_checklist(client, board, card, "QA")
    join(client, google, launch, max_, "observer", by=pia)
    as_(client, google, max_)
    events = len(event_types(tenants))

    assert checklists(client, board, card) == [("QA", [])]
    for method, path, body in [
        ("POST", f"{board}/cards/{card}/checklists", {"title": "Mine"}),
        ("PATCH", f"{board}/checklists/{qa}", {"title": "Mine"}),
        ("PUT", f"{board}/checklists/{qa}/position", {"after_id": None}),
        ("DELETE", f"{board}/checklists/{qa}", None),
    ]:
        assert write(client, method, path, body).status_code == 403, (method, path)
    assert len(event_types(tenants)) == events
    assert checklists(client, board, card) == [("QA", [])]


def test_a_closed_board_an_archived_card_or_list_refuse_checklist_changes(
    client: TestClient, board: str
) -> None:
    todo, later = add_list(client, board, "To do"), add_list(client, board, "Later")
    card, parked = add_card(client, board, todo, "Plan"), add_card(client, board, later, "Park")
    open_card = add_card(client, board, todo, "Open")
    on_card, in_list = add_checklist(client, board, card), add_checklist(client, board, parked)
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    write(client, "PATCH", f"{board}/lists/{later}", {"archived": True})

    for method, path, body, code in [
        ("PATCH", f"{board}/checklists/{on_card}", {"title": "New"}, "CARD_ARCHIVED"),
        ("POST", f"{board}/cards/{card}/checklists", {"title": "New"}, "CARD_ARCHIVED"),
        ("DELETE", f"{board}/checklists/{in_list}", None, "LIST_ARCHIVED"),
    ]:
        got = write(client, method, path, body)
        assert (got.status_code, got.json()["error"]["code"]) == (409, code), path
    assert checklists(client, board, card) == [("Tasks", [])]
    write(client, "PATCH", board, {"archived": True})
    closed = write(client, "POST", f"{board}/cards/{open_card}/checklists", {"title": "New"})
    assert (closed.status_code, closed.json()["error"]["code"]) == (409, "BOARD_CLOSED")


def test_a_hidden_board_hides_its_checklists(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    join(client, google, launch, max_, "member", by=pia)
    secret = make_board(client, launch, "Secret")
    card = a_card(client, secret)
    qa = add_checklist(client, secret, card)
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": []})
    as_(client, google, max_)
    events = len(event_types(tenants))

    for method, path, body in [
        ("GET", f"{secret}/cards/{card}/checklists", None),
        ("POST", f"{secret}/cards/{card}/checklists", {"title": "Mine"}),
        ("PATCH", f"{secret}/checklists/{qa}", {"title": "Mine"}),
        ("DELETE", f"{secret}/checklists/{qa}", None),
    ]:
        assert write(client, method, path, body).status_code == 404, (method, path)
    assert len(event_types(tenants)) == events


def test_a_checklist_of_another_board_is_not_found_on_this_one(
    client: TestClient, launch: int, board: str
) -> None:
    other = make_board(client, launch, "Other")
    card = a_card(client, other)
    theirs = add_checklist(client, other, card, "Theirs")

    for method, path, body in [
        ("GET", f"{board}/cards/{card}/checklists", None),
        ("POST", f"{board}/cards/{card}/checklists", {"title": "Mine"}),
        ("PATCH", f"{board}/checklists/{theirs}", {"title": "Mine"}),
        ("DELETE", f"{board}/checklists/{theirs}", None),
    ]:
        assert write(client, method, path, body).status_code == 404, (method, path)
    assert checklists(client, other, card) == [("Theirs", [])]
