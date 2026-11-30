import { useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/shared/api";
import { errorText, t } from "@/shared/i18n";
import { Icon } from "@/shared/ui/Icon";
import { Toast } from "@/shared/ui/Toast";
import { archiveList, createCard, createList, renameList, type BoardRef, type List } from "../api";
import { useBoardDrag } from "../useBoardDrag";
import { Composer } from "./Composer";
import { ListColumn } from "./ListColumn";

// One box open at a time, as in the prototype: a list's card box or the new list box.
type Open = { kind: "card"; listId: number } | { kind: "list" } | null;

/** The lists of a board side by side (prototype .lists), with Add another
 * list at the end. New lists and cards go last, where the server puts them;
 * an archived list can be taken back from the note that says so. Cards and
 * lists are dragged into place; a dashed slot shows where they would land. */
export function BoardLists({
  slug,
  board,
  lists: loaded,
  editable,
}: {
  slug: string;
  board: BoardRef;
  lists: List[];
  editable: boolean;
}) {
  const [lists, setLists] = useState(loaded);
  const [open, setOpen] = useState<Open>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [archived, setArchived] = useState<{ note: number; listId: number } | null>(null);
  const notes = useRef(0);
  const say = (error: unknown) =>
    setProblem(errorText(error instanceof ApiError ? error.code : "UNKNOWN"));
  async function attempt(action: () => Promise<void>): Promise<boolean> {
    setProblem(null);
    try {
      await action();
      return true;
    } catch (error) {
      say(error);
      return false;
    }
  }
  const change = (listId: number, edit: (list: List) => List) =>
    setLists((all) => all.map((l) => (l.id === listId ? edit(l) : l)));

  const addList = (name: string) =>
    attempt(async () => {
      const made = await createList(slug, board, name);
      setLists((all) => [...all, made]);
    });
  const addCard = (listId: number, title: string) =>
    attempt(async () => {
      const made = await createCard(slug, board, listId, title);
      change(listId, (l) => ({ ...l, cards: [...l.cards, made] }));
    });
  const rename = (listId: number, name: string) =>
    void attempt(async () => {
      const renamed = await renameList(slug, board, listId, name);
      change(listId, (l) => ({ ...l, name: renamed.name }));
    });

  const archive = (listId: number) =>
    void attempt(async () => {
      await archiveList(slug, board, listId, true);
      setLists((all) => all.filter((l) => l.id !== listId));
      setOpen((now) => (now?.kind === "card" && now.listId === listId ? null : now));
      notes.current += 1;
      setArchived({ note: notes.current, listId });
    });
  // The note stays until the list is back, so a refused restore can be tried again.
  const undo = (listId: number) =>
    void attempt(async () => {
      const back = await archiveList(slug, board, listId, false);
      setLists((all) => inRankOrder([...all.filter((l) => l.id !== listId), back]));
      setArchived(null);
    });

  const dragging = useBoardDrag({
    slug,
    board,
    lists,
    setLists,
    onProblem: (error) => (error === null ? setProblem(null) : say(error)),
  });
  const { spot, lifted } = dragging;
  const canDrag = editable && !dragging.saving;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {problem && (
        <p role="alert" className="mx-4 mt-3 rounded-md bg-surface px-3 py-2 text-sm text-danger">
          {problem}
        </p>
      )}
      <div
        {...(editable ? dragging.row : {})}
        className="flex min-h-0 flex-1 items-start gap-3 overflow-x-auto overflow-y-hidden px-4 pt-3 pb-[18px]"
      >
        {lists.map((list) => (
          <ListSlot key={list.id} show={spot?.kind === "list" && spot.before === list.id}>
            <ListColumn
              list={list}
              editable={editable}
              draggable={canDrag}
              lifted={lifted}
              cardSpot={spot?.kind === "card" && spot.listId === list.id ? spot.before : undefined}
              onDragStart={dragging.start}
              onDragEnd={dragging.end}
              composing={open?.kind === "card" && open.listId === list.id}
              onCompose={(on) => setOpen(on ? { kind: "card", listId: list.id } : null)}
              onRename={(name) => rename(list.id, name)}
              onAddCard={(title) => addCard(list.id, title)}
              onArchive={() => archive(list.id)}
            />
          </ListSlot>
        ))}
        {spot?.kind === "list" && spot.before === null && <ListPlaceholder />}
        {editable &&
          (open?.kind === "list" ? (
            <div className="w-[288px] shrink-0 rounded-xl bg-[var(--tz-list-bg)] p-3">
              <Composer
                label={t("lists.listTitle")}
                placeholder={t("lists.listPlaceholder")}
                submit={t("lists.addListSubmit")}
                multiline={false}
                maxLength={100}
                onAdd={addList}
                onClose={() => setOpen(null)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setOpen({ kind: "list" })}
              className="flex w-[288px] shrink-0 items-center gap-2 rounded-xl bg-white/30 p-3 text-left font-semibold text-white hover:bg-white/40"
            >
              <Icon name="plus" />
              {t("lists.addList")}
            </button>
          ))}
      </div>
      {archived && (
        <Toast
          key={archived.note}
          message={t("lists.archived")}
          undoLabel={t("toast.undo")}
          onUndo={() => undo(archived.listId)}
          onDone={() => setArchived(null)}
        />
      )}
    </div>
  );
}

function ListSlot({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <>
      {show && <ListPlaceholder />}
      {children}
    </>
  );
}

// Where a dragged list would land (prototype .lph).
function ListPlaceholder() {
  return (
    <div
      aria-hidden="true"
      className="h-[90px] w-[288px] shrink-0 rounded-xl border-2 border-dashed border-white bg-white/18"
    />
  );
}

// Ranks sort as plain text, the way the server orders the lists.
function inRankOrder(lists: List[]): List[] {
  return lists.sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0));
}
