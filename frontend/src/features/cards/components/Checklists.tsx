import { useId, useState, type SubmitEvent } from "react";
import { t } from "@/shared/i18n";
import { Icon } from "@/shared/ui/Icon";
import { InlineEdit } from "@/shared/ui/InlineEdit";
import type { Checklist, ChecklistItem } from "../api";
import type { ChecklistActions } from "../useChecklists";

const button =
  "h-[30px] rounded-[8px] border px-2.5 text-[0.82rem] font-semibold disabled:opacity-50";
const primary = `${button} border-accent bg-accent text-white hover:opacity-90`;
const plain = `${button} border-line bg-surface hover:bg-accent-soft`;
const icon =
  "grid size-7 place-items-center rounded-[7px] text-muted hover:bg-black/10 hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent";

/**
 * The checklists of a card (prototype .ckb), in order. Where the person may
 * change the card they rename, reorder, tick, add and delete; otherwise they
 * only read, and may still hide the ticked items, which changes only the view.
 */
export function Checklists({
  checklists,
  changes,
  saving,
}: {
  checklists: ChecklistActions;
  changes: boolean;
  saving: boolean;
}) {
  const { loaded } = checklists;
  if (loaded.kind === "loading") return null;
  if (loaded.kind === "failed") {
    return (
      <p className="mb-[18px] flex items-center gap-2.5 text-muted">
        {t("card.checklistsFailed")}
        <button type="button" onClick={checklists.reload} className={plain}>
          {t("session.retry")}
        </button>
      </p>
    );
  }
  return loaded.value.map((list, index) => (
    <ChecklistSection
      key={list.id}
      list={list}
      first={index === 0}
      last={index === loaded.value.length - 1}
      checklists={checklists}
      changes={changes}
      saving={saving}
    />
  ));
}

function ChecklistSection({
  list,
  first,
  last,
  checklists,
  changes,
  saving,
}: {
  list: Checklist;
  first: boolean;
  last: boolean;
  checklists: ChecklistActions;
  changes: boolean;
  saving: boolean;
}) {
  const [hide, setHide] = useState(false);
  const total = list.items.length;
  const done = list.items.filter((i) => i.done_at !== null).length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const shown = hide ? list.items.filter((i) => i.done_at === null) : list.items;
  const title = list.title;

  return (
    <section aria-label={title} className="mb-[18px]">
      <ChecklistHeader
        list={list}
        first={first}
        last={last}
        done={done}
        hide={hide}
        onHide={() => setHide(!hide)}
        checklists={checklists}
        changes={changes}
        saving={saving}
      />
      <Progress title={title} percent={percent} />
      <ul>
        {shown.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            checklists={checklists}
            changes={changes}
            saving={saving}
          />
        ))}
      </ul>
      {changes &&
        (checklists.adding === list.id ? (
          <NewItem list={list} checklists={checklists} saving={saving} />
        ) : (
          <button
            type="button"
            onClick={() => checklists.setAdding(list.id)}
            className={`${plain} mt-1.5 ml-7`}
          >
            {t("card.addItem")}
          </button>
        ))}
    </section>
  );
}

/** A checklist's title with, for editors, its arrows and Delete; Hide checked items for all. */
function ChecklistHeader({
  list,
  first,
  last,
  done,
  hide,
  onHide,
  checklists,
  changes,
  saving,
}: {
  list: Checklist;
  first: boolean;
  last: boolean;
  done: number;
  hide: boolean;
  onHide: () => void;
  checklists: ChecklistActions;
  changes: boolean;
  saving: boolean;
}) {
  const title = list.title;
  const alone = first && last;
  return (
    <div className="mb-1.5 flex items-center gap-2.5">
      <Icon name="checksq" className="size-[18px] text-muted" />
      <InlineEdit
        as="h3"
        value={title}
        label={t("card.checklistTitleLabel")}
        title={t("card.renameChecklist")}
        editable={changes && !saving}
        maxLength={200}
        onSave={(next) => checklists.rename(list.id, next)}
        className="min-w-0 flex-1 text-[0.98rem] font-semibold"
        inputClassName="h-8 w-full font-semibold"
      />
      {changes && !alone && (
        <span className="flex">
          <button
            type="button"
            aria-label={t("card.moveChecklistUp", { title })}
            title={t("card.moveChecklistUp", { title })}
            disabled={first || saving}
            onClick={() => checklists.move(list.id, -1)}
            className={icon}
          >
            <Icon name="chev" className="size-4 rotate-180" />
          </button>
          <button
            type="button"
            aria-label={t("card.moveChecklistDown", { title })}
            title={t("card.moveChecklistDown", { title })}
            disabled={last || saving}
            onClick={() => checklists.move(list.id, 1)}
            className={icon}
          >
            <Icon name="chev" className="size-4" />
          </button>
        </span>
      )}
      {(done > 0 || hide) && (
        <button type="button" onClick={onHide} className={plain}>
          {hide ? t("card.showChecked") : t("card.hideChecked", { count: done })}
        </button>
      )}
      {changes && (
        <button
          type="button"
          aria-label={t("card.deleteChecklist", { title })}
          disabled={saving}
          onClick={() => checklists.remove(list.id)}
          className={plain}
        >
          {t("card.delete")}
        </button>
      )}
    </div>
  );
}

