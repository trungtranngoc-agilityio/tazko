import { describe, expect, it } from "vitest";
import { dueFromInputs, dueInputs, dueLabel, dueState } from "./due";

// Local times, so the tests hold in any time zone the machine runs in.
const at = (local: string) => new Date(local).toISOString();
const NOW = new Date("2026-12-02T10:00:00");

describe("due dates", () => {
  it("a due date and time typed in the popup become one moment in UTC", () => {
    expect(dueFromInputs("2026-12-05", "15:30")).toBe(at("2026-12-05T15:30:00"));
  });

  it("no time typed means noon", () => {
    expect(dueFromInputs("2026-12-05", "")).toBe(at("2026-12-05T12:00:00"));
  });

  it("no date typed means no due date", () => {
    expect(dueFromInputs("", "15:30")).toBeNull();
  });

  it("a year the server does not keep, or no real date, means no due date", () => {
    expect(dueFromInputs("20000-01-01", "12:00")).toBeNull();
    expect(dueFromInputs("1969-12-31", "12:00")).toBeNull();
    expect(dueFromInputs("9999-01-01", "12:00")).toBeNull();
    expect(dueFromInputs("2026-02-30", "12:00")).toBeNull();
    expect(dueFromInputs("9998-12-31", "12:00")).toBe(at("9998-12-31T12:00:00"));
  });

  it("a saved due date fills the popup in local time, and noon when there is none", () => {
    expect(dueInputs(at("2026-12-05T08:05:00"))).toEqual({ date: "2026-12-05", time: "08:05" });
    expect(dueInputs(null)).toEqual({ date: "", time: "12:00" });
  });

  it("a due date reads as month, day and time", () => {
    expect(dueLabel(at("2026-12-05T15:30:00"))).toBe("Dec 5, 3:30 PM");
  });

  it("a card is overdue, due soon, complete or none of these", () => {
    expect(dueState(at("2026-12-02T09:59:00"), false, NOW)).toBe("overdue");
    expect(dueState(at("2026-12-03T09:59:00"), false, NOW)).toBe("soon");
    expect(dueState(at("2026-12-03T10:01:00"), false, NOW)).toBe("later");
    expect(dueState(at("2026-12-01T09:00:00"), true, NOW)).toBe("complete");
  });
});
