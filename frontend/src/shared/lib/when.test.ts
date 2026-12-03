import { describe, expect, it } from "vitest";
import { ago } from "./when";

const NOW = new Date("2026-12-03T12:00:00.000Z");
const before = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;

describe("ago", () => {
  it("says just now, then minutes, hours and days as the prototype does", () => {
    expect(ago(before(20_000), NOW)).toBe("Just now");
    expect(ago(before(12 * MIN), NOW)).toBe("12 min ago");
    expect(ago(before(3 * 60 * MIN), NOW)).toBe("3 h ago");
    expect(ago(before(50 * 60 * MIN), NOW)).toBe("2 d ago");
  });

  it("a moment a little ahead of the browser's clock is just now", () => {
    expect(ago(before(-5 * MIN), NOW)).toBe("Just now");
  });
});
