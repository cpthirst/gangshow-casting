// A few at a time, so ticking a whole store never floods the API into refusing some.
const AT_ONCE = 6;

/**
 * Sends one request for each item, a few at a time, as a change to many images does, and sorts
 * the items by their answers: done; gone, deleted since the page loaded (404); or failed, with
 * any other answer or none.
 */
export async function sendEach<Item>(
  items: readonly Item[],
  send: (item: Item) => Promise<Response>,
) {
  const statuses: (number | undefined)[] = [];
  let next = 0;
  const worker = async () => {
    for (let at = next++; at < items.length; at = next++) {
      const item = items[at];
      if (item === undefined) continue;
      statuses[at] = await send(item).then(
        ({ status }) => status,
        () => undefined,
      );
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, worker));
  const outcome = (status: number | undefined) =>
    status === 404
      ? "gone"
      : status !== undefined && status >= 200 && status < 300
        ? "done"
        : "failed";
  const sorted: Record<"done" | "gone" | "failed", Item[]> = { done: [], gone: [], failed: [] };
  items.forEach((item, at) => {
    sorted[outcome(statuses[at])].push(item);
  });
  return sorted;
}
