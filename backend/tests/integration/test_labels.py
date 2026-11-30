"""Board labels and labels on cards over HTTP: who may make, change and
delete them, and how the board shows them. Fixtures: conftest.py (pia,
max_, launch); helpers: test_cards.py and company.py."""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tazko.db.tenant import Tenants
from tazko.modules.cards import labels as card_labels
from tazko.modules.labels import repository as labels_repo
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


def add_label(client: TestClient, board: str, name: str, color: str = "teal") -> int:
    made = write(client, "POST", f"{board}/labels", {"name": name, "color": color})
    assert made.status_code == 201, made.text
    label_id: int = made.json()["id"]
    return label_id


def labels(client: TestClient, board: str) -> list[tuple[str, str]]:
    got = client.get(f"{board}/labels")
    assert got.status_code == 200, got.text
    return [(lbl["name"], lbl["color"]) for lbl in got.json()]


# --- board labels -------------------------------------------------------------------------


def test_a_member_makes_changes_and_deletes_board_labels(
    client: TestClient, tenants: Tenants, board: str
) -> None:
    made = write(client, "POST", f"{board}/labels", {"name": " Bug ", "color": "red"})
    label = made.json()["id"]
    add_label(client, board, "", "amber")

    changed = write(client, "PATCH", f"{board}/labels/{label}", {"name": "Defect"})
    recolored = write(client, "PATCH", f"{board}/labels/{label}", {"color": "rose"})
    after_change = labels(client, board)
    deleted = write(client, "DELETE", f"{board}/labels/{label}")

    assert made.status_code == 201
    assert made.headers["location"] == f"{board}/labels/{label}"
    assert (made.json()["name"], made.json()["color"]) == ("Bug", "red")
    assert (changed.status_code, recolored.json()["name"]) == (200, "Defect")
    assert after_change == [("Defect", "rose"), ("", "amber")]
    assert deleted.status_code == 204
    assert labels(client, board) == [("", "amber")]
    assert event_types(tenants)[-5:] == [
        "label.created",
        "label.created",
        "label.updated",
        "label.updated",
        "label.deleted",
    ]


def test_changing_a_label_to_what_it_is_writes_nothing(
    client: TestClient, tenants: Tenants, board: str
) -> None:
    label = add_label(client, board, "Bug", "red")
    events = len(event_types(tenants))

    same = write(client, "PATCH", f"{board}/labels/{label}", {"name": "Bug", "color": "red"})

    assert same.status_code == 200
    assert len(event_types(tenants)) == events


@pytest.mark.parametrize(
    ("method", "body"),
    [
        ("POST", {"name": "Bug"}),
        ("POST", {"name": "Bug", "color": "Red"}),
        ("POST", {"name": "Bug", "color": "url(https://evil.example)"}),
        ("POST", {"name": "x" * 101, "color": "red"}),
        ("POST", {"name": "Bug", "color": "red", "board_id": 2}),
        ("PATCH", {}),
        ("PATCH", {"name": None}),
        ("PATCH", {"color": None}),
    ],
)
def test_a_label_must_be_well_formed(
    client: TestClient, board: str, method: str, body: dict[str, Any]
) -> None:
    label = add_label(client, board, "Bug")
    path = f"{board}/labels" if method == "POST" else f"{board}/labels/{label}"

    assert write(client, method, path, body).status_code == 422


