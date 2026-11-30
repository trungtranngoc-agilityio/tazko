"""A card's details over HTTP: the description, cleaned on the server before
anyone else reads it, the due date, done and the cover. Fixtures: conftest.py
(pia, max_, launch); helpers: test_cards.py and company.py."""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tazko.db.tenant import Tenants
from tazko.modules.cards import service as cards_service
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


@pytest.fixture
def card(client: TestClient, board: str) -> str:
    todo = add_list(client, board, "To do")
    return f"{board}/cards/{add_card(client, board, todo, 'Plan')}"


def last_event(tenants: Tenants) -> tuple[str, dict[str, Any]]:
    row = company_rows(tenants, "SELECT type, payload FROM events ORDER BY id DESC LIMIT 1")[0]
    return row[0], json.loads(row[1])


# --- the description ----------------------------------------------------------------------


def test_script_and_event_attributes_never_reach_another_browser(
    client: TestClient, google: FakeGoogle, pia: User, card: str
) -> None:
    hostile = (
        "<p onclick=\"alert('click')\">Steps</p><script>alert('run')</script>"
        "<img src=x onerror=\"alert('img')\"><a href=\"javascript:alert('go')\">go</a>"
        '<b onmouseover="alert(1)">bold</b><svg onload="alert(2)"></svg>'
    )

    saved = write(client, "PATCH", card, {"description": hostile})
    as_(client, google, pia)
    read = client.get(card).json()["description"]

    assert saved.status_code == 200, saved.text
    assert read == '<p>Steps</p><a target="_blank" rel="noopener noreferrer">go</a><b>bold</b>'
    assert saved.json()["description"] == read


def test_a_member_writes_a_description_and_one_card_read_returns_it(
    client: TestClient, tenants: Tenants, card: str
) -> None:
    html = '<h3>Goal</h3><ul><li>Ship <a href="https://example.com">it</a></li></ul>'

    write(client, "PATCH", card, {"description": html})

    assert client.get(card).json()["description"] == (
        '<h3>Goal</h3><ul><li>Ship <a href="https://example.com" target="_blank"'
        ' rel="noopener noreferrer">it</a></li></ul>'
    )
    assert last_event(tenants) == (
        "card.updated",
        {"card_id": int(card.split("/")[-1]), "fields": ["description"]},
    )


def test_the_board_read_leaves_descriptions_out(client: TestClient, board: str, card: str) -> None:
    write(client, "PATCH", card, {"description": "<p>Long notes</p>"})

    tile = client.get(f"{board}/lists").json()[0]["cards"][0]

    assert "description" not in tile


