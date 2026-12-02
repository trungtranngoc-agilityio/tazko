import { useState } from "react";
import { t } from "@/shared/i18n";
import { inPalette } from "@/shared/lib/palette";
import { Popover } from "@/shared/ui/Popover";
import type { CardChange, CardDetail } from "../api";
import { CardMenu, CoverPanel, DatesPanel } from "./CardPanels";

/** Which popup of the card dialog is open. */
export type Panel = "menu" | "dates" | "cover";

const TITLES = { menu: "card.menu", dates: "card.dates", cover: "card.cover" } as const;

/** Where a popup hangs: the button it opened from, and the side it lines up with. */
export type Anchor = { at: Panel; side: "left" | "right" };

/**
 * The card dialog's popups: which one is open and the button it hangs from.
 * Dates and Cover chosen from the Card menu stay under the menu button; when
 * the cover is taken off, its popup moves there too, since its button goes.
 */
export function useCardPanels(
  card: CardDetail,
  saving: boolean,
  save: (change: CardChange) => Promise<boolean>,
) {
  const [panel, setPanel] = useState<{ kind: Panel; at: Panel } | null>(null);
  const cover = inPalette(card.cover_color) ? card.cover_color : null;
  const at = panel?.at === "cover" && cover === null ? "menu" : panel?.at;
  const close = () => setPanel(null);
  // A save that ends after another popup was opened leaves that one open.
  const closeDates = () => setPanel((p) => (p?.kind === "dates" ? null : p));

  const open = (where: Panel) => setPanel(at === where ? null : { kind: where, at: where });
  const popup = ({ at: where, side }: Anchor) =>
    panel !== null &&
    at === where && (
      <Popover
        key={panel.kind}
        title={t(TITLES[panel.kind])}
        closeLabel={t("card.closePanel")}
        onClose={close}
        className={`${side === "left" ? "left-0" : "right-0"} ${panel.kind === "menu" ? "w-[270px]" : ""}`}
      >
        {panel.kind === "menu" ? (
          <CardMenu onPick={(kind) => setPanel({ kind, at: where })} />
        ) : panel.kind === "dates" ? (
          <DatesPanel
            due={card.due_at}
            saving={saving}
            onSave={(due) => void save({ due_at: due }).then((saved) => saved && closeDates())}
          />
        ) : (
          <CoverPanel
            cover={cover}
            saving={saving}
            onPick={(color) => void save({ cover_color: color })}
          />
        )}
      </Popover>
    );
  return { open, popup, isOpen: (where: Panel) => at === where };
}
