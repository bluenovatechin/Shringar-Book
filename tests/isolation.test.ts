import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { neon } from "@neondatabase/serverless";

/**
 * DATA ISOLATION — one artist must never see or change another artist's data.
 *
 * Runs against a running app (default http://localhost:3000). Creates two
 * throw-away artists, probes every main API with the wrong account, then
 * deletes them.   Run:  npm run test:api   (with `npm run dev` running)
 */
const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";
try { process.loadEnvFile(".env.local"); } catch { /* env may come from the shell */ }
const TAG = `zzt${Date.now().toString(36)}`;

async function call(method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

async function register(n: string, phone: string) {
  const r = await call("POST", "/api/auth/register", undefined, {
    fullName: `Isolation Test ${n}`, email: `${TAG}.${n}@example.com`, phone, username: `${TAG}${n}`, password: "secret123",
  });
  expect(r.status, JSON.stringify(r.data)).toBe(201);
  return r.data.token as string;
}

let A = "", B = "";
const a: Record<string, string> = {};

beforeAll(async () => {
  const p = String(Date.now()).slice(-8);
  A = await register("a", `55${p}`);
  B = await register("b", `56${p}`);

  a.service = (await call("POST", "/api/services", A, { name: "Secret Bridal", price: 25000, isCustom: true })).data.service.id;
  const bk = await call("POST", "/api/bookings", A, { clientName: "Private Client", clientPhone: `57${p}`, occasion: "Wedding", budget: 90000 });
  a.booking = bk.data.booking.id;
  a.client = bk.data.booking.clientId;
  a.event = (await call("POST", "/api/events", A, { bookingId: a.booking, titlePrefix: "Wedding", dates: ["2030-01-10"] })).data.events[0].id;
  a.record = (await call("POST", "/api/service-records", A, { eventId: a.event, rows: [{ participant: "Bride", serviceName: "Secret Bridal", actualAmount: 25000 }] })).data.records?.[0]?.id ?? "";
  a.quote = (await call("POST", "/api/quotations", A, { bookingId: a.booking, items: [{ serviceName: "Secret Bridal", unitPrice: 25000, quantity: 1 }] })).data.quotation.id;
  a.invoice = (await call("POST", "/api/invoices", A, { bookingId: a.booking, items: [{ serviceName: "Secret Bridal", unitPrice: 25000 }] })).data.invoice.id;
});

afterAll(async () => {
  if (!process.env.DATABASE_URL) return;
  const sql = neon(process.env.DATABASE_URL);
  await sql`DELETE FROM "User" WHERE email LIKE ${`${TAG}.%@example.com`}`;
});

describe("artist B cannot see artist A's data", () => {
  it("lists come back without A's items", async () => {
    const [bookings, clients, services, invoices] = await Promise.all([
      call("GET", "/api/bookings", B), call("GET", "/api/clients", B), call("GET", "/api/services", B), call("GET", "/api/invoices", B),
    ]);
    expect(bookings.data.bookings.map((x: { id: string }) => x.id)).not.toContain(a.booking);
    expect(clients.data.clients.map((x: { id: string }) => x.id)).not.toContain(a.client);
    expect(services.data.services.map((x: { id: string }) => x.id)).not.toContain(a.service);
    expect(invoices.data.invoices.map((x: { id: string }) => x.id)).not.toContain(a.invoice);
  });

  it("A's booking people can't be read", async () => {
    expect((await call("GET", `/api/service-records?bookingId=${a.booking}`, B)).status).toBe(404);
  });

  it("A's records can't be changed or deleted", async () => {
    const results = await Promise.all([
      call("PATCH", "/api/bookings", B, { bookingId: a.booking, budget: 1 }),
      call("PATCH", "/api/bookings", B, { bookingId: a.booking, status: "CANCELLED" }),
      call("DELETE", "/api/bookings", B, { bookingId: a.booking }),
      call("PATCH", "/api/clients", B, { clientId: a.client, name: "Hacked" }),
      call("DELETE", "/api/clients", B, { clientId: a.client }),
      call("POST", "/api/events", B, { bookingId: a.booking, titlePrefix: "Fake", dates: ["2030-01-11"] }),
      call("PATCH", "/api/events", B, { eventId: a.event, title: "Hacked" }),
      call("DELETE", "/api/events", B, { eventId: a.event }),
      call("POST", "/api/service-records", B, { eventId: a.event, rows: [{ participant: "Intruder" }] }),
      call("POST", "/api/quotations", B, { bookingId: a.booking, items: [{ serviceName: "x", unitPrice: 1, quantity: 1 }] }),
      call("POST", "/api/invoices", B, { bookingId: a.booking, items: [{ serviceName: "x", unitPrice: 1 }] }),
      call("PATCH", "/api/services", B, { serviceId: a.service, price: 1 }),
    ]);
    for (const r of results) expect([400, 403, 404]).toContain(r.status);
    if (a.record) {
      expect([403, 404]).toContain((await call("PATCH", "/api/service-records", B, { recordId: a.record, action: "APPROVE" })).status);
      expect([403, 404]).toContain((await call("DELETE", "/api/service-records", B, { recordId: a.record })).status);
    }
    await call("DELETE", `/api/services?id=${a.service}`, B);
  });

  it("…and A's data is untouched afterwards", async () => {
    const bk = (await call("GET", "/api/bookings", A)).data.bookings.find((x: { id: string }) => x.id === a.booking);
    expect(bk).toBeTruthy();
    expect(bk.budget).toBe(90000);
    expect(bk.status).not.toBe("CANCELLED");
    expect(bk.events.map((e: { id: string; title: string }) => e.title)).toEqual(["Wedding"]);
    const people = (await call("GET", `/api/service-records?bookingId=${a.booking}`, A)).data.records;
    expect(people.map((r: { participant: string }) => r.participant)).toEqual(["Bride"]);
    const svc = (await call("GET", "/api/services", A)).data.services.find((s: { id: string }) => s.id === a.service);
    expect(svc?.price).toBe(25000);
    const client = (await call("GET", "/api/clients", A)).data.clients.find((c: { id: string }) => c.id === a.client);
    expect(client?.name).toBe("Private Client");
  });

  it("no login → refused", async () => {
    for (const path of ["/api/bookings", "/api/clients", "/api/services", "/api/invoices", "/api/notifications"]) {
      expect((await call("GET", path)).status).toBe(401);
    }
  });
});
