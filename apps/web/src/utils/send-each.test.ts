import { describe, expect, it } from "vitest";
import { sendEach } from "./send-each.ts";

describe("sendEach", () => {
  it("sorts each item by its answer: done, gone since the page loaded, or failed", async () => {
    const answers: Record<string, number | Error> = {
      a: 204,
      b: 404,
      c: 500,
      d: new TypeError("offline"),
      e: 200,
    };

    const sent = await sendEach(["a", "b", "c", "d", "e"], async (item) => {
      const answer = answers[item];
      if (answer instanceof Error) throw answer;
      return new Response(null, { status: answer ?? 500 });
    });

    expect(sent).toEqual({ done: ["a", "e"], gone: ["b"], failed: ["c", "d"] });
  });

  it("has no more than six requests waiting at once", async () => {
    let waiting = 0;
    let most = 0;
    const items = Array.from({ length: 20 }, (_, i) => i);

    const sent = await sendEach(items, async () => {
      most = Math.max(most, ++waiting);
      await new Promise((resolve) => setTimeout(resolve, 1));
      waiting--;
      return new Response(null, { status: 204 });
    });

    expect(most).toBe(6);
    expect(sent.done).toEqual(items);
  });
});
