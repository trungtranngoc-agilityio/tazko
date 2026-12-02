import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import { errorText, t } from "@/shared/i18n";
import { typingIn } from "@/shared/lib/typing";
import { inPalette, type PaletteKey } from "@/shared/lib/palette";
import { useAsync } from "@/shared/lib/useAsync";
import { Icon } from "@/shared/ui/Icon";
import { InlineEdit } from "@/shared/ui/InlineEdit";
import { getCard, updateCard, type BoardRef, type CardChange, type CardDetail } from "../api";
import { DoneBox, DueButton, Fact } from "./CardFacts";
import { useCardPanels } from "./useCardPanels";
import { Description, SectionHeading } from "./Description";

/**
 * A card opened over its board (prototype #cmov .cm): two columns that scroll
 * on their own, the details on the left and comments on the right. Close,
 * Escape outside a field, or a press beside the dialog closes it, but not
 * while a description draft or a popup is open. Where the person may not change cards,
 * or the card is archived or not on an open list, it only reads.
 */
export function CardDialog({
  slug,
  board,
  cardId,
  listName,
  editable,
  onClose,
  onChanged,
}: {
  slug: string;
  board: BoardRef;
  cardId: number;
  listName: (listId: number) => string | undefined;
  editable: boolean;
  onClose: () => void;
  onChanged: (card: CardDetail) => void;
}) {
  const [loaded] = useAsync(() => getCard(slug, board, cardId), `${board.id}:${cardId}`);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // An open draft is only left with its own Save or Cancel, so nothing typed
  // is lost; Escape with a popup open closes only the popup.
  const drafting = () => box.current?.querySelector("[data-draft], [role='dialog']") != null;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    // Escape in a field belongs to that field (a title being renamed, the editor).
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || typingIn(event.target)) return;
      if (!drafting()) close.current();
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      if (before?.isConnected) before.focus();
    };
  }, []);

  // The dialog is named after the card, also once it is renamed.
  const [renamed, setRenamed] = useState<string>();
  const title =
    renamed ??
    (loaded.kind === "ready"
      ? loaded.value.title
      : loaded.kind === "failed"
        ? t("card.notFound")
        : t("session.loading"));
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !drafting()) onClose();
      }}
      className="fixed inset-0 z-[55] overflow-y-auto overscroll-contain bg-[rgba(15,15,30,0.55)] px-3 py-9"
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative mx-auto flex h-[min(880px,calc(100vh-48px))] w-[min(1080px,100%)] flex-col overflow-hidden rounded-[14px] bg-bg text-ink shadow-card outline-none max-[900px]:h-auto"
      >
        <button
          type="button"
          aria-label={t("card.close")}
          onClick={onClose}
          className="absolute top-2.5 right-2.5 z-[2] grid size-8 place-items-center rounded-[8px] bg-black/35 text-white hover:bg-black/50"
        >
          <Icon name="x" />
        </button>
        {loaded.kind === "ready" ? (
          <Details
            key={loaded.value.id}
            slug={slug}
            board={board}
            loaded={loaded.value}
            listName={listName}
            editable={editable}
            onChanged={(card) => {
              setRenamed(card.title);
              onChanged(card);
            }}
          />
        ) : (
          <p role={loaded.kind === "failed" ? "alert" : "status"} className="px-6 pt-14 text-muted">
            {loaded.kind === "failed"
              ? loaded.status === 404
                ? t("card.notFound")
                : errorText(loaded.code)
              : t("session.loading")}
          </p>
        )}
      </div>
    </div>
  );
}

