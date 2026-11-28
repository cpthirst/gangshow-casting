import { describe, expect, it } from "vitest";
import { dayOf, todayInUk } from "./dates.ts";

describe("dates", () => {
  it("say a time or a day as its UK date", () => {
    expect(dayOf("2026-10-24T18:01:00Z")).toBe("24 October 2026");
    expect(dayOf("2026-11-03")).toBe("3 November 2026");
  });

  it("give today as the UK's day, which is tomorrow's after midnight in summer", () => {
    expect(todayInUk(new Date("2026-11-28T21:00:00Z"))).toBe("2026-11-28");
    expect(todayInUk(new Date("2026-07-01T23:30:00Z"))).toBe("2026-07-02");
  });
});
