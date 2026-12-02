/** Whether a key pressed in `target` belongs to a field the person types in,
 * so a shortcut such as Escape must leave it to that field. */
export function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
    target.closest('[contenteditable="true"]') !== null
  );
}
