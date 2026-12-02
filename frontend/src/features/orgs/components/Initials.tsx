/** One of the prototype's five avatar tones, picked from the name the same way
 * (tone() in design/tazko-prototype.html), so a person keeps their colour.
 * The name is NFC first: the same Vietnamese name can arrive composed or not. */
function tone(name: string): string {
  const text = name.normalize("NFC");
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return `c${hash % 5}`;
}

/** First letters of the first and last words, as the prototype writes them. */
function letters(name: string): string {
  const words = name.normalize("NFC").trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? "?";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

const SIZES = {
  sm: "size-6 rounded-full text-[0.62rem]",
  md: "size-7 rounded-full text-[0.7rem]",
  card: "size-[30px] rounded-full text-[0.75rem]",
  lg: "size-8 rounded-md text-xs",
  xl: "size-11 rounded-lg text-base",
} as const;

/** The initials badge the prototype uses for people (round: sm on card tiles,
 * card in the card dialog), companies and projects (square: lg and xl).
 * `tone` sets the colour (a project's chosen one); otherwise the name picks
 * it. Tone classes `tone-c0`..`tone-c4` are in index.css. */
export function Initials({
  name,
  size = "md",
  tone: chosen,
}: {
  name: string;
  size?: keyof typeof SIZES;
  tone?: string;
}) {
  const toneName = chosen ?? tone(name);
  return (
    <span
      aria-hidden="true"
      data-tone={toneName}
      className={`tone-${toneName} grid shrink-0 place-items-center font-bold ${SIZES[size]}`}
    >
      {letters(name)}
    </span>
  );
}
