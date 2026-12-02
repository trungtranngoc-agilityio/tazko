import { api } from "@/shared/api";

/** What a card tile shows. `rank` sorts the cards of a list as plain text;
 * `label_ids` are labels of its board and `member_ids` the people on it,
 * smallest id first. */
export interface Card {
  id: number;
  list_id: number;
  title: string;
  rank: string;
  due_at: string | null;
  done_at: string | null;
  cover_color: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  label_ids: number[];
  member_ids: number[];
}

/** A label of the board; the name may be empty, a colour only. */
export interface Label {
  id: number;
  board_id: number;
  name: string;
  color: string;
  created_at: string;
}

/** Someone who may open the board; an observer is never put on a card. */
export interface Person {
  user_id: number;
  name: string;
  avatar_url: string | null;
  role: "owner" | "member" | "observer";
}

/** A card as its dialog shows it: the tile's fields and the description,
 * HTML the server has already cleaned to its allow-list. */
export interface CardDetail extends Card {
  description: string;
}

/** What one change to a card sends; only the fields given change, and null
 * takes the due date or the cover off. */
export interface CardChange {
  title?: string;
  description?: string;
  done?: boolean;
  due_at?: string | null;
  cover_color?: string | null;
}

/** A list with its open cards in order. */
export interface List {
  id: number;
  board_id: number;
  name: string;
  rank: string;
  created_at: string;
  archived_at: string | null;
  cards: Card[];
}

/** The board the lists belong to. */
export interface BoardRef {
  id: number;
  project_id: number;
}

const at = (slug: string, board: BoardRef) =>
  `/api/orgs/${encodeURIComponent(slug)}/projects/${board.project_id}/boards/${board.id}`;
const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

/** The whole open board: lists in order, each with its open cards. */
export function boardLists(slug: string, board: BoardRef): Promise<List[]> {
  return api<List[]>(`${at(slug, board)}/lists`);
}

export function createList(slug: string, board: BoardRef, name: string): Promise<List> {
  return api<List>(`${at(slug, board)}/lists`, json("POST", { name }));
}

export function renameList(
  slug: string,
  board: BoardRef,
  listId: number,
  name: string,
): Promise<List> {
  return api<List>(`${at(slug, board)}/lists/${listId}`, json("PATCH", { name }));
}

/** Archive a list, or restore it to its place with its open cards. */
export function archiveList(
  slug: string,
  board: BoardRef,
  listId: number,
  archived: boolean,
): Promise<List> {
  return api<List>(`${at(slug, board)}/lists/${listId}`, json("PATCH", { archived }));
}

export function createCard(
  slug: string,
  board: BoardRef,
  listId: number,
  title: string,
): Promise<Card> {
  return api<Card>(`${at(slug, board)}/lists/${listId}/cards`, json("POST", { title }));
}

/** Put a list right after the list `afterId`, or first when null. */
export function moveList(
  slug: string,
  board: BoardRef,
  listId: number,
  afterId: number | null,
): Promise<List> {
  return api<List>(
    `${at(slug, board)}/lists/${listId}/position`,
    json("PUT", { after_id: afterId }),
  );
}

/** Put a card into the list `listId`, right after the card `afterId`, or on top when null. */
export function moveCard(
  slug: string,
  board: BoardRef,
  cardId: number,
  listId: number,
  afterId: number | null,
): Promise<Card> {
  return api<Card>(
    `${at(slug, board)}/cards/${cardId}/position`,
    json("PUT", { list_id: listId, after_id: afterId }),
  );
}

export function getCard(slug: string, board: BoardRef, cardId: number): Promise<CardDetail> {
  return api<CardDetail>(`${at(slug, board)}/cards/${cardId}`);
}

export function updateCard(
  slug: string,
  board: BoardRef,
  cardId: number,
  change: CardChange,
): Promise<CardDetail> {
  return api<CardDetail>(`${at(slug, board)}/cards/${cardId}`, json("PATCH", change));
}

/** Every label of the board, oldest first. */
export function boardLabels(slug: string, board: BoardRef): Promise<Label[]> {
  return api<Label[]>(`${at(slug, board)}/labels`);
}

export function createLabel(
  slug: string,
  board: BoardRef,
  label: { name: string; color: string },
): Promise<Label> {
  return api<Label>(`${at(slug, board)}/labels`, json("POST", label));
}

export function updateLabel(
  slug: string,
  board: BoardRef,
  labelId: number,
  label: { name: string; color: string },
): Promise<Label> {
  return api<Label>(`${at(slug, board)}/labels/${labelId}`, json("PATCH", label));
}

/** Delete a label of the board; the server takes it off every card. */
export function deleteLabel(slug: string, board: BoardRef, labelId: number): Promise<void> {
  return api<void>(`${at(slug, board)}/labels/${labelId}`, { method: "DELETE" });
}

/** Put a label on a card, or take it off. */
export function wearLabel(
  slug: string,
  board: BoardRef,
  cardId: number,
  labelId: number,
  on: boolean,
): Promise<void> {
  return api<void>(`${at(slug, board)}/cards/${cardId}/labels/${labelId}`, {
    method: on ? "PUT" : "DELETE",
  });
}

/** Everyone who may open the board, by name. */
export function boardPeople(slug: string, board: BoardRef): Promise<Person[]> {
  return api<Person[]>(`${at(slug, board)}/people`);
}

/** Puts someone on the card, or takes them off. */
export function assign(
  slug: string,
  board: BoardRef,
  cardId: number,
  personId: number,
  on: boolean,
): Promise<void> {
  return api<void>(`${at(slug, board)}/cards/${cardId}/members/${personId}`, {
    method: on ? "PUT" : "DELETE",
  });
}
