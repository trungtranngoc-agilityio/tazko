"""People on a card over HTTP: who may assign whom, how the board shows
them, and how an assignment ends with the person's view of the board.
Fixtures: conftest.py (boss, pia, max_, launch); helpers: test_cards.py and company.py."""

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from tazko.db import Database
from tazko.db.tenant import Tenants
from tazko.modules.cards import people as card_people
from tazko.modules.orgs.service import Org
from tazko.modules.users.service import User
from tests.integration.company import BASE, as_, company_rows, join, person, write
from tests.integration.oidc import FakeGoogle
from tests.integration.test_cards import add_card, add_list, event_types, make_board


@pytest.fixture
def board(client: TestClient, google: FakeGoogle, pia: User, max_: User, launch: int) -> str:
    """A board of Launch (Pia owns the project, Max is a member); signed in as Max."""
    join(client, google, launch, max_, "member", by=pia)
    path = make_board(client, launch)
    as_(client, google, max_)
    return path


def a_card(client: TestClient, board: str) -> int:
    return add_card(client, board, add_list(client, board, "To do"), "Plan")


def people_on(client: TestClient, board: str, card: int) -> list[int]:
    got = client.get(f"{board}/cards/{card}")
    assert got.status_code == 200, got.text
    ids: list[int] = got.json()["member_ids"]
    return ids


# --- assigning ----------------------------------------------------------------------------


