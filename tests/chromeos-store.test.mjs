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
    assert.equal(db.selectValue("PRAGMA user_version"), 1);
    assert.deepEqual(updated("/api/drafts").body, [{ ...draft, version: 1 }]);
    db.exec("PRAGMA user_version=2");
    assert.throws(() => openStore(db), /uudemman/);
    assert.equal(db.selectValue("PRAGMA user_version"), 2);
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
