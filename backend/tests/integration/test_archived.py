"""Archived items of a board over HTTP: the archived cards and lists, newest
archived first a page at a time, and deleting an archived card forever.
Fixtures: conftest.py (pia, max_, launch); helpers: test_cards.py,
test_checklists.py, test_comments.py and company.py."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from tazko.db.tenant import Tenants
from tazko.modules.cards import service as cards_service
from tazko.modules.users.service import User
from tests.integration.company import as_, company_rows, join, write
from tests.integration.oidc import FakeGoogle
from tests.integration.test_cards import add_card, add_list, event_types, make_board
from tests.integration.test_checklists import add_checklist, payloads
from tests.integration.test_comments import add_comment


@pytest.fixture
def board(client: TestClient, google: FakeGoogle, pia: User, max_: User, launch: int) -> str:
    """A board of Launch, where Max is a member; signed in as Max at the end."""
    join(client, google, launch, max_, "member", by=pia)
    path = make_board(client, launch)
    as_(client, google, max_)
    return path


def archive(client: TestClient, monkeypatch: pytest.MonkeyPatch, path: str, at: str) -> None:
    """Archive the card or list at `path` at the given time."""
    monkeypatch.setattr(cards_service, "now_iso", lambda: at)
    done = write(client, "PATCH", path, {"archived": True})
    assert done.status_code == 200, done.text
    monkeypatch.undo()


def archived(client: TestClient, board: str, kind: str, **query: Any) -> Any:
    got = client.get(f"{board}/archived-{kind}", params=query)
    assert got.status_code == 200, got.text
    return got.json()


PARTS = ("checklists", "comments", "card_labels", "card_members")


def parts(tenants: Tenants, card: int) -> dict[str, int]:
    """How many rows of each of the card's parts are left."""
    return {
        t: company_rows(tenants, f"SELECT count(*) FROM {t} WHERE card_id = ?", card)[0][0]  # noqa: S608 (table names are constants of this test)
        for t in PARTS
    }


def titles(page: Any, key: str = "title") -> list[str]:
    return [item[key] for item in page["items"]]


# --- reading ------------------------------------------------------------------------------