def test_a_member_assigns_people_and_the_board_shows_them(
    client: TestClient,
    tenants: Tenants,
    pia: User,
    max_: User,
    board: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    card = a_card(client, board)
    monkeypatch.setattr(card_people, "now_iso", lambda: "2099-01-01T00:00:00.000Z")

    put = write(client, "PUT", f"{board}/cards/{card}/members/{pia.id}")
    write(client, "PUT", f"{board}/cards/{card}/members/{max_.id}")
    tile = client.get(f"{board}/lists").json()[0]["cards"][0]
    detail = client.get(f"{board}/cards/{card}").json()
    monkeypatch.setattr(card_people, "now_iso", lambda: "2099-02-02T00:00:00.000Z")
    removed = write(client, "DELETE", f"{board}/cards/{card}/members/{pia.id}")

    assert put.status_code == 204
    assert tile["member_ids"] == sorted([pia.id, max_.id])
    assert (detail["member_ids"], detail["updated_at"]) == (
        sorted([pia.id, max_.id]),
        "2099-01-01T00:00:00.000Z",
    )
    assert removed.status_code == 204
    after = client.get(f"{board}/cards/{card}").json()
    assert (after["member_ids"], after["updated_at"]) == ([max_.id], "2099-02-02T00:00:00.000Z")
    rows = company_rows(
        tenants, "SELECT type, payload FROM events WHERE type LIKE 'card.%assigned' ORDER BY id"
    )
    assert [(r[0], json.loads(r[1])["person_id"]) for r in rows] == [
        ("card.assigned", pia.id),
        ("card.assigned", max_.id),
        ("card.unassigned", pia.id),
    ]


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
def test_an_assignment_that_changes_nothing_writes_nothing(
    client: TestClient,
    tenants: Tenants,
    max_: User,
    board: str,
    monkeypatch: pytest.MonkeyPatch,
    method: str,
) -> None:
    """A second PUT of someone on the card, or a DELETE of someone who is not."""
    card = a_card(client, board)
    if method == "PUT":
        write(client, "PUT", f"{board}/cards/{card}/members/{max_.id}")
    before = client.get(f"{board}/cards/{card}").json()
    events = len(event_types(tenants))
    monkeypatch.setattr(card_people, "now_iso", lambda: "2099-03-03T00:00:00.000Z")

    again = write(client, method, f"{board}/cards/{card}/members/{max_.id}")

    assert again.status_code == 204
    assert client.get(f"{board}/cards/{card}").json() == before
    assert len(event_types(tenants)) == events


def test_an_observer_is_never_assigned(
    client: TestClient,
    google: FakeGoogle,
    control: Database,
    tenants: Tenants,
    acme: Org,
    pia: User,
    launch: int,
    board: str,
) -> None:
    card = a_card(client, board)
    olga = person(control, tenants, acme, "olga", "member")
    join(client, google, launch, olga, "observer", by=pia)
    events = len(event_types(tenants))

    refused = write(client, "PUT", f"{board}/cards/{card}/members/{olga.id}")

    assert (refused.status_code, refused.json()["error"]["code"]) == (409, "OBSERVER_NOT_ASSIGNED")
    assert people_on(client, board, card) == []
    assert len(event_types(tenants)) == events


def test_only_people_who_open_the_board_are_assigned(
    client: TestClient,
    google: FakeGoogle,
    control: Database,
    tenants: Tenants,
    acme: Org,
    boss: User,
    pia: User,
    max_: User,
    launch: int,
) -> None:
    """Outside the project, a company owner not in it, someone left off a
    restricted board, or nobody at all: 404, as if not there."""
    eve = person(control, tenants, acme, "eve", "member")
    stranger = person(control, tenants, acme, "stan", "member")
    join(client, google, launch, max_, "member", by=pia)
    join(client, google, launch, eve, "member", by=pia)
    secret = make_board(client, launch, "Secret")
    card = a_card(client, secret)
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": [max_.id]})
    events = len(event_types(tenants))

    for who in (stranger.id, boss.id, eve.id, 999_999):
        got = write(client, "PUT", f"{secret}/cards/{card}/members/{who}")
        assert got.status_code == 404, who
    assert len(event_types(tenants)) == events
    for who in (max_.id, pia.id):
        assert write(client, "PUT", f"{secret}/cards/{card}/members/{who}").status_code == 204
    assert people_on(client, secret, card) == sorted([max_.id, pia.id])


def test_the_board_lists_the_people_who_open_it(
    client: TestClient,
    google: FakeGoogle,
    control: Database,
    tenants: Tenants,
    acme: Org,
    boss: User,
    pia: User,
    max_: User,
    launch: int,
) -> None:
    """Whom the Members popup offers: the project's owners and, on a restricted
    board, only the people on its list, observers with their role; by name."""
    eve = person(control, tenants, acme, "eve", "member")
    olga = person(control, tenants, acme, "olga", "member")
    join(client, google, launch, max_, "member", by=pia)
    join(client, google, launch, eve, "member", by=pia)
    join(client, google, launch, olga, "observer", by=pia)
    open_board = make_board(client, launch, "Open")
    secret = make_board(client, launch, "Secret")
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": [max_.id, olga.id]})
    as_(client, google, olga)

    on_open = client.get(f"{open_board}/people")
    on_secret = client.get(f"{secret}/people")

    assert on_open.status_code == 200, on_open.text
    assert [(p["name"], p["role"]) for p in on_open.json()] == [
        ("Eve", "member"),
        ("Max", "member"),
        ("Olga", "observer"),
        ("Pia", "owner"),
    ]
    assert on_secret.json() == [
        {"user_id": max_.id, "name": "Max", "avatar_url": None, "role": "member"},
        {"user_id": olga.id, "name": "Olga", "avatar_url": None, "role": "observer"},
        {"user_id": pia.id, "name": "Pia", "avatar_url": None, "role": "owner"},
    ]


def test_a_hidden_board_hides_its_people(
    client: TestClient,
    google: FakeGoogle,
    control: Database,
    tenants: Tenants,
    acme: Org,
    pia: User,
    launch: int,
) -> None:
    """Someone off a restricted board's list learns nothing about it, though
    they read the people of the project's open boards."""
    eve = person(control, tenants, acme, "eve", "member")
    join(client, google, launch, eve, "member", by=pia)
    open_board = make_board(client, launch, "Open")
    secret = make_board(client, launch, "Secret")
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": []})
    as_(client, google, eve)

    assert client.get(f"{open_board}/people").status_code == 200
    hidden = client.get(f"{secret}/people")
    assert hidden.status_code == 404
    assert hidden.json()["error"]["code"] == "NOT_FOUND"


# --- who may, and when --------------------------------------------------------------------


def test_an_observer_reads_people_but_cannot_change_them(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    as_(client, google, pia)
    board = make_board(client, launch, "Observed")
    card = a_card(client, board)
    write(client, "PUT", f"{board}/cards/{card}/members/{pia.id}")
    join(client, google, launch, max_, "observer", by=pia)
    as_(client, google, max_)
    events = len(event_types(tenants))

    assert people_on(client, board, card) == [pia.id]
    for method in ("PUT", "DELETE"):
        got = write(client, method, f"{board}/cards/{card}/members/{pia.id}")
        assert got.status_code == 403, method
    assert people_on(client, board, card) == [pia.id]
    assert len(event_types(tenants)) == events


def test_a_closed_board_an_archived_card_or_list_refuse_people_changes(
    client: TestClient, max_: User, board: str
) -> None:
    todo, later = add_list(client, board, "To do"), add_list(client, board, "Later")
    card, parked = add_card(client, board, todo, "Plan"), add_card(client, board, later, "Park")
    open_card = add_card(client, board, todo, "Open")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    write(client, "PATCH", f"{board}/lists/{later}", {"archived": True})

    for method in ("PUT", "DELETE"):
        on_card = write(client, method, f"{board}/cards/{card}/members/{max_.id}")
        in_list = write(client, method, f"{board}/cards/{parked}/members/{max_.id}")
        assert (on_card.status_code, on_card.json()["error"]["code"]) == (409, "CARD_ARCHIVED")
        assert (in_list.status_code, in_list.json()["error"]["code"]) == (409, "LIST_ARCHIVED")
    write(client, "PATCH", board, {"archived": True})
    for method in ("PUT", "DELETE"):
        closed = write(client, method, f"{board}/cards/{open_card}/members/{max_.id}")
        assert (closed.status_code, closed.json()["error"]["code"]) == (409, "BOARD_CLOSED")


def test_a_hidden_board_hides_its_cards_people(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    join(client, google, launch, max_, "member", by=pia)
    secret = make_board(client, launch, "Secret")
    card = a_card(client, secret)
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": []})
    as_(client, google, max_)
    events = len(event_types(tenants))

    for method in ("PUT", "DELETE"):
        got = write(client, method, f"{secret}/cards/{card}/members/{max_.id}")
        assert got.status_code == 404, method
    assert len(event_types(tenants)) == events


# --- an assignment ends with the view -----------------------------------------------------


def test_restricting_a_board_unassigns_the_people_left_off_it(
    client: TestClient,
    google: FakeGoogle,
    control: Database,
    tenants: Tenants,
    acme: Org,
    pia: User,
    max_: User,
    launch: int,
) -> None:
    """Project owners and the people listed stay on its cards; cards of other boards keep theirs."""
    eve = person(control, tenants, acme, "eve", "member")
    join(client, google, launch, max_, "member", by=pia)
    join(client, google, launch, eve, "member", by=pia)
    first, second = make_board(client, launch, "A"), make_board(client, launch, "B")
    here, there = a_card(client, first), a_card(client, second)
    for card, path in ((here, first), (there, second)):
        for who in (pia, max_, eve):
            write(client, "PUT", f"{path}/cards/{card}/members/{who.id}")

    write(client, "PUT", f"{first}/access", {"restricted": True, "people": [eve.id]})

    assert people_on(client, first, here) == sorted([pia.id, eve.id])
    assert people_on(client, second, there) == sorted([pia.id, max_.id, eve.id])


def test_becoming_an_observer_unassigns_them_from_the_projects_cards(
    client: TestClient, google: FakeGoogle, boss: User, pia: User, max_: User, launch: int
) -> None:
    join(client, google, launch, max_, "member", by=pia)
    board = make_board(client, launch)
    card = a_card(client, board)
    as_(client, google, boss)
    other = write(client, "POST", BASE, {"name": "Other", "owner_id": pia.id}).json()["id"]
    join(client, google, other, max_, "member", by=pia)
    elsewhere = make_board(client, other)
    kept = a_card(client, elsewhere)
    for path, on in ((board, card), (elsewhere, kept)):
        write(client, "PUT", f"{path}/cards/{on}/members/{max_.id}")

    write(client, "PATCH", f"{BASE}/{launch}/members/{max_.id}", {"role": "observer"})

    assert people_on(client, board, card) == []
    assert people_on(client, elsewhere, kept) == [max_.id]


def test_an_owner_made_member_comes_off_restricted_boards_they_are_not_listed_on(
    client: TestClient,
    google: FakeGoogle,
    tenants: Tenants,
    pia: User,
    max_: User,
    launch: int,
) -> None:
    """Their cards and star there go; open boards and boards that list them keep theirs."""
    join(client, google, launch, max_, "owner", by=pia)
    secret, listed, open_ = (make_board(client, launch, n) for n in ("Secret", "Listed", "Open"))
    cards = {path: a_card(client, path) for path in (secret, listed, open_)}
    for path, card in cards.items():
        write(client, "PUT", f"{path}/cards/{card}/members/{max_.id}")
    as_(client, google, max_)
    for path in cards:
        write(client, "PUT", f"{path}/star")
    as_(client, google, pia)
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": []})
    write(client, "PUT", f"{listed}/access", {"restricted": True, "people": [max_.id]})

    write(client, "PATCH", f"{BASE}/{launch}/members/{max_.id}", {"role": "member"})

    assert people_on(client, secret, cards[secret]) == []
    assert people_on(client, listed, cards[listed]) == [max_.id]
    assert people_on(client, open_, cards[open_]) == [max_.id]
    starred = company_rows(
        tenants, "SELECT count(*) FROM board_stars WHERE person_id = ?", max_.id
    )[0][0]
    assert starred == 2
