import { assign, type BoardRef, type CardDetail, type Person } from "./api";
import { toggled } from "./ids";

/** What the Members popup changes: who is on the card. */
export interface MemberActions {
  all: Person[];
  toggle: (personId: number) => void;
}

/**
 * What the card dialog's Members popup does: each change saved first and
 * shown after the server takes it, as labels are. `attempt` runs one change
 * at a time and says why one is refused.
 */
export function memberActions({
  slug,
  board,
  card,
  people,
  attempt,
  show,
}: {
  slug: string;
  board: BoardRef;
  card: CardDetail;
  people: Person[];
  attempt: (action: () => Promise<void>) => Promise<boolean>;
  show: (card: CardDetail) => void;
}): MemberActions {
  return {
    all: people,
    toggle: (personId) => {
      const on = !card.member_ids.includes(personId);
      void attempt(async () => {
        await assign(slug, board, card.id, personId, on);
        show({ ...card, member_ids: toggled(card.member_ids, personId, on) });
      });
    },
  };
}