/** How much of a checklist is ticked (prototype .prog), green when all of it. */
function Progress({ title, percent }: { title: string; percent: number }) {
  return (
    <div className="mt-0.5 mb-2 flex items-center gap-2.5 text-[0.78rem] text-muted">
      <span className="w-8">{t("card.percent", { percent })}</span>
      <div
        role="progressbar"
        aria-label={t("card.progress", { title })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-[7px] flex-1 overflow-hidden rounded-full bg-sunken"
      >
        <i
          style={{ width: `${percent}%` }}
          className={`block h-full rounded-full transition-[width] ${percent === 100 ? "bg-ok" : "bg-accent"}`}
        />
      </div>
    </div>
  );
}

/** One item (prototype .it): its box, its text and, for editors, its delete button. */
function ItemRow({
  item,
  checklists,
  changes,
  saving,
}: {
  item: ChecklistItem;
  checklists: ChecklistActions;
  changes: boolean;
  saving: boolean;
}) {
  const done = item.done_at !== null;
  return (
    <li className="group/item flex items-start gap-2.5 rounded-[8px] px-1 py-[5px] hover:bg-sunken">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={item.text}
        disabled={!changes || saving}
        onClick={() => checklists.tick(item)}
        className={`mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-[5px] border-2 text-white disabled:cursor-default ${done ? "border-accent bg-accent" : "border-muted"}`}
      >
        {done && <Icon name="check" className="size-3" />}
      </button>
      <InlineEdit
        as="div"
        value={item.text}
        label={t("card.itemText")}
        title={t("card.editItem")}
        editable={changes && !saving}
        maxLength={1000}
        onSave={(text) => checklists.editItem(item, text)}
        // The text sits in a button, which a line-through on its parent does not reach.
        className={`min-w-0 flex-1 ${done ? "text-muted *:line-through" : ""}`}
        inputClassName="h-8 w-full"
      />
      {changes && (
        <button
          type="button"
          aria-label={t("card.deleteItem", { text: item.text })}
          disabled={saving}
          onClick={() => checklists.deleteItem(item)}
          className={`${icon} size-6 opacity-0 group-focus-within/item:opacity-100 group-hover/item:opacity-100`}
        >
          <Icon name="trash" className="size-4" />
        </button>
      )}
    </li>
  );
}

/** The new item box under a checklist: Enter adds and keeps it open for the
 * next item; Escape, Cancel or adding nothing closes it. */
function NewItem({
  list,
  checklists,
  saving,
}: {
  list: Checklist;
  checklists: ChecklistActions;
  saving: boolean;
}) {
  const [text, setText] = useState("");
  const addNow = () => {
    if (saving) return;
    const next = text.trim();
    if (!next) {
      checklists.setAdding(null);
      return;
    }
    void checklists.addItem(list.id, next).then((saved) => saved && setText(""));
  };
  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    addNow();
  };
  return (
    // A typed item keeps the card open until it is added or cancelled.
    <form onSubmit={submit} data-draft={text ? true : undefined} className="mt-1.5 ml-7">
      <input
        autoFocus
        aria-label={t("card.newItem")}
        placeholder={t("card.addItem")}
        value={text}
        maxLength={1000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // Enter while an input method is composing finishes the word, not the item.
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") {
            e.preventDefault();
            addNow();
          }
          if (e.key === "Escape") checklists.setAdding(null);
        }}
        className="h-9 w-full rounded-md border border-accent bg-surface px-2.5 text-ink"
      />
      <div className="mt-1.5 flex gap-2">
        <button type="submit" disabled={saving} className={primary}>
          {t("card.add")}
        </button>
        <button type="button" onClick={() => checklists.setAdding(null)} className={plain}>
          {t("card.cancel")}
        </button>
      </div>
    </form>
  );
}

/** The Add checklist popup (prototype pChecklist): a title, "Checklist" unless changed. */
export function ChecklistPanel({
  saving,
  onAdd,
}: {
  saving: boolean;
  onAdd: (title: string) => void;
}) {
  const [title, setTitle] = useState(t("card.checklistDefault"));
  const id = useId();
  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!saving) onAdd(title.trim() || t("card.checklistDefault"));
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="font-semibold">
          {t("card.checklistTitle")}
        </label>
        {/* Focused when the popup opens, its text chosen so typing replaces it. */}
        <input
          id={id}
          data-first
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={(e) => e.target.select()}
          className="h-9 rounded-md border border-line bg-surface px-2.5"
        />
      </div>
      <div>
        <button type="submit" disabled={saving} className={primary}>
          {t("card.add")}
        </button>
      </div>
    </form>
  );
}
