"""Activity of a board and of one card over HTTP: its events newest first, a
page at a time, with who did it and the cards, lists, labels and people they
name. Fixtures: conftest.py (pia, max_, launch); helpers: test_cards.py,
test_labels.py, test_checklists.py, test_comments.py and company.py."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from tazko.db.tenant import Tenants
from tazko.modules.users.service import User
from tests.integration.company import as_, join, write
from tests.integration.oidc import FakeGoogle
from tests.integration.test_cards import add_card, add_list, make_board
from tests.integration.test_checklist_items import add_item
from tests.integration.test_checklists import add_checklist, payloads
from tests.integration.test_comments import add_comment
from tests.integration.test_labels import add_label


@pytest.fixture
def board(client: TestClient, google: FakeGoogle, pia: User, max_: User, launch: int) -> str:
    """A board of Launch, where Max is a member; signed in as Max at the end."""
    join(client, google, launch, max_, "member", by=pia)
    path = make_board(client, launch)
    as_(client, google, max_)
    return path


def activity(client: TestClient, path: str, **query: Any) -> Any:
    got = client.get(f"{path}/activity", params=query)
    assert got.status_code == 200, got.text
    return got.json()


def kinds(page: Any) -> list[str]:
    return [item["kind"] for item in page["items"]]


def test_the_board_activity_shows_its_changes_newest_first_with_who_and_what(
    client: TestClient, board: str, max_: User, pia: User
) -> None:
    todo = add_list(client, board, "To do")
    doing = add_list(client, board, "Doing")
    card = add_card(client, board, todo, "Write the brief")
    write(client, "PUT", f"{board}/cards/{card}/position", {"list_id": doing, "after_id": None})
    label = add_label(client, board, "Urgent", "red")
    write(client, "PUT", f"{board}/cards/{card}/labels/{label}")
    write(client, "PUT", f"{board}/cards/{card}/members/{pia.id}")
    write(client, "PATCH", f"{board}/cards/{card}", {"title": "Write the short brief"})

    page = activity(client, board)

    assert kinds(page) == [
        "card.updated",
        "card.assigned",
        "card.labeled",
        "label.created",
        "card.moved",
        "card.created",
        "list.created",
        "list.created",
        "board.created",
    ]
    updated, assigned, labeled, _, moved, created, *_ = page["items"]
    assert updated["actor"] == {"id": max_.id, "name": max_.name}
    # A card is named by its title now, not the title it had then.
    assert updated["card"] == {"id": card, "title": "Write the short brief"}
    assert updated["fields"] == ["title"]
    assert assigned["person"] == {"id": pia.id, "name": pia.name}
    assert labeled["label"] == {"id": label, "name": "Urgent", "color": "red"}
    assert (moved["list"], moved["to_list"]) == (
        {"id": todo, "name": "To do"},
        {"id": doing, "name": "Doing"},
    )
    assert created["list"] == {"id": todo, "name": "To do"}
    assert created["created_at"].endswith("Z")
    assert page["next"] is None


def test_activity_is_read_a_page_at_a_time(client: TestClient, board: str) -> None:
    todo = add_list(client, board, "To do")
    for title in ("A", "B", "C"):
        add_card(client, board, todo, title)

    first = activity(client, board, limit=2)
    second = activity(client, board, limit=2, before=first["next"])
    last = activity(client, board, limit=2, before=second["next"])

    titles = [i["card"]["title"] for i in first["items"] + second["items"] if i["card"]]
    assert titles == ["C", "B", "A"]
    assert kinds(last) == ["board.created"]
    assert last["next"] is None


@pytest.mark.parametrize(
    "query", [{"limit": 0}, {"limit": 201}, {"before": 0}, {"before": 2**63}, {"before": "x"}]
)
def test_a_malformed_page_is_refused(client: TestClient, board: str, query: dict[str, Any]) -> None:
    assert client.get(f"{board}/activity", params=query).status_code == 422


def test_a_card_activity_shows_only_that_card(client: TestClient, board: str) -> None:
    todo = add_list(client, board, "To do")
    card = add_card(client, board, todo, "Write the brief")
    other = add_card(client, board, todo, "Book a room")
    add_comment(client, board, card, "Draft is ready.")
    add_comment(client, board, other, "Room booked.")
    add_checklist(client, board, card, "Steps")
    write(client, "PATCH", f"{board}/cards/{card}", {"done": True})

    page = activity(client, f"{board}/cards/{card}")

    assert kinds(page) == ["card.completed", "checklist.created", "comment.created", "card.created"]
    assert {i["card"]["id"] for i in page["items"]} == {card}


def test_activity_never_carries_what_was_written(
    client: TestClient, tenants: Tenants, board: str
) -> None:
    card = add_card(client, board, add_list(client, board, "To do"), "Write the brief")
    steps = add_checklist(client, board, card, "Secret steps")
    add_item(client, board, steps, "A private thought")
    # The events keep that text, so only the answer can leave it out.
    assert payloads(tenants, "checklist.item_added")[0]["text"] == "A private thought"

    got = client.get(f"{board}/activity")

    assert "A private thought" not in got.text
    assert "Secret steps" not in got.text


def test_a_deleted_card_keeps_its_events_without_its_title(client: TestClient, board: str) -> None:
    todo = add_list(client, board, "To do")
    card = add_card(client, board, todo, "Write the brief")
    write(client, "PATCH", f"{board}/cards/{card}", {"archived": True})
    assert kinds(activity(client, f"{board}/cards/{card}"))[0] == "card.archived"
    write(client, "DELETE", f"{board}/cards/{card}")

    deleted, archived, created, *_ = activity(client, board)["items"]

    assert [deleted["kind"], archived["kind"], created["kind"]] == [
        "card.deleted",
        "card.archived",
        "card.created",
    ]
    assert deleted["card"] is None and created["card"] is None
    assert deleted["list"] == {"id": todo, "name": "To do"}
    assert client.get(f"{board}/cards/{card}/activity").status_code == 404


def test_every_event_of_a_deleted_label_names_it_as_it_was_last(
    client: TestClient, board: str
) -> None:
    card = add_card(client, board, add_list(client, board, "To do"), "Write the brief")
    label = add_label(client, board, "Urgent", "red")
    write(client, "PUT", f"{board}/cards/{card}/labels/{label}")
    write(client, "PATCH", f"{board}/labels/{label}", {"name": "Late", "color": "orange"})
    write(client, "DELETE", f"{board}/labels/{label}")

    named = [(i["kind"], i["label"]) for i in activity(client, board)["items"] if i["label"]]

    last = {"id": label, "name": "Late", "color": "orange"}
    assert named == [
        ("label.deleted", last),
        ("label.updated", last),
        ("card.labeled", last),
        ("label.created", last),
    ]


def test_starring_a_board_is_not_activity(client: TestClient, board: str) -> None:
    write(client, "PUT", f"{board}/star")
    write(client, "DELETE", f"{board}/star")

    assert kinds(activity(client, board)) == ["board.created"]


def test_an_observer_reads_the_activity(
    client: TestClient, google: FakeGoogle, pia: User, max_: User, launch: int
) -> None:
    as_(client, google, pia)
    board = make_board(client, launch)
    card = add_card(client, board, add_list(client, board, "To do"), "Write the brief")
    join(client, google, launch, max_, "observer", by=pia)
    as_(client, google, max_)

    assert kinds(activity(client, board))[0] == "card.created"
    assert kinds(activity(client, f"{board}/cards/{card}")) == ["card.created"]


def test_a_hidden_board_hides_its_activity(
    client: TestClient, google: FakeGoogle, pia: User, max_: User, launch: int
) -> None:
    join(client, google, launch, max_, "member", by=pia)
    secret = make_board(client, launch, "Secret")
    card = add_card(client, secret, add_list(client, secret, "To do"), "A")
    write(client, "PUT", f"{secret}/access", {"restricted": True, "people": []})
    as_(client, google, max_)

    assert client.get(f"{secret}/activity").status_code == 404
    assert client.get(f"{secret}/cards/{card}/activity").status_code == 404


def test_a_card_activity_answers_only_under_its_own_board(
    client: TestClient, google: FakeGoogle, pia: User, launch: int, board: str
) -> None:
    card = add_card(client, board, add_list(client, board, "To do"), "A")
    as_(client, google, pia)
    other = make_board(client, launch, "Other")

    assert client.get(f"{other}/cards/{card}/activity").status_code == 404
    assert kinds(activity(client, other)) == ["board.created"]
