import { useState } from "react";
import { t } from "@/shared/i18n";
import { inPalette } from "@/shared/lib/palette";
import { Popover } from "@/shared/ui/Popover";
import type { CardChange, CardDetail } from "../api";
import type { LabelActions } from "../labelActions";
import type { MemberActions } from "../memberActions";
import type { ChecklistActions } from "../useChecklists";
import { CardMenu, CoverPanel, DatesPanel } from "./CardPanels";
import { ChecklistPanel } from "./Checklists";
import { LabelEditor, LabelsPanel } from "./Labels";
import { MembersPanel } from "./Members";

/** Which popup of the card dialog is open; `label` makes or edits one label. */
export type Panel = "menu" | "members" | "labels" | "label" | "checklist" | "dates" | "cover";

const TITLES = {
  menu: "card.menu",
  members: "card.members",
  labels: "card.labels",
  checklist: "card.addChecklist",
  dates: "card.dates",
  cover: "card.cover",
} as const;

/** Where a popup hangs: the button it opened from, and the side it lines up with. */
export type Anchor = { at: Panel; side: "left" | "right" };

type Open = { kind: Panel; at: Panel; label?: number | null };

/**
 * The card dialog's popups: which one is open and the button it hangs from.
 * Popups chosen from the Card menu stay under the menu button; when the cover
 * is taken off, its popup moves there too, since its button goes. A label
 * made, edited or deleted goes back to the Labels popup.
 */
export function useCardPanels(
  card: CardDetail,
  saving: boolean,
  save: (change: CardChange) => Promise<boolean>,
  labels: LabelActions,
  members: MemberActions,
  checklists: ChecklistActions,
) {
  const [panel, setPanel] = useState<Open | null>(null);
  const cover = inPalette(card.cover_color) ? card.cover_color : null;
  const at = panel?.at === "cover" && cover === null ? "menu" : panel?.at;
  const close = () => setPanel(null);
  // A save that ends after another popup was opened leaves that one open.
  const after = (kind: Panel, next: (p: Open) => Open | null) =>
    setPanel((p) => (p?.kind === kind ? next(p) : p));
  const backToLabels = (saved: boolean) =>
    saved && after("label", (p) => ({ kind: "labels", at: p.at }));

  const open = (where: Panel) => setPanel(at === where ? null : { kind: where, at: where });
  const editing =
    panel?.label === undefined ? undefined : labels.all.find((l) => l.id === panel.label);
  // A label deleted while its editor is open shows the list again, so a save
  // never makes a new label out of an edit.
  const kind = panel?.kind === "label" && panel.label != null && !editing ? "labels" : panel?.kind;
  const title =
    kind === "label"
      ? t(editing ? "card.editLabel" : "card.createLabel")
      : t(TITLES[kind ?? "menu"]);

  const body = (where: Panel) => {
    switch (kind) {
      case "members":
        return (
          <MembersPanel
            people={members.all}
            on={card.member_ids}
            saving={saving}
            onToggle={members.toggle}
          />
        );
      case "labels":
        return (
          <LabelsPanel
            labels={labels.all}
            worn={card.label_ids}
            saving={saving}
            onToggle={labels.toggle}
            onEdit={(label) => setPanel({ kind: "label", at: where, label })}
          />
        );
      case "label":
        return (
          <LabelEditor
            label={editing ?? null}
            saving={saving}
            onSave={(name, color) =>
              void labels.save(editing?.id ?? null, name, color).then(backToLabels)
            }
            onDelete={editing ? () => void labels.remove(editing.id).then(backToLabels) : null}
          />
        );
      case "checklist":
        return (
          <ChecklistPanel
            saving={saving}
            onAdd={(title) =>
              void checklists.add(title).then((saved) => saved && after("checklist", () => null))
            }
          />
        );
      case "dates":
        return (
          <DatesPanel
            due={card.due_at}
            saving={saving}
            onSave={(due) =>
              void save({ due_at: due }).then((saved) => saved && after("dates", () => null))
            }
          />
        );
      case "cover":
        return (
          <CoverPanel
            cover={cover}
            saving={saving}
            onPick={(color) => void save({ cover_color: color })}
          />
        );
      default:
        return (
          <CardMenu
            checklists={checklists.loaded.kind === "ready"}
            onPick={(kind) => setPanel({ kind, at: where })}
          />
        );
    }
  };
  const popup = ({ at: where, side }: Anchor) =>
    panel !== null &&
    at === where && (
      <Popover
        key={`${kind}:${kind === "label" ? (panel.label ?? "") : ""}`}
        title={title}
        closeLabel={t("card.closePanel")}
        onClose={close}
        back={
          kind === "label"
            ? {
                label: t("card.backToLabels"),
                onBack: () => setPanel({ kind: "labels", at: where }),
              }
            : undefined
        }
        className={`${side === "left" ? "left-0" : "right-0"} ${panel.kind === "menu" ? "w-[270px]" : ""}`}
      >
        {body(where)}
      </Popover>
    );
  return { open, popup, isOpen: (where: Panel) => at === where };
}
