import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../chromeos/store.js";

function storeFixture() {
  const native = new DatabaseSync(":memory:");
  const db = {
    exec(arg) {
      if (typeof arg === "string") return native.exec(arg);
      return native.prepare(arg.sql).run(...(arg.bind || []));
    },
    selectObjects(sql, bind = []) {
      return native.prepare(sql).all(...bind);
    },
  };
  return { db, api: createStore(db), close: () => native.close() };
}

test("items and drafts persist locally with version checks", () => {
  const { api, close } = storeFixture();
  try {
    const item = {
      id: "",
      title: "Koe",
      body: "Tulos",
      next: "Jatka",
      doneWhen: "Valmis",
      source: "scratchpad",
      kind: "note",
      shared: "",
      target: "",
      previous: "",
      status: "open",
      updated: "",
      version: 0,
      due: "",
    };
    const saved = api("/api/save", {
      method: "POST",
      body: JSON.stringify(item),
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.version, 1);
    assert.equal(api("/api/state").body.items[0].title, "Koe");
    assert.equal(
      api("/api/save", {
        method: "POST",
        body: JSON.stringify({ ...item, id: saved.body.id, version: 0 }),
      }).status,
      409,
    );
    const draft = {
      key: "editor:scratchpad",
      version: 0,
      data: { text: "kesken" },
    };
    assert.deepEqual(
      api("/api/drafts", { method: "POST", body: JSON.stringify(draft) }).body,
      { version: 1 },
    );
    assert.equal(api("/api/drafts").body[0].data.text, "kesken");
    assert.equal(
      api("/api/drafts", { method: "POST", body: JSON.stringify(draft) })
        .status,
      409,
    );
  } finally {
    close();
  }
});

test("workspace, daily state and settings survive read after write", () => {
  const { api, close } = storeFixture();
  try {
    const record = {
      id: "",
      version: 0,
      kind: "hours",
      title: "Tarkistus",
      body: "",
      next: "",
      doneWhen: "",
      date: "2026-12-25",
      customer: "",
      person: "",
      contact: "",
      project: "",
      task: "",
      minutes: 30,
      match: "",
      reason: "",
      target: "",
      sourceId: "",
      sourceTitle: "",
      sourceVersion: 0,
      sourceUrl: "",
      refs: [],
    };
    const saved = api("/api/workspace", {
      method: "POST",
      body: JSON.stringify(record),
    });
    assert.equal(saved.status, 200);
    assert.equal(api("/api/workspace").body[0].minutes, 30);
    const daily = {
      date: "2026-12-25",
      version: 0,
      data: { morning: { selected: ["a"] } },
    };
    assert.equal(
      api("/api/daily?date=2026-12-25", {
        method: "POST",
        body: JSON.stringify(daily),
      }).body.version,
      1,
    );
    assert.deepEqual(api("/api/daily?date=2026-12-25").body.data, daily.data);
    assert.equal(
      api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          giteaRepo: "https://git.example/me/scratchpad-drive.git",
        }),
      }).status,
      501,
    );
  } finally {
    close();
  }
});

test("unknown operations return explicit unsupported status", () => {
  const { api, close } = storeFixture();
  try {
    assert.equal(api("/api/google/sync").status, 501);
  } finally {
    close();
  }
});

test("pivot form UUID survives autosave and clearing, control characters fail", () => {
  const { api, close } = storeFixture();
  try {
    const key = "workspace:form:01234567-89ab-4cde-8fed-0123456789ab";
    const save = (key, version, data) => api("/api/drafts", {
      method: "POST",
      body: JSON.stringify({ key, version, data }),
    });
    const data = { record: { kind: "task" }, mode: "edit" };
    assert.equal(save(key, 0, data).status, 200);
    assert.deepEqual(api("/api/drafts").body[0].data, data);
    assert.equal(save(key, 1, null).status, 200);
    assert.equal(save(key + "\nX", 0, data).status, 400);
  } finally {
    close();
  }
});

