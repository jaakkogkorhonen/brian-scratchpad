const test = require("node:test");
const assert = require("node:assert/strict");
const { createGoogleWeb } = require("../chromeos/google-web.js");

function environment(routes, initial = {}) {
  const values = { ...initial };
  const calls = [];
  const fakeFetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    const route = routes.find((entry) => entry.match(String(url), options));
    if (!route) throw new Error(`unexpected fetch ${url}`);
    const result = await route.respond(String(url), options, calls);
    return { ok: result.status == null || result.status >= 200 && result.status < 300, status: result.status || 200,
      headers: { get: (name) => name.toLowerCase() === "content-type" ? "application/json" : null },
      json: async () => result.body };
  };
  global.google = { accounts: { oauth2: { initTokenClient(options) {
    return { requestAccessToken() { options.callback({ access_token: "fake-token", expires_in: 3600 }); } };
  } } } };
  global.document = { createElement: () => ({}), head: { append() {} } };
  global.location = { href: "http://localhost/" };
  const api = createGoogleWeb({ read: async (key) => values[key], put: async (key, value) => { values[key] = value; }, config: { clientId: "client.apps.googleusercontent.com", fetch: fakeFetch } });
  return { api, calls, values };
}
const user = { sub: "user-stable-id", email: "person@example.com", email_verified: true };
const idRoute = { match: (url) => url.endsWith("/oauth2/v3/userinfo"), respond: () => ({ body: user }) };

test("connect binds stable verified subject, not a mutable email", async () => {
  const h = environment([idRoute]);
  assert.deepEqual(await h.api.connect(), { account: user.sub });
  assert.equal(h.values["google-account"], user.sub);
  assert.equal(await h.api.identity(), user.sub);
});

test("Google account change is refused against persisted binding", async () => {
  const h = environment([idRoute], { "google-account": "another-user" });
  await assert.rejects(h.api.connect(), { status: 409 });
  await assert.rejects(h.api.identity(), { status: 409 });
});

test("calendar reads direct Calendar API and returns day and absence map", async () => {
  const h = environment([idRoute, { match: (url) => url.includes("/calendar/v3/calendars/primary/events"), respond: () => ({ body: { items: [
    { id: "mtg", summary: "Review", start: { dateTime: "2027-01-05T10:00:00Z" }, end: { dateTime: "2027-01-05T11:00:00Z" }, attendees: [{ email: "a@example.com" }] },
    { id: "ooo", summary: "Away", eventType: "outOfOffice", start: { date: "2027-01-05" }, end: { date: "2027-01-06" } },
  ] } }) }]);
  const result = await h.api.calendar("/api/calendar/refresh?date=2027-01-05", { method: "POST" });
  assert.equal(result.date, "2027-01-05");
  assert.equal(result.events[0].title, "Review");
  assert.deepEqual(result.nonworking, { "2027-01-05": true });
  const query = new URL(h.calls.find((call) => call.url.includes("/calendar/v3/")).url).searchParams;
  assert.equal(query.get("timeMin"), "2027-01-04T22:00:00.000Z");
});

test("holiday lookup returns public all-day holiday dates across the three-year window and paginates", async () => {
  let page = 0;
  const h = environment([idRoute, {
    match: (url) => url.includes("/calendar/v3/calendars/") && url.includes("/events?"),
    respond: (url) => {
      const parsed = new URL(url);
      assert.equal(decodeURIComponent(parsed.pathname.split("/calendars/")[1].split("/events")[0]), "en-gb.finnish#holiday@group.v.calendar.google.com");
      assert.equal(parsed.searchParams.get("timeMin"), "2026-01-01T00:00:00Z");
      assert.equal(parsed.searchParams.get("timeMax"), "2029-01-01T00:00:00Z");
      if (page++ === 0) return { body: { items: [
        { summary: "New Year's Day", description: "Public holiday", start: { date: "2027-01-01" }, end: { date: "2027-01-02" } },
        { summary: "Observance", description: "Observance", start: { date: "2027-02-05" }, end: { date: "2027-02-06" } },
        { summary: "Timed", description: "Public holiday", start: { dateTime: "2027-05-01T09:00:00Z" }, end: { dateTime: "2027-05-01T10:00:00Z" } },
      ], nextPageToken: "next" } };
      assert.equal(parsed.searchParams.get("pageToken"), "next");
      return { body: { items: [
        { summary: "Easter", description: "Public holiday", start: { date: "2027-03-26" }, end: { date: "2027-03-29" } },
        { summary: "Canceled", description: "Public holiday", status: "cancelled", start: { date: "2027-04-01" }, end: { date: "2027-04-02" } },
      ] } };
    },
  }]);
  const result = await h.api.holidays("2027-06-01");
  assert.deepEqual(result.days, ["2027-01-01", "2027-03-26", "2027-03-27", "2027-03-28"]);
  assert.equal(result.calendarId, "en-gb.finnish#holiday@group.v.calendar.google.com");
  assert.equal(result.from, "2026-01-01");
  assert.equal(result.to, "2029-01-01");
  assert.ok(Number.isFinite(Date.parse(result.verifiedAt)));
  assert.equal(page, 2);
});

