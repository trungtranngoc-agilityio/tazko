import type { Dispatch, SetStateAction } from "react";
import {
  createLabel,
  deleteLabel,
  updateLabel,
  wearLabel,
  type BoardRef,
  type CardDetail,
  type Label,
} from "./api";

/** What the Labels popup changes: a label on the card, and the board's labels. */
export interface LabelActions {
  all: Label[];
  toggle: (labelId: number) => void;
  save: (labelId: number | null, name: string, color: string) => Promise<boolean>;
  remove: (labelId: number) => Promise<boolean>;
}

/**
 * What the card dialog's Labels popup does, each change saved first and shown
 * after the server takes it. `attempt` runs one change at a time and says why
 * one is refused; `show` puts the card's new label ids on the dialog and its tile.
 */
export function labelActions({
  slug,
  board,
  card,
  labels,
  setLabels,
  attempt,
  show,
}: {
  slug: string;
  board: BoardRef;
  card: CardDetail;
  labels: Label[];
  setLabels: Dispatch<SetStateAction<Label[]>>;
  attempt: (action: () => Promise<void>) => Promise<boolean>;
  show: (card: CardDetail) => void;
}): LabelActions {
  return {
    all: labels,
    toggle: (labelId) => {
      const on = !card.label_ids.includes(labelId);
      void attempt(async () => {
        await wearLabel(slug, board, card.id, labelId, on);
        const ids = card.label_ids.filter((id) => id !== labelId);
        show({ ...card, label_ids: on ? [...ids, labelId].sort((a, b) => a - b) : ids });
      });
    },
    save: (labelId, name, color) =>
      attempt(async () => {
        if (labelId === null) {
          const made = await createLabel(slug, board, { name, color });
          setLabels((all) => [...all, made]);
        } else {
          const changed = await updateLabel(slug, board, labelId, { name, color });
          setLabels((all) => all.map((l) => (l.id === labelId ? changed : l)));
        }
      }),
    // The server takes a deleted label off every card; the tiles leave out
    // ids the board no longer has, and this card drops it now.
    remove: (labelId) =>
      attempt(async () => {
        await deleteLabel(slug, board, labelId);
        setLabels((all) => all.filter((l) => l.id !== labelId));
        show({ ...card, label_ids: card.label_ids.filter((id) => id !== labelId) });
      }),
  };
}
