import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const sendNotification = vi.fn();
vi.mock("web-push", () => ({ setVapidDetails: vi.fn(), sendNotification: (...args: unknown[]) => sendNotification(...args) }));

// Minimal in-memory stand-in for the Supabase admin client used by dispatchPendingPush.
type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
function query(table: string) {
  let rows = () => tables[table];
  let filters: ((r: Row) => boolean)[] = [];
  let update: Row | null = null;
  let del = false;
  const api = {
    select() { return api; },
    order() { return api; },
    limit() { return api; },
    eq(c: string, v: unknown) { filters.push((r) => r[c] === v); return api; },
    in(c: string, v: unknown[]) { filters.push((r) => v.includes(r[c])); return api; },
    update(u: Row) { update = u; return api; },
    delete() { del = true; return api; },
    then(res: (x: { data: Row[] }) => void) {
      const matched = rows().filter((r) => filters.every((f) => f(r)));
      if (update) matched.forEach((r) => Object.assign(r, update));
      if (del) tables[table] = tables[table].filter((r) => !matched.includes(r));
      res({ data: matched.map((r) => ({ ...r })) });
    },
  };
  void rows; void filters;
  return api;
}
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({ from: query }) }));

describe("push dispatch", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "pub";
    process.env.VAPID_PRIVATE_KEY = "priv";
    sendNotification.mockReset();
    tables.notifications = [
      { id: 1, user_id: "u1", title: "Nouveau RDV", body: "b", url: "/rdv/1", push_status: "pending" },
      { id: 2, user_id: "u2", title: "Message", body: "b", url: "/rdv/1", push_status: "pending" },
    ];
    tables.push_subscriptions = [
      { id: 10, user_id: "u1", endpoint: "https://push.example/ok", p256dh: "k", auth: "a" },
      { id: 11, user_id: "u1", endpoint: "https://push.example/gone", p256dh: "k", auth: "a" },
    ];
  });

  it("sends to every device, marks users without device as skipped, removes dead subscriptions, never sends twice", async () => {
    sendNotification.mockImplementation(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith("gone")) throw Object.assign(new Error("gone"), { statusCode: 410 });
    });
    const { dispatchPendingPush } = await import("@/lib/push");
    const res = await dispatchPendingPush();
    expect(res).toEqual({ sent: 1, skipped: 1 });
    expect(tables.notifications.map((n) => n.push_status)).toEqual(["sent", "skipped"]);
    expect(tables.push_subscriptions.map((s) => s.id)).toEqual([10]);

    sendNotification.mockClear();
    await dispatchPendingPush();
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