test("holiday lookup accepts a supplied calendar ID and rejects invalid dates", async () => {
  const h = environment([idRoute, { match: (url) => url.includes("/calendar/v3/calendars/custom%40group.calendar.google.com/events?"), respond: () => ({ body: { items: [
    {description:"Public holiday",start:{date:"2028-01-01"},end:{date:"2028-01-02"}}
  ] } }) }]);
  const result = await h.api.holidays("2028-01-02", "custom@group.calendar.google.com");
  assert.equal(result.calendarId, "custom@group.calendar.google.com");
  assert.equal(result.from, "2027-01-01");
  assert.equal(result.to, "2030-01-01");
  await assert.rejects(h.api.holidays("2027-02-30"), { status: 400 });
});

test("unrecognised holiday labels cannot replace a verified three-year calendar", async () => {
  const h = environment([idRoute, {match: url => url.includes("/calendar/v3/"), respond: () => ({body:{items:[
    {description:"Observance",start:{date:"2027-12-31"},end:{date:"2028-01-01"}}
  ]}})}]);
  await assert.rejects(h.api.holidays("2027-01-06"), {status:502});
});

test("Docs publication checks source version and revision before write, then reads exact text back", async () => {
  let currentText = "Before\n";
  let version = "7";
  let rev = "rev-1";
  const doc = () => ({ revisionId: rev, body: { content: [{ startIndex: 1, endIndex: currentText.length + 1, paragraph: { elements: [{ startIndex: 1, endIndex: currentText.length + 1, textRun: { content: currentText } }] } }] } });
  const routes = [idRoute,
    { match: (url) => url.includes("/drive/v3/files/doc-1?"), respond: () => ({ body: { id: "doc-1", name: "Test", mimeType: "application/vnd.google-apps.document", version } }) },
    { match: (url) => url.includes("/documents/doc-1:batchUpdate"), respond: (_url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.writeControl.requiredRevisionId, "rev-1");
      currentText = "After\n"; rev = "rev-2"; version = "8";
      return { body: { writeControl: { requiredRevisionId: rev } } };
    } },
    { match: (url) => url.includes("/documents/doc-1"), respond: () => ({ body: doc() }) },
  ];
  const h = environment(routes);
  const result = await h.api.publish({ id: "doc-1", text: "After", version: "7", docsRevision: "rev-1", account: user.sub, revision: 3 });
  assert.equal(result.text, "After\n");
  assert.equal(result.receipt.base, "rev-1");
  assert.equal(result.receipt.revision, "rev-2");
  assert.equal(result.revision, 4);
  assert.equal(h.calls.filter((call) => call.url.includes(":batchUpdate")).length, 1);
});

test("publication rejects stale Docs revision before any write", async () => {
  const routes = [idRoute,
    { match: (url) => url.includes("/drive/v3/files/doc-1?"), respond: () => ({ body: { id: "doc-1", mimeType: "application/vnd.google-apps.document", version: "7" } }) },
    { match: (url) => url.includes("/documents/doc-1"), respond: () => ({ body: { revisionId: "rev-new", body: { content: [] } } }) },
  ];
  const h = environment(routes);
  await assert.rejects(h.api.publish({ id: "doc-1", text: "After", version: "7", docsRevision: "rev-old", account: user.sub }), { status: 409 });
  assert.equal(h.calls.some((call) => call.url.includes(":batchUpdate")), false);
});

test.after(() => { delete global.google; delete global.document; delete global.location; });