test("colleague waiting answers, promise status and linked work persist locally", () => {
  const { api, close } = storeFixture();
  try {
    const waiting = {
      id: "", title: "a@example.com · Odotan vastausta", body: "Vahvista määrä", next: "Odota vastausta",
      doneWhen: "", source: "catchup", kind: "waiting", shared: "", target: "a@example.com",
      previous: "", status: "open", updated: "", version: 0, due: "2026-12-28",
      answer: "", asked: "", depends: ["task-1"],
    };
    const saved = api("/api/save", { method: "POST", body: JSON.stringify(waiting) });
    assert.equal(saved.status, 200);
    assert.deepEqual(api("/api/state").body.items[0].depends, ["task-1"]);
    api("/local/cache/calendar:2026-12-28", { method: "POST", body: JSON.stringify({
      date: "2026-12-28", verifiedAt: "2026-12-25T10:00:00Z", events: [{
        id: "evt", title: "Suunnittelu", attendees: [{ email: "a@example.com", name: "A" }, { email: "b@example.com", name: "B" }],
      }],
    }) });
    const agenda = api("/api/calendar?date=2026-12-28").body.events[0];
    assert.deepEqual(agenda.attendees[0].topics, [{ kind: "waiting", body: "Vahvista määrä", due: "2026-12-28" }]);
    assert.deepEqual(agenda.attendees[1].topics, []);
    const answered = { ...saved.body, answer: "Määrä vahvistettu", status: "done" };
    const update = api("/api/save", { method: "POST", body: JSON.stringify(answered) });
    assert.equal(update.status, 200);
    assert.equal(update.body.answer, "Määrä vahvistettu");
    assert.ok(update.body.asked);
    assert.equal(update.body.status, "done");
    const promise = { ...waiting, id: "", version: 0, kind: "mine", title: "Lähetä yhteenveto", body: "Lähetän yhteenvedon", depends: [], answer: "", asked: "", status: "open" };
    assert.equal(api("/api/save", { method: "POST", body: JSON.stringify(promise) }).status, 200);
    assert.equal(api("/api/state").body.items.some(item => item.kind === "mine"), true);
  } finally { close(); }
});

import { openStore } from "../chromeos/schema.js";

test("upgrade preserves a draft, rolls back failures and refuses future schemas", () => {
  const native = new DatabaseSync(":memory:");
  const db = {
    exec(arg) {
      if (typeof arg === "string") return native.exec(arg);
      return native.prepare(arg.sql).run(...(arg.bind || []));
    },
    selectObjects(sql, bind = []) { return native.prepare(sql).all(...bind); },
    selectValue(sql) { return Object.values(native.prepare(sql).get())[0]; },
  };
  try {
    const api = createStore(db);
    const draft = { key: "editor:scratchpad", version: 0, data: { title: "Kesken" } };
    api("/api/drafts", { method:"POST", body:JSON.stringify(draft) });
    assert.equal(db.selectValue("PRAGMA user_version"), 0);
    assert.throws(() => openStore({ ...db, selectValue: sql =>
      sql.includes("quick_check") ? "error" : db.selectValue(sql) }));
    assert.equal(db.selectValue("PRAGMA user_version"), 0);
    const updated = openStore(db);
    assert.equal(db.selectValue("PRAGMA user_version"), 2);
    assert.deepEqual(updated("/api/drafts").body, [{ ...draft, version: 1 }]);
    db.exec("PRAGMA user_version=3");
    assert.throws(() => openStore(db), /uudemman/);
    assert.equal(db.selectValue("PRAGMA user_version"), 3);
  } finally { native.close(); }
});

test("Only earlier reviews contribute active minutes", () => {
  const { api, close } = storeFixture();
  try {
    const observations = { task: { group: "review", actual: 25 } };
    const data = { evening: { observations, checks: {} } };
    const date = "2020-01-02";
    api("/api/daily?date=" + date, {
      method: "POST",
      body: JSON.stringify({ date, version: 0, data }),
    });
    assert.deepEqual(api("/api/observations?before=" + date).body, []);
    assert.deepEqual(api("/api/observations?before=2020-01-03").body, [observations]);
  } finally { close(); }
});

test("day plan saves via UI POST and skips known absences and holidays offline", () => {
  const {api,close}=storeFixture();
  try {
    const post=(path,value)=>api(path,{method:"POST",body:JSON.stringify(value)});
    post("/local/cache/nonworking",{"2027-01-05":true,"2027-01-06":true});
    assert.equal(api("/api/workday?date=2027-01-05").body.date,"2027-01-07");
    const plan={date:"2027-01-07",version:0,data:{morning:{selected:[]}}};
    assert.equal(post("/api/daily",plan).status,200);
    assert.deepEqual(api("/api/daily?date=2027-01-07").body.data,plan.data);
    assert.equal(post("/api/daily",plan).status,409);
  } finally {close();}
});

test("Meeting and correction drafts survive reopening the local store independently", () => {
  const {db,api,close}=storeFixture();
  try {
    const drafts = {meeting:{private:"oma",shared:"sovittu"},correction:{"corr-source":"viite"}};
    for (const [key,data] of Object.entries(drafts)) {
      const result=api("/api/drafts",{method:"POST",body:JSON.stringify({key,data,version:0})});
      assert.equal(result.status,200);
    }
    const reopened=createStore(db);
    const rows=reopened("/api/drafts").body;
    assert.deepEqual(Object.fromEntries(rows.map(row=>[row.key,row.data])),drafts);
  } finally { close(); }
});

test("fresh profile skips an absence ending on Epiphany and movable holidays", () => {
  const {api,close}=storeFixture();
  try {
    api('/local/cache/nonworking',{method:'POST',body:JSON.stringify({'2027-01-05':true})});
    for (const [from,to] of [['2027-01-05','2027-01-07'],['2027-03-26','2027-03-30'],['2027-06-25','2027-06-28']])
      assert.equal(api('/api/workday?date='+from).body.date,to);
  } finally { close(); }
});
