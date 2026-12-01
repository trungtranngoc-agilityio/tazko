"""Comments on a card over HTTP: write, read newest first a page at a time,
edit and delete your own; observers only read. Fixtures: conftest.py (pia,
max_, launch); helpers: test_cards.py, test_checklists.py and company.py."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from tazko.db.tenant import Tenants
from tazko.modules.comments import service as comments_service
from tazko.modules.users.service import User
from tests.integration.company import as_, join, write
from tests.integration.oidc import FakeGoogle
from tests.integration.test_cards import add_card, add_list, event_types, make_board
from tests.integration.test_checklists import a_card, payloads


@pytest.fixture
def board(client: TestClient, google: FakeGoogle, pia: User, max_: User, launch: int) -> str:
    """A board of Launch, where Max is a member; signed in as Max at the end."""
    join(client, google, launch, max_, "member", by=pia)
    path = make_board(client, launch)
    as_(client, google, max_)
    return path


def add_comment(client: TestClient, board: str, card: int, body: str) -> int:
    made = write(client, "POST", f"{board}/cards/{card}/comments", {"body": body})
    assert made.status_code == 201, made.text
    comment_id: int = made.json()["id"]
    return comment_id


def bodies(client: TestClient, board: str, card: int) -> list[str]:
    got = client.get(f"{board}/cards/{card}/comments")
    assert got.status_code == 200, got.text
    return [c["body"] for c in got.json()["items"]]


def comment_count(client: TestClient, board: str, card: int) -> int:
    found = next(
        c for lst in client.get(f"{board}/lists").json() for c in lst["cards"] if c["id"] == card
    )
    count: int = found["comments"]
    return count


# --- writing and reading ------------------------------------------------------------------


def test_a_member_comments_and_the_card_reads_them_newest_first(
    client: TestClient,
    tenants: Tenants,
    max_: User,
    board: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    card = a_card(client, board)
    monkeypatch.setattr(comments_service, "now_iso", lambda: "2099-01-01T00:00:00.000Z")

    made = write(
        client, "POST", f"{board}/cards/{card}/comments", {"body": "  Looks good\nShip it "}
    )
    add_comment(client, board, card, "Second")

    first = made.json()
    assert (made.status_code, made.headers["location"]) == (201, f"{board}/comments/{first['id']}")
    assert (first["card_id"], first["body"], first["edited_at"]) == (
        card,
        "Looks good\nShip it",
        None,
    )
    assert first["author"] == {"id": max_.id, "name": max_.name}
    assert first["created_at"] == "2099-01-01T00:00:00.000Z"
    assert bodies(client, board, card) == ["Second", "Looks good\nShip it"]
    assert client.get(f"{board}/cards/{card}").json()["updated_at"] == "2099-01-01T00:00:00.000Z"
    assert event_types(tenants)[-2:] == ["comment.created", "comment.created"]
    assert payloads(tenants, "comment.created")[0] == {"card_id": card, "comment_id": first["id"]}


def test_comments_are_read_a_page_at_a_time(client: TestClient, board: str) -> None:
    card = a_card(client, board)
    for n in range(5):
        add_comment(client, board, card, f"Comment {n}")

    first = client.get(f"{board}/cards/{card}/comments", params={"limit": 2}).json()
    second = client.get(
        f"{board}/cards/{card}/comments", params={"limit": 2, "before": first["next"]}
    ).json()
    last = client.get(
        f"{board}/cards/{card}/comments", params={"limit": 2, "before": second["next"]}
    ).json()

    assert [c["body"] for c in first["items"]] == ["Comment 4", "Comment 3"]
    assert [c["body"] for c in second["items"]] == ["Comment 2", "Comment 1"]
    assert ([c["body"] for c in last["items"]], last["next"]) == (["Comment 0"], None)


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 201}, {"before": 0}])
def test_a_page_must_be_well_formed(client: TestClient, board: str, params: dict[str, int]) -> None:
    card = a_card(client, board)

    assert client.get(f"{board}/cards/{card}/comments", params=params).status_code == 422


def test_the_tiles_count_comments(client: TestClient, board: str) -> None:
    card, bare = a_card(client, board), a_card(client, board)
    add_comment(client, board, card, "One")
    gone = add_comment(client, board, card, "Two")

    write(client, "DELETE", f"{board}/comments/{gone}")

    assert (comment_count(client, board, card), comment_count(client, board, bare)) == (1, 0)


# --- editing and deleting your own --------------------------------------------------------


def test_the_author_edits_and_deletes_their_comment(
    client: TestClient, tenants: Tenants, board: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = a_card(client, board)
    comment = add_comment(client, board, card, "Typo")
    monkeypatch.setattr(comments_service, "now_iso", lambda: "2099-02-02T00:00:00.000Z")

    edited = write(client, "PATCH", f"{board}/comments/{comment}", {"body": "Fixed"})
    after_edit = client.get(f"{board}/cards/{card}").json()["updated_at"]
    monkeypatch.setattr(comments_service, "now_iso", lambda: "2099-03-03T00:00:00.000Z")
    gone = write(client, "DELETE", f"{board}/comments/{comment}")

    assert (edited.status_code, edited.json()["body"]) == (200, "Fixed")
    assert edited.json()["edited_at"] == "2099-02-02T00:00:00.000Z"
    assert gone.status_code == 204
    assert bodies(client, board, card) == []
    assert event_types(tenants)[-2:] == ["comment.edited", "comment.deleted"]
    assert after_edit == "2099-02-02T00:00:00.000Z"
    assert client.get(f"{board}/cards/{card}").json()["updated_at"] == "2099-03-03T00:00:00.000Z"
    ids = {"card_id": card, "comment_id": comment}
    assert payloads(tenants, "comment.edited")[-1] == ids
    assert payloads(tenants, "comment.deleted")[-1] == ids


def test_saving_the_same_text_writes_nothing(
    client: TestClient, tenants: Tenants, board: str
) -> None:
    card = a_card(client, board)
    comment = add_comment(client, board, card, "Same")
    events = len(event_types(tenants))

    same = write(client, "PATCH", f"{board}/comments/{comment}", {"body": " Same "})

    assert (same.status_code, same.json()["edited_at"]) == (200, None)
    assert len(event_types(tenants)) == events


def test_nobody_edits_or_deletes_someone_elses_comment(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, board: str
) -> None:
    """Not even a project owner."""
    card = a_card(client, board)
    comment = add_comment(client, board, card, "Mine")
    as_(client, google, pia)
    events = len(event_types(tenants))

    edit = write(client, "PATCH", f"{board}/comments/{comment}", {"body": "Theirs"})
    delete = write(client, "DELETE", f"{board}/comments/{comment}")

    for got in (edit, delete):
        assert (got.status_code, got.json()["error"]["code"]) == (403, "NOT_YOUR_COMMENT")
    assert bodies(client, board, card) == ["Mine"]
    assert len(event_types(tenants)) == events


def test_a_comment_whose_author_is_gone_stays_and_shows_no_author(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, board: str
) -> None:
    """Max writes it, then his copy in the company file is removed; Pia, the
    project owner, still reads it and cannot change it."""
    card = a_card(client, board)
    comment = add_comment(client, board, card, "Old")
    tenants.get("acme").db.write(lambda c: c.execute("DELETE FROM people WHERE id = ?", (max_.id,)))
    as_(client, google, pia)

    shown = client.get(f"{board}/cards/{card}/comments").json()["items"][0]
    edit = write(client, "PATCH", f"{board}/comments/{comment}", {"body": "New"})
    delete = write(client, "DELETE", f"{board}/comments/{comment}")

    assert (shown["body"], shown["author"]) == ("Old", None)
    for got in (edit, delete):
        assert (got.status_code, got.json()["error"]["code"]) == (403, "NOT_YOUR_COMMENT")


@pytest.mark.parametrize(
    ("method", "body"),
    [
        ("POST", {}),
        ("POST", {"body": "   "}),
        ("POST", {"body": "x" * 10_001}),
        ("POST", {"body": "Hi", "author_id": 1}),
        ("PATCH", {}),
        ("PATCH", {"body": None}),
        ("PATCH", {"body": "   "}),
        ("PATCH", {"body": "x" * 10_001}),
    ],
)
def test_a_comment_must_be_well_formed(
    client: TestClient, board: str, method: str, body: dict[str, Any]
) -> None:
    card = a_card(client, board)
    comment = add_comment(client, board, card, "Hi")
    path = f"{board}/cards/{card}/comments" if method == "POST" else f"{board}/comments/{comment}"

    assert write(client, method, path, body).status_code == 422


# --- who may, and when --------------------------------------------------------------------


def test_an_observer_reads_comments_but_cannot_write_them(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    """Even their own, written before they became an observer."""
    join(client, google, launch, max_, "member", by=pia)
    board = make_board(client, launch, "Observed")
    as_(client, google, max_)
    card = a_card(client, board)
    mine = add_comment(client, board, card, "Mine")
    as_(client, google, pia)
    write(
        client, "PATCH", f"/api/orgs/acme/projects/{launch}/members/{max_.id}", {"role": "observer"}
    )
    as_(client, google, max_)
    events = len(event_types(tenants))

    assert bodies(client, board, card) == ["Mine"]
    for method, path, body in [
        ("POST", f"{board}/cards/{card}/comments", {"body": "More"}),
        ("PATCH", f"{board}/comments/{mine}", {"body": "Changed"}),
        ("DELETE", f"{board}/comments/{mine}", None),
    ]:
        assert write(client, method, path, body).status_code == 403, (method, path)
    assert len(event_types(tenants)) == events


def test_a_closed_board_an_archived_card_or_list_refuse_comments(
    client: TestClient, board: str
) -> None:
    todo, later = add_list(client, board, "To do"), add_list(client, board, "Later")
    card, parked = add_card(client, board, todo, "Plan"), add_card(client, board, later, "Park")
    open_card = add_card(client, board, todo, "Open")
    on_card, in_list = (
        add_comment(client, board, card, "A"),
        add_comment(client, board, parked, "B"),
    )
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    write(client, "PATCH", f"{board}/lists/{later}", {"archived": True})

    for method, path, body, code in [
        ("POST", f"{board}/cards/{card}/comments", {"body": "New"}, "CARD_ARCHIVED"),
        ("PATCH", f"{board}/comments/{on_card}", {"body": "New"}, "CARD_ARCHIVED"),
        ("DELETE", f"{board}/comments/{in_list}", None, "LIST_ARCHIVED"),
    ]:
        got = write(client, method, path, body)
        assert (got.status_code, got.json()["error"]["code"]) == (409, code), path
    assert bodies(client, board, card) == ["A"]
    write(client, "PATCH", board, {"archived": True})
    closed = write(client, "POST", f"{board}/cards/{open_card}/comments", {"body": "New"})
    assert (closed.status_code, closed.json()["error"]["code"]) == (409, "BOARD_CLOSED")


def test_a_hidden_board_hides_its_comments(
    client: TestClient, google: FakeGoogle, tenants: Tenants, pia: User, max_: User, launch: int
) -> None:
    join(client, google, launch, max_, "member", by=pia)
    secret = make_board(client, launch, "Secret")
    card = a_card(client, secret)
    comment = add_comment(client, secret, card, "Hush")
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": []})
    as_(client, google, max_)
    events = len(event_types(tenants))

    for method, path, body in [
        ("GET", f"{secret}/cards/{card}/comments", None),
        ("POST", f"{secret}/cards/{card}/comments", {"body": "Mine"}),
        ("PATCH", f"{secret}/comments/{comment}", {"body": "Mine"}),
        ("DELETE", f"{secret}/comments/{comment}", None),
    ]:
        assert write(client, method, path, body).status_code == 404, (method, path)
    assert len(event_types(tenants)) == events


def test_a_comment_of_another_board_is_not_found_on_this_one(
    client: TestClient, launch: int, board: str
) -> None:
    other = make_board(client, launch, "Other")
    card = a_card(client, other)
    theirs = add_comment(client, other, card, "Theirs")

    for method, path, body in [
        ("GET", f"{board}/cards/{card}/comments", None),
        ("PATCH", f"{board}/comments/{theirs}", {"body": "Mine"}),
        ("DELETE", f"{board}/comments/{theirs}", None),
    ]:
        assert write(client, method, path, body).status_code == 404, (method, path)
    assert bodies(client, other, card) == ["Theirs"]