function Details({
  slug,
  board,
  loaded,
  listName,
  editable,
  onChanged,
}: {
  slug: string;
  board: BoardRef;
  loaded: CardDetail;
  listName: (listId: number) => string | undefined;
  editable: boolean;
  onChanged: (card: CardDetail) => void;
}) {
  const [card, setCard] = useState(loaded);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save(change: CardChange): Promise<boolean> {
    setSaving(true);
    setProblem(null);
    try {
      const changed = await updateCard(slug, board, card.id, change);
      setCard(changed);
      onChanged(changed);
      return true;
    } catch (error) {
      setProblem(refusal(error));
      return false;
    } finally {
      setSaving(false);
    }
  }

  const panels = useCardPanels(card, saving, save);
  const done = card.done_at !== null;
  const cover = inPalette(card.cover_color) ? card.cover_color : null;
  const list = listName(card.list_id);
  // The server refuses changes to an archived card or one in an archived list.
  const changes = editable && card.archived_at === null && list !== undefined;
  const doneBox = (className: string) => (
    <DoneBox
      done={done}
      disabled={!changes || saving}
      onToggle={() => void save({ done: !done })}
      className={className}
    />
  );
  // Without a cover the columns start lower, under the Close and menu buttons.
  const top = cover ? "pt-5" : "pt-14";

  return (
    <>
      {changes && <CardMenuButton panels={panels} />}
      {cover && <CoverBand cover={cover} changes={changes} panels={panels} />}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_340px] overflow-hidden max-[900px]:block max-[900px]:overflow-visible">
        <div
          className={`min-h-0 min-w-0 overflow-y-auto px-[22px] pb-7 max-[900px]:overflow-visible max-[900px]:px-[18px] ${top}`}
        >
          {problem && (
            <p role="alert" className="mb-3 rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {problem}
            </p>
          )}
          <div className={`flex items-start gap-2.5 ${changes && !cover ? "pr-[170px]" : ""}`}>
            {doneBox("mt-[5px] size-[22px]")}
            <InlineEdit
              as="h2"
              value={card.title}
              label={t("card.titleLabel")}
              title={t("card.rename")}
              editable={changes && !saving}
              maxLength={512}
              onSave={(title) => void save({ title })}
              className="flex-1 text-[1.3rem] font-bold"
              inputClassName="h-9 w-full text-[1.1rem] font-bold"
            />
          </div>
          {list === undefined ? (
            <div className="mb-3.5" />
          ) : (
            <p className="mt-1 mb-3.5 ml-1.5 text-[0.85rem] text-muted">
              {t("card.inList")} <b className="font-semibold text-accent underline">{list}</b>
            </p>
          )}
          {card.due_at !== null && (
            <div className="mb-[18px] ml-1.5 flex flex-wrap gap-[18px]">
              <Fact label={t("card.dates")}>
                {doneBox("size-[18px]")}
                <div className="relative">
                  <DueButton
                    due={card.due_at}
                    done={done}
                    disabled={!changes}
                    onClick={() => panels.open("dates")}
                  />
                  {panels.popup({ at: "dates", side: "left" })}
                </div>
              </Fact>
            </div>
          )}
          <Description
            html={card.description}
            editable={changes}
            saving={saving}
            onSave={(description) => save({ description })}
          />
        </div>
        <aside
          aria-label={t("card.comments")}
          className={`min-h-0 min-w-0 overflow-y-auto border-l border-line bg-surface px-[22px] pb-7 max-[900px]:overflow-visible max-[900px]:border-t max-[900px]:border-l-0 max-[900px]:pt-4 ${top}`}
        >
          <SectionHeading icon="msg">{t("card.comments")}</SectionHeading>
        </aside>
      </div>
    </>
  );
}

type Panels = ReturnType<typeof useCardPanels>;

/** The Card menu button at the top right (prototype .cmenu-btn), over the cover if any. */
function CardMenuButton({ panels }: { panels: Panels }) {
  return (
    <div className="absolute top-2.5 right-[50px] z-[3]">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={panels.isOpen("menu")}
        title={t("card.menuTitle")}
        onClick={() => panels.open("menu")}
        className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-black/35 pr-3 pl-2 text-[0.86rem] font-semibold text-white hover:bg-black/50"
      >
        <Icon name="more" />
        {t("card.menu")}
      </button>
      {panels.popup({ at: "menu", side: "right" })}
    </div>
  );
}

/** The cover colour across the top of the card, with its Cover button for editors. */
function CoverBand({
  cover,
  changes,
  panels,
}: {
  cover: PaletteKey;
  changes: boolean;
  panels: Panels;
}) {
  return (
    <div data-cover={cover} className={`swatch-${cover} relative h-[110px] flex-none`}>
      {changes && (
        <div className="absolute right-3 bottom-2.5">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={panels.isOpen("cover")}
            onClick={() => panels.open("cover")}
            className="inline-flex h-7 items-center gap-2 rounded-[8px] border border-line bg-surface px-3.5 text-[0.9rem] font-semibold text-ink hover:bg-accent-soft"
          >
            <Icon name="image" />
            {t("card.cover")}
          </button>
          {panels.popup({ at: "cover", side: "right" })}
        </div>
      )}
    </div>
  );
}

// What a refused change says; a description over the cap and a due date out of
// range get their own words.
function refusal(error: unknown): string {
  if (!(error instanceof ApiError)) return errorText("UNKNOWN");
  const field = (name: string) =>
    error.code === "VALIDATION_ERROR" && error.details.some((d) => d.field === name);
  if (field("description")) return t("card.descriptionTooLong");
  if (field("due_at")) return t("card.dueOutOfRange");
  return errorText(error.code);
}
