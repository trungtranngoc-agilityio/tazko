import { useRef, useState, type RefObject } from "react";
import { useMe } from "@/features/auth";
import { Initials } from "@/features/orgs";
import { t } from "@/shared/i18n";
import { ago } from "@/shared/lib/when";
import type { Comment } from "../api";
import type { CommentActions } from "../useComments";

const button =
  "h-[30px] rounded-[8px] border px-2.5 text-[0.82rem] font-semibold disabled:opacity-50";
const primary = `${button} border-accent bg-accent text-white hover:opacity-90`;
const plain = `${button} border-line bg-surface hover:bg-accent-soft`;

/**
 * The comments column of a card (prototype .cm-cm): the comment box on top for
 * people who may change the card, then the comments newest first. The author
 * edits a comment in the same box, as in the prototype, and deletes it from
 * under it. Everyone else, observers too, only reads.
 */
export function Comments({
  comments,
  changes,
  saving,
}: {
  comments: CommentActions;
  changes: boolean;
  saving: boolean;
}) {
  const me = useMe();
  const [editing, setEditing] = useState<Comment | null>(null);
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const { loaded } = comments;
  const ready = loaded.kind === "ready";

  const finish = () => {
    setEditing(null);
    setText("");
  };
  const save = () => {
    const body = text.trim();
    if (!body || saving || !ready) return;
    const done = editing ? comments.edit(editing, body) : comments.write(body);
    void done.then((saved) => saved && finish());
  };
  const edit = (comment: Comment) => {
    setEditing(comment);
    setText(comment.body);
    field.current?.focus();
  };

  return (
    <>
      {changes && (
        <CommentBox
          name={me.name}
          field={field}
          text={text}
          onText={setText}
          editing={editing !== null}
          saving={saving}
          ready={ready}
          onSave={save}
          onCancel={finish}
        />
      )}
      {loaded.kind === "failed" && (
        <p className="my-3 flex items-center gap-2.5 text-muted">
          {t("card.commentsFailed")}
          <button type="button" onClick={comments.reload} className={plain}>
            {t("session.retry")}
          </button>
        </p>
      )}
      {ready &&
        loaded.value.items.map((comment) => (
          <CommentItem
            key={comment.id}
            comment={comment}
            mine={changes && comment.author?.id === me.id}
            saving={saving}
            onEdit={() => edit(comment)}
            onDelete={() =>
              void comments
                .remove(comment)
                .then((gone) => gone && editing?.id === comment.id && finish())
            }
          />
        ))}
      {ready && loaded.value.next !== null && (
        <button
          type="button"
          disabled={saving}
          onClick={comments.older}
          className="text-[0.85rem] font-semibold text-accent hover:underline disabled:opacity-50"
        >
          {t("card.olderComments")}
        </button>
      )}
    </>
  );
}

/**
 * The comment box (prototype .cmt with the textarea): Save or Ctrl+Enter, and
 * Cancel while an edit is open. It only reads while a comment is saved, so
 * nothing typed meanwhile is cleared with it.
 */
function CommentBox({
  name,
  field,
  text,
  onText,
  editing,
  saving,
  ready,
  onSave,
  onCancel,
}: {
  name: string;
  field: RefObject<HTMLTextAreaElement | null>;
  text: string;
  onText: (text: string) => void;
  editing: boolean;
  saving: boolean;
  ready: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    // A typed comment keeps the card open until it is saved or cancelled.
    <div data-draft={text ? true : undefined} className="my-3 flex gap-2.5">
      <Initials name={name} size="card" />
      <div className="min-w-0 flex-1">
        <textarea
          ref={field}
          aria-label={t("card.comment")}
          placeholder={t("card.commentPlaceholder")}
          value={text}
          readOnly={saving}
          maxLength={10_000}
          onChange={(e) => onText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              onSave();
            }
          }}
          className="block min-h-14 w-full resize-y rounded-[9px] border border-line bg-surface px-3 py-2 text-ink focus:border-accent focus:outline-none"
        />
        <div className="mt-1.5 flex items-center gap-2">
          <button
            type="button"
            aria-label={t("card.saveComment")}
            disabled={!text.trim() || saving || !ready}
            onClick={onSave}
            className={primary}
          >
            {t("card.save")}
          </button>
          {editing && (
            <button type="button" onClick={onCancel} className={plain}>
              {t("card.cancel")}
            </button>
          )}
          <small className="text-[0.78rem] text-muted">{t("card.saveHint")}</small>
        </div>
      </div>
    </div>
  );
}

/** One comment (prototype .cmt): who, when, the text as written, and for its
 * author Edit and Delete. */
function CommentItem({
  comment,
  mine,
  saving,
  onEdit,
  onDelete,
}: {
  comment: Comment;
  mine: boolean;
  saving: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const name = comment.author?.name ?? t("card.formerMember");
  const act =
    "pr-1 text-[0.78rem] text-muted underline hover:text-ink disabled:opacity-50 disabled:no-underline";
  return (
    <article aria-label={t("card.commentBy", { name })} className="my-3 flex gap-2.5">
      <Initials name={name} size="card" />
      <div className="min-w-0 flex-1">
        <p className="text-[0.85rem]">
          <b className="mr-2 font-semibold">{name}</b>
          <time
            dateTime={comment.created_at}
            title={new Date(comment.created_at).toLocaleString("en-GB")}
            className="text-[0.78rem] text-muted"
          >
            {ago(comment.created_at)}
            {comment.edited_at !== null && ` ${t("card.edited")}`}
          </time>
        </p>
        <div className="my-1 rounded-[9px] border border-line bg-surface px-3 py-1.5 whitespace-pre-wrap [overflow-wrap:anywhere]">
          {comment.body}
        </div>
        {mine && (
          <div>
            <button type="button" disabled={saving} onClick={onEdit} className={act}>
              {t("card.edit")}
            </button>
            <button type="button" disabled={saving} onClick={onDelete} className={act}>
              {t("card.delete")}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
