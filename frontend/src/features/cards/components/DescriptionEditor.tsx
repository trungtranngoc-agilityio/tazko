import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { useRef, useState, type ReactNode } from "react";
import { t } from "@/shared/i18n";
import { Icon } from "@/shared/ui/Icon";

const WEB = /^https?:\/\//i;

/**
 * The description editor (prototype .rte): the prototype's toolbar over a
 * rich text box. It makes only what the server keeps (paragraphs, bold,
 * italic, underline, strikethrough, two heading levels, quotes, lists, code,
 * web links). Ctrl+Enter or Save saves, Escape or Cancel drops the draft.
 */
export default function DescriptionEditor({
  initial,
  saving,
  onSave,
  onCancel,
}: {
  initial: string;
  saving: boolean;
  onSave: (html: string) => Promise<void>;
  onCancel: () => void;
}) {
  // The editor keeps the first key handlers it is given; these stay current.
  const keys = useRef({ save: () => {}, cancel: onCancel });
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        horizontalRule: false,
        link: {
          openOnClick: false,
          protocols: [],
          isAllowedUri: (url) => WEB.test(url),
          HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" },
        },
      }),
    ],
    content: initial,
    autofocus: "end",
    // The site's content policy refuses inline styles; index.css has the editor's rules.
    injectCSS: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": t("card.description"),
        class: "rich min-h-[120px] px-3 py-2.5 outline-none [overflow-wrap:anywhere]",
      },
      handleKeyDown: (_view, event) => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          keys.current.save();
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          keys.current.cancel();
          return true;
        }
        return false;
      },
    },
  });

  const save = () => {
    if (saving) return;
    void onSave(editor.isEmpty ? "" : editor.getHTML());
  };
  keys.current = { save, cancel: onCancel };

  return (
    <div data-draft="">
      <div className="overflow-hidden rounded-[10px] border border-accent bg-surface">
        <Toolbar editor={editor} />
        <EditorContent editor={editor} />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="h-[30px] rounded-[8px] border border-accent bg-accent px-2.5 text-[0.82rem] font-semibold text-white hover:brightness-110 disabled:opacity-60"
        >
          {t("card.save")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-[30px] rounded-[8px] border border-line bg-surface px-2.5 text-[0.82rem] font-semibold hover:bg-accent-soft"
        >
          {t("card.cancel")}
        </button>
        <small className="text-muted">{t("card.saveHint")}</small>
      </div>
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const [linking, setLinking] = useState(false);
  const run = (command: (chain: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) =>
    command(editor.chain().focus()).run();

  return (
    <>
      <div
        role="toolbar"
        aria-label={t("card.formatting")}
        className="flex flex-wrap items-center gap-0.5 border-b border-line bg-sunken px-1.5 py-[5px]"
      >
        <Tool label={t("card.bold")} onClick={() => run((c) => c.toggleBold())}>
          <b>B</b>
        </Tool>
        <Tool label={t("card.italic")} onClick={() => run((c) => c.toggleItalic())}>
          <i>I</i>
        </Tool>
        <Tool label={t("card.strike")} onClick={() => run((c) => c.toggleStrike())}>
          <s>S</s>
        </Tool>
        <Gap />
        <Tool label={t("card.heading")} onClick={() => run((c) => c.toggleHeading({ level: 3 }))}>
          H
        </Tool>
        <Tool label={t("card.quote")} onClick={() => run((c) => c.toggleBlockquote())}>
          “
        </Tool>
        <Gap />
        <Tool label={t("card.bulleted")} onClick={() => run((c) => c.toggleBulletList())}>
          <Icon name="list" className="size-4" />
        </Tool>
        <Tool label={t("card.numbered")} onClick={() => run((c) => c.toggleOrderedList())}>
          1.
        </Tool>
        <Gap />
        <Tool label={t("card.code")} onClick={() => run((c) => c.toggleCode())}>
          {"</>"}
        </Tool>
        <Tool label={t("card.link")} onClick={() => setLinking(true)}>
          <Icon name="link" className="size-4" />
        </Tool>
        <Tool label={t("card.clear")} onClick={() => run((c) => c.unsetAllMarks().clearNodes())}>
          Tx
        </Tool>
      </div>
      {linking && <LinkRow editor={editor} onDone={() => setLinking(false)} />}
    </>
  );
}

// Asks for the address of a link on the selected text, or of a new link.
function LinkRow({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const [address, setAddress] = useState("");
  const [wrong, setWrong] = useState(false);

  function apply() {
    const href = address.trim();
    if (!WEB.test(href)) {
      setWrong(true);
      return;
    }
    const chain = editor.chain().focus();
    if (editor.state.selection.empty) {
      chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] });
    } else {
      chain.extendMarkRange("link").setLink({ href });
    }
    chain.run();
    onDone();
  }

  return (
    <div className="border-b border-line p-1.5">
      <div className="flex items-center gap-1.5">
        <input
          autoFocus
          aria-label={t("card.linkAddress")}
          placeholder={t("card.linkPlaceholder")}
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            setWrong(false);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") {
              e.preventDefault();
              apply();
            }
          }}
          className="h-[30px] min-w-0 flex-1 rounded-md border border-line bg-surface px-2"
        />
        <button
          type="button"
          onClick={apply}
          className="h-[30px] rounded-[8px] border border-accent bg-accent px-2.5 text-[0.82rem] font-semibold text-white"
        >
          {t("card.linkApply")}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="h-[30px] rounded-[8px] border border-line bg-surface px-2.5 text-[0.82rem] font-semibold"
        >
          {t("card.cancel")}
        </button>
      </div>
      {wrong && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {t("card.linkWeb")}
        </p>
      )}
    </div>
  );
}

function Tool({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      // Keep the selection in the editor while the button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="grid h-[30px] min-w-[30px] place-items-center rounded-md px-1.5 text-[0.85rem] text-ink hover:bg-accent-soft"
    >
      {children}
    </button>
  );
}

function Gap() {
  return <span aria-hidden="true" className="mx-1 h-[18px] w-px bg-line" />;
}