@pytest.mark.parametrize("size", ["before", "after"])
def test_a_description_over_the_cap_is_refused_whole(
    client: TestClient, tenants: Tenants, card: str, size: str
) -> None:
    # A bare link grows when cleaned, as it gains rel and target.
    link = '<a href="https://a.io">x</a>'
    html = "x" * 20_001 if size == "before" else link * (20_000 // len(link))
    events = len(event_types(tenants))

    refused = write(client, "PATCH", card, {"description": html})

    assert refused.status_code == 422, refused.text
    assert client.get(card).json()["description"] == ""
    assert len(event_types(tenants)) == events


# --- due date, done and cover -------------------------------------------------------------


def test_a_member_sets_the_due_date_and_cover_in_one_change(
    client: TestClient, tenants: Tenants, card: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(cards_service, "now_iso", lambda: "2099-01-01T00:00:00.000Z")

    changed = write(
        client, "PATCH", card, {"due_at": "2026-12-05T17:30:00+07:00", "cover_color": "teal"}
    )

    body = changed.json()
    assert changed.status_code == 200, changed.text
    assert (body["due_at"], body["cover_color"]) == ("2026-12-05T10:30:00.000Z", "teal")
    assert body["updated_at"] == "2099-01-01T00:00:00.000Z"
    assert last_event(tenants)[1]["fields"] == ["due_at", "cover_color"]


def test_null_clears_the_due_date_and_the_cover(client: TestClient, card: str) -> None:
    write(client, "PATCH", card, {"due_at": "2026-12-05T10:00:00Z", "cover_color": "teal"})

    cleared = write(client, "PATCH", card, {"due_at": None, "cover_color": None})

    assert (cleared.json()["due_at"], cleared.json()["cover_color"]) == (None, None)


def test_a_member_marks_a_card_done_and_not_done(
    client: TestClient, tenants: Tenants, card: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(cards_service, "now_iso", lambda: "2099-01-01T00:00:00.000Z")

    done = write(client, "PATCH", card, {"done": True})
    done_event = last_event(tenants)[0]
    reopened = write(client, "PATCH", card, {"done": False})

    assert done.json()["done_at"] == "2099-01-01T00:00:00.000Z"
    assert reopened.json()["done_at"] is None
    assert (done_event, last_event(tenants)[0]) == ("card.completed", "card.reopened")


def test_sending_what_is_already_there_writes_nothing(
    client: TestClient, tenants: Tenants, card: str
) -> None:
    details = {
        "description": "<p>a</p>",
        "due_at": "2026-12-05T10:00:00Z",
        "done": True,
        "cover_color": "teal",
    }
    write(client, "PATCH", card, details)
    before = client.get(card).json()
    events = len(event_types(tenants))

    again = write(client, "PATCH", card, {**details, "due_at": "2026-12-05T11:00:00+01:00"})

    assert again.json() == before
    assert len(event_types(tenants)) == events


@pytest.mark.parametrize(
    "body",
    [
        {"due_at": "2026-12-05T10:00:00"},
        {"due_at": "next week"},
        {"due_at": "0999-12-05T10:00:00Z"},
        {"due_at": "9999-12-31T23:00:00-05:00"},
        {"due_at": "1970-01-01T00:00:00+05:00"},
        {"cover_color": "Teal"},
        {"cover_color": "url(https://evil.example)"},
        {"cover_color": "x" * 33},
        {"cover_color": ""},
        {"description": None},
        {"done": None},
        {"done": "yes"},
    ],
)
def test_card_details_must_be_well_formed(
    client: TestClient, tenants: Tenants, card: str, body: dict[str, Any]
) -> None:
    events = len(event_types(tenants))

    assert write(client, "PATCH", card, body).status_code == 422
    assert len(event_types(tenants)) == events


# --- who may, and when --------------------------------------------------------------------


def test_an_observer_reads_the_details_but_cannot_change_them(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    as_(client, google, pia)
    board = make_board(client, launch, "Observed")
    card = f"{board}/cards/{add_card(client, board, add_list(client, board, 'To do'), 'Plan')}"
    write(client, "PATCH", card, {"description": "<p>Notes</p>"})
    join(client, google, launch, max_, "observer", by=pia)
    as_(client, google, max_)
    events = len(event_types(tenants))

    assert client.get(card).json()["description"] == "<p>Notes</p>"
    for body in [
        {"description": "<p>Mine</p>"},
        {"due_at": "2026-12-05T10:00:00Z"},
        {"done": True},
        {"cover_color": "teal"},
    ]:
        assert write(client, "PATCH", card, body).status_code == 403, body
    assert len(event_types(tenants)) == events


def test_an_archived_card_takes_details_only_as_it_is_restored(
    client: TestClient, card: str
) -> None:
    write(client, "PATCH", card, {"archived": True})

    refused = write(client, "PATCH", card, {"done": True})
    restored = write(client, "PATCH", card, {"archived": False, "done": True, "cover_color": "red"})

    assert (refused.status_code, refused.json()["error"]["code"]) == (409, "CARD_ARCHIVED")
    assert restored.status_code == 200, restored.text
    assert restored.json()["archived_at"] is None
    assert restored.json()["done_at"] is not None
    assert restored.json()["cover_color"] == "red"