def test_archived_items_show_the_archived_cards_and_lists_newest_first(
    client: TestClient, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    todo = add_list(client, board, "To do")
    old = add_list(client, board, "Old ideas")
    spare = add_list(client, board, "Spare")
    first = add_card(client, board, todo, "Write the brief")
    second = add_card(client, board, todo, "Book a room")
    add_card(client, board, todo, "Still open")
    idea = add_card(client, board, old, "Idea one")
    add_card(client, board, old, "Idea two")
    # Later rows are archived first, so the order is by archive time, not by id.
    archive(client, monkeypatch, f"{board}/lists/{spare}", "2026-01-01T08:00:00.000Z")
    archive(client, monkeypatch, f"{board}/cards/{idea}", "2026-01-01T08:30:00.000Z")
    archive(client, monkeypatch, f"{board}/cards/{second}", "2026-01-01T09:00:00.000Z")
    archive(client, monkeypatch, f"{board}/cards/{first}", "2026-01-02T09:00:00.000Z")
    archive(client, monkeypatch, f"{board}/lists/{old}", "2026-01-03T09:00:00.000Z")

    cards = archived(client, board, "cards")
    lists = archived(client, board, "lists")

    def card(card_id: int, title: str, list_id: int, name: str, at: str) -> dict[str, Any]:
        return {
            "id": card_id,
            "title": title,
            "list_id": list_id,
            "list_name": name,
            "list_archived": list_id == old,
            "archived_at": at,
        }

    assert cards["items"] == [
        card(first, "Write the brief", todo, "To do", "2026-01-02T09:00:00.000Z"),
        card(second, "Book a room", todo, "To do", "2026-01-01T09:00:00.000Z"),
        # Its list was archived after it, so restoring it waits for the list.
        card(idea, "Idea one", old, "Old ideas", "2026-01-01T08:30:00.000Z"),
    ]
    assert (cards["next"], cards["total"]) == (None, 3)
    # A list counts the open cards it hides; they come back with it.
    assert lists == {
        "items": [
            {"id": old, "name": "Old ideas", "cards": 1, "archived_at": "2026-01-03T09:00:00.000Z"},
            {"id": spare, "name": "Spare", "cards": 0, "archived_at": "2026-01-01T08:00:00.000Z"},
        ],
        "next": None,
        "total": 2,
    }


def test_restored_items_leave_the_archived_items(client: TestClient, board: str) -> None:
    todo = add_list(client, board, "To do")
    old = add_list(client, board, "Old ideas")
    card = add_card(client, board, todo, "Write the brief")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    write(client, "PATCH", f"{board}/lists/{old}", {"archived": True})

    write(client, "PATCH", f"{board}/cards/{card}", {"archived": False})
    write(client, "PATCH", f"{board}/lists/{old}", {"archived": False})

    assert archived(client, board, "cards") == {"items": [], "next": None, "total": 0}
    assert archived(client, board, "lists") == {"items": [], "next": None, "total": 0}


def test_archived_items_are_read_a_page_at_a_time(
    client: TestClient, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    todo = add_list(client, board, "To do")
    cards = [add_card(client, board, todo, f"Card {n}") for n in range(5)]
    # Cards 2 and 3 are archived at the same moment and the first page ends
    # between them, so the cursor tells them apart by id.
    for card, at in zip(cards, ["01", "02", "03", "03", "04"], strict=True):
        archive(client, monkeypatch, f"{board}/cards/{card}", f"2026-01-{at}T09:00:00.000Z")
    lists = [add_list(client, board, f"List {n}") for n in range(3)]
    for lst, at in zip(lists, ["03", "01", "02"], strict=True):
        archive(client, monkeypatch, f"{board}/lists/{lst}", f"2026-01-{at}T09:00:00.000Z")

    first = archived(client, board, "cards", limit=2)
    second = archived(client, board, "cards", limit=2, before=first["next"])
    third = archived(client, board, "cards", limit=2, before=second["next"])

    assert titles(first) == ["Card 4", "Card 3"]
    assert titles(second) == ["Card 2", "Card 1"]
    assert (titles(third), third["next"]) == (["Card 0"], None)
    assert {first["total"], second["total"], third["total"]} == {5}
    # A page that ends exactly with the last row offers no empty page after it.
    assert archived(client, board, "cards", limit=5)["next"] is None
    one = archived(client, board, "lists", limit=1)
    rest = archived(client, board, "lists", limit=2, before=one["next"])
    assert (titles(one, "name"), titles(rest, "name")) == (["List 0"], ["List 2", "List 1"])
    assert rest["next"] is None


def test_a_malformed_cursor_is_refused(client: TestClient, board: str) -> None:
    for before in ["", "42", "2026-01-01~x", "2026-01-01T09:00:00.000Z~"]:
        got = client.get(f"{board}/archived-cards", params={"before": before})
        assert got.status_code == 422, before
    assert client.get(f"{board}/archived-lists", params={"limit": 201}).status_code == 422


# --- deleting forever ---------------------------------------------------------------------


def test_a_member_deletes_an_archived_card_forever(
    client: TestClient, tenants: Tenants, max_: User, board: str
) -> None:
    todo = add_list(client, board, "To do")
    card = add_card(client, board, todo, "Write the brief")
    add_checklist(client, board, card)
    add_comment(client, board, card, "Draft is ready.")
    label = write(client, "POST", f"{board}/labels", {"color": "green"}).json()["id"]
    write(client, "PUT", f"{board}/cards/{card}/labels/{label}")
    write(client, "PUT", f"{board}/cards/{card}/members/{max_.id}")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    assert parts(tenants, card) == dict.fromkeys(PARTS, 1)
    before = len(event_types(tenants))

    gone = write(client, "DELETE", f"{board}/cards/{card}")

    assert gone.status_code == 204
    assert client.get(f"{board}/cards/{card}").status_code == 404
    assert archived(client, board, "cards")["total"] == 0
    assert parts(tenants, card) == dict.fromkeys(PARTS, 0)
    # One event, naming the card by id only: its title goes with it.
    assert len(event_types(tenants)) == before + 1
    assert payloads(tenants, "card.deleted") == [{"card_id": card, "list_id": todo}]


def test_a_card_in_an_archived_list_is_deleted_once_archived_itself(
    client: TestClient, board: str
) -> None:
    old = add_list(client, board, "Old ideas")
    card = add_card(client, board, old, "Idea one")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    write(client, "PATCH", f"{board}/lists/{old}", {"archived": True})

    assert write(client, "DELETE", f"{board}/cards/{card}").status_code == 204
    assert client.get(f"{board}/cards/{card}").status_code == 404


def test_an_open_card_is_never_deleted(client: TestClient, tenants: Tenants, board: str) -> None:
    todo = add_list(client, board, "To do")
    card = add_card(client, board, todo, "Write the brief")
    # A card hidden by its archived list is still open itself.
    old = add_list(client, board, "Old ideas")
    hidden = add_card(client, board, old, "Idea one")
    write(client, "PATCH", f"{board}/lists/{old}", {"archived": True})
    before = len(event_types(tenants))

    for target in [card, hidden]:
        got = write(client, "DELETE", f"{board}/cards/{target}")
        assert (got.status_code, got.json()["error"]["code"]) == (409, "CARD_NOT_ARCHIVED")
    assert client.get(f"{board}/cards/{card}").status_code == 200
    assert len(event_types(tenants)) == before


def test_an_observer_reads_archived_items_but_deletes_nothing(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    as_(client, google, pia)
    board = make_board(client, launch)
    todo = add_list(client, board, "To do")
    card = add_card(client, board, todo, "Write the brief")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    join(client, google, launch, max_, "observer", by=pia)
    as_(client, google, max_)
    before = len(event_types(tenants))

    assert titles(archived(client, board, "cards")) == ["Write the brief"]
    assert write(client, "DELETE", f"{board}/cards/{card}").status_code == 403
    assert len(event_types(tenants)) == before


def test_a_closed_board_deletes_nothing(client: TestClient, board: str) -> None:
    todo = add_list(client, board, "To do")
    card = add_card(client, board, todo, "Write the brief")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    write(client, "PATCH", board, {"archived": True})

    got = write(client, "DELETE", f"{board}/cards/{card}")

    assert (got.status_code, got.json()["error"]["code"]) == (409, "BOARD_CLOSED")
    assert titles(archived(client, board, "cards")) == ["Write the brief"]


def test_a_hidden_board_hides_its_archived_items(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    join(client, google, launch, max_, "member", by=pia)
    secret = make_board(client, launch, "Secret")
    todo = add_list(client, secret, "To do")
    card = add_card(client, secret, todo, "A")
    write(client, "PATCH", f"{secret}/cards/{card}", {"archived": True})
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": []})
    as_(client, google, max_)
    before = len(event_types(tenants))

    assert client.get(f"{secret}/archived-cards").status_code == 404
    assert client.get(f"{secret}/archived-lists").status_code == 404
    assert write(client, "DELETE", f"{secret}/cards/{card}").status_code == 404
    assert len(event_types(tenants)) == before


def test_a_card_is_deleted_only_under_its_own_board(
    client: TestClient, google: FakeGoogle, pia: User, launch: int, board: str
) -> None:
    todo = add_list(client, board, "To do")
    card = add_card(client, board, todo, "A")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    as_(client, google, pia)
    other = make_board(client, launch, "Other")

    assert write(client, "DELETE", f"{other}/cards/{card}").status_code == 404
    assert titles(archived(client, other, "cards")) == []
    assert titles(archived(client, board, "cards")) == ["A"]
