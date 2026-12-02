import { lazy, Suspense, useEffect, useId, useState, type ReactNode } from "react";
import { t } from "@/shared/i18n";
import { Icon } from "@/shared/ui/Icon";
import { LoadFailed } from "@/shared/ui/LoadFailed";

// The editor and its library load only for people who may edit the card.
const loadEditor = () => import("./DescriptionEditor");
const DescriptionEditor = lazy(loadEditor);

/**
 * The card's description (prototype .desc): the HTML the server cleaned,
 * shown as is; a click on it or on Edit opens the editor where the person may
 * change cards. Empty, it invites a description or says there is none.
 */
export function Description({
  html,
  editable,
  saving,
  onSave,
}: {
  html: string;
  editable: boolean;
  saving: boolean;
  onSave: (html: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const heading = useId();
  // Fetched while the card is read, so Edit opens the editor without a wait.
  useEffect(() => {
    // A failed fetch shows when the editor is opened (LoadFailed).
    if (editable) loadEditor().catch(() => {});
  }, [editable]);
  const box = "rounded-[9px] border px-3 py-2 [overflow-wrap:anywhere]";

  let body: ReactNode;
  if (editing) {
    body = (
      <LoadFailed message={t("card.editorFailed")}>
        <Suspense fallback={<p className="text-muted">{t("session.loading")}</p>}>
          <DescriptionEditor
            initial={html}
            saving={saving}
            onSave={async (next) => {
              if (await onSave(next)) setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        </Suspense>
      </LoadFailed>
    );
  } else if (html) {
    body = (
      <div
        className={`rich min-h-12 border-line bg-surface ${box} ${editable ? "cursor-pointer" : ""}`}
        onClick={(e) => {
          // A link inside opens the link, not the editor.
          if (editable && !(e.target as HTMLElement).closest("a")) setEditing(true);
        }}
        // The server keeps only formatting and web links (its allow-list).
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  } else if (editable) {
    body = (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={`block min-h-12 w-full border-transparent bg-sunken text-center text-muted ${box}`}
      >
        {t("card.addDescription")}
      </button>
    );
  } else {
    body = (
      <p className={`min-h-12 border-transparent bg-sunken text-muted ${box}`}>
        {t("card.noDescription")}
      </p>
    );
  }

  return (
    <section aria-labelledby={heading} className="mb-[22px]">
      <div className="mb-2 flex items-center gap-2.5">
        <SectionHeading id={heading} icon="text">
          {t("card.description")}
        </SectionHeading>
        <span className="flex-1" />
        {editable && html && !editing && (
          <button
            type="button"
            aria-label={t("card.editDescription")}
            onClick={() => setEditing(true)}
            className="h-[30px] rounded-[8px] border border-line bg-surface px-2.5 text-[0.82rem] font-semibold hover:bg-accent-soft"
          >
            {t("card.edit")}
          </button>
        )}
      </div>
      {body}
    </section>
  );
}

/** A section title in the card dialog (prototype .sec > h3), with its icon. */
export function SectionHeading({
  icon,
  id,
  children,
}: {
  icon: "msg" | "text";
  id?: string;
  children: ReactNode;
}) {
  return (
    <h3 id={id} className="flex items-center gap-2.5 text-base font-semibold">
      <Icon name={icon} className="size-[18px] text-muted" />
      {children}
    </h3>
  );
}