def test_a_board_holds_a_bounded_number_of_labels(
    client: TestClient, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(labels_repo, "LABELS_CAP", 2)
    add_label(client, board, "A")
    add_label(client, board, "B")

    full = write(client, "POST", f"{board}/labels", {"name": "C", "color": "red"})

    assert (full.status_code, full.json()["error"]["code"]) == (409, "TOO_MANY_LABELS")
    assert len(labels(client, board)) == 2


# --- labels on cards ----------------------------------------------------------------------


def test_a_member_puts_labels_on_a_card_and_the_board_shows_them(
    client: TestClient, tenants: Tenants, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = add_card(client, board, add_list(client, board, "To do"), "Plan")
    bug, ux = add_label(client, board, "Bug"), add_label(client, board, "UX")
    monkeypatch.setattr(card_labels, "now_iso", lambda: "2099-01-01T00:00:00.000Z")

    put = write(client, "PUT", f"{board}/cards/{card}/labels/{ux}")
    write(client, "PUT", f"{board}/cards/{card}/labels/{bug}")
    tile = client.get(f"{board}/lists").json()[0]["cards"][0]
    detail = client.get(f"{board}/cards/{card}").json()
    monkeypatch.setattr(card_labels, "now_iso", lambda: "2099-02-02T00:00:00.000Z")
    removed = write(client, "DELETE", f"{board}/cards/{card}/labels/{ux}")

    assert put.status_code == 204
    assert tile["label_ids"] == sorted([bug, ux])
    assert (detail["label_ids"], detail["updated_at"]) == (
        sorted([bug, ux]),
        "2099-01-01T00:00:00.000Z",
    )
    assert removed.status_code == 204
    after = client.get(f"{board}/cards/{card}").json()
    assert (after["label_ids"], after["updated_at"]) == ([bug], "2099-02-02T00:00:00.000Z")
    assert event_types(tenants)[-3:] == ["card.labeled", "card.labeled", "card.unlabeled"]


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
def test_a_label_change_that_changes_nothing_writes_nothing(
    client: TestClient,
    tenants: Tenants,
    board: str,
    monkeypatch: pytest.MonkeyPatch,
    method: str,
) -> None:
    """A second PUT of a label the card wears, or a DELETE of one it does not."""
    card = add_card(client, board, add_list(client, board, "To do"), "Plan")
    bug = add_label(client, board, "Bug")
    if method == "PUT":
        write(client, "PUT", f"{board}/cards/{card}/labels/{bug}")
    before = client.get(f"{board}/cards/{card}").json()
    events = len(event_types(tenants))
    monkeypatch.setattr(card_labels, "now_iso", lambda: "2099-03-03T00:00:00.000Z")

    again = write(client, method, f"{board}/cards/{card}/labels/{bug}")

    assert again.status_code == 204
    assert client.get(f"{board}/cards/{card}").json() == before
    assert len(event_types(tenants)) == events


def test_label_events_keep_its_name_and_colour(
    client: TestClient, tenants: Tenants, board: str
) -> None:
    bug = add_label(client, board, "Bug", "red")

    write(client, "DELETE", f"{board}/labels/{bug}")

    rows = company_rows(
        tenants, "SELECT type, payload FROM events WHERE type LIKE 'label.%' ORDER BY id"
    )
    payload = {"label_id": bug, "name": "Bug", "color": "red"}
    assert [(r[0], json.loads(r[1])) for r in rows] == [
        ("label.created", payload),
        ("label.deleted", payload),
    ]


def test_deleting_a_label_takes_it_off_every_card(client: TestClient, board: str) -> None:
    card = add_card(client, board, add_list(client, board, "To do"), "Plan")
    bug = add_label(client, board, "Bug")
    write(client, "PUT", f"{board}/cards/{card}/labels/{bug}")

    write(client, "DELETE", f"{board}/labels/{bug}")

    assert client.get(f"{board}/cards/{card}").json()["label_ids"] == []


def test_a_label_of_another_board_is_not_found_on_this_one(
    client: TestClient, google: FakeGoogle, pia: User, launch: int, board: str
) -> None:
    card = add_card(client, board, add_list(client, board, "To do"), "Plan")
    other = make_board(client, launch, "Other")
    foreign = add_label(client, other, "Theirs")

    on_card = write(client, "PUT", f"{board}/cards/{card}/labels/{foreign}")
    edit = write(client, "PATCH", f"{board}/labels/{foreign}", {"name": "Mine"})

    assert (on_card.status_code, edit.status_code) == (404, 404)
    assert labels(client, other) == [("Theirs", "teal")]


# --- who may, and when --------------------------------------------------------------------


def test_an_observer_reads_labels_but_cannot_change_them(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    as_(client, google, pia)
    board = make_board(client, launch, "Observed")
    card = add_card(client, board, add_list(client, board, "To do"), "Plan")
    bug = add_label(client, board, "Bug")
    join(client, google, launch, max_, "observer", by=pia)
    as_(client, google, max_)
    events = len(event_types(tenants))

    assert labels(client, board) == [("Bug", "teal")]
    for method, path, body in [
        ("POST", f"{board}/labels", {"name": "Mine", "color": "red"}),
        ("PATCH", f"{board}/labels/{bug}", {"name": "Mine"}),
        ("DELETE", f"{board}/labels/{bug}", None),
        ("PUT", f"{board}/cards/{card}/labels/{bug}", None),
        ("DELETE", f"{board}/cards/{card}/labels/{bug}", None),
    ]:
        assert write(client, method, path, body).status_code == 403, (method, path)
    assert len(event_types(tenants)) == events


def test_a_closed_board_an_archived_card_or_list_refuse_label_changes(
    client: TestClient, board: str
) -> None:
    todo, later = add_list(client, board, "To do"), add_list(client, board, "Later")
    card, parked = add_card(client, board, todo, "Plan"), add_card(client, board, later, "Park")
    bug = add_label(client, board, "Bug")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    write(client, "PATCH", f"{board}/lists/{later}", {"archived": True})

    for method in ("PUT", "DELETE"):
        on_card = write(client, method, f"{board}/cards/{card}/labels/{bug}")
        in_list = write(client, method, f"{board}/cards/{parked}/labels/{bug}")
        assert (on_card.status_code, on_card.json()["error"]["code"]) == (409, "CARD_ARCHIVED")
        assert (in_list.status_code, in_list.json()["error"]["code"]) == (409, "LIST_ARCHIVED")
    write(client, "PATCH", board, {"archived": True})
    closed = write(client, "POST", f"{board}/labels", {"name": "New", "color": "red"})
    assert (closed.status_code, closed.json()["error"]["code"]) == (409, "BOARD_CLOSED")


def test_a_hidden_board_hides_its_labels(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    join(client, google, launch, max_, "member", by=pia)
    secret = make_board(client, launch, "Secret")
    card = add_card(client, secret, add_list(client, secret, "To do"), "A")
    bug = add_label(client, secret, "Bug")
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": []})
    as_(client, google, max_)
    events = len(event_types(tenants))

    for method, path, body in [
        ("GET", f"{secret}/labels", None),
        ("POST", f"{secret}/labels", {"name": "Mine", "color": "red"}),
        ("PATCH", f"{secret}/labels/{bug}", {"name": "Mine"}),
        ("DELETE", f"{secret}/labels/{bug}", None),
        ("PUT", f"{secret}/cards/{card}/labels/{bug}", None),
        ("DELETE", f"{secret}/cards/{card}/labels/{bug}", None),
    ]:
        assert write(client, method, path, body).status_code == 404, (method, path)
    assert len(event_types(tenants)) == events
