import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import initSQLite from "../chromeos/vendor/index.mjs";
import { createStore } from "../chromeos/store.js";
import { exportSnapshot, restoreSnapshot } from "../chromeos/snapshot.js";

let sqlitePromise;
async function sqlite() {
  if (!sqlitePromise) {
    const bytes = await readFile(new URL("../chromeos/vendor/sqlite3.wasm", import.meta.url));
    sqlitePromise = initSQLite({
      instantiateWasm(imports, receiveInstance) {
        WebAssembly.instantiate(bytes, imports).then(({ instance }) => receiveInstance(instance));
        return {};
      },
    });
  }
  return sqlitePromise;
}
function dbFixture(s) {
  const db = new s.oo1.DB(":memory:", "c");
  createStore(db);
  db.exec("PRAGMA user_version=2");
  return db;
}

test("SQLite Wasm snapshot excludes browser_probe and restores exact application rows", async () => {
  const s = await sqlite(), source = dbFixture(s), target = dbFixture(s);
  try {
    source.exec({ sql: "INSERT INTO drafts VALUES(?,?,?)", bind: ["editor:test", 1, JSON.stringify({ text: "muistiinpano" })] });
    source.exec({ sql: "INSERT INTO holidays VALUES(?)", bind: ["2026-12-26"] });
    source.exec("CREATE TABLE browser_probe(id INTEGER PRIMARY KEY,value TEXT NOT NULL)");
    source.exec("INSERT INTO browser_probe VALUES(1,'must not export')");
    target.exec("CREATE TABLE browser_probe(id INTEGER PRIMARY KEY,value TEXT NOT NULL)");
    const snapshot = exportSnapshot(s, source);
    assert.deepEqual(snapshot.counts.drafts, 1);
    assert.equal(snapshot.counts.holidays, 1);
    assert.equal(new TextDecoder().decode(snapshot.bytes).includes("must not export"), false);
    assert.deepEqual(restoreSnapshot(s, target, snapshot.bytes), snapshot.counts);
    assert.equal(target.selectValue("SELECT data FROM drafts WHERE key=?", ["editor:test"]), '{"text":"muistiinpano"}');
    assert.equal(target.selectValue("SELECT count(*) FROM holidays"), 1);
    assert.equal(target.selectValue("PRAGMA user_version"), 2);
    for (const table of Object.keys(snapshot.counts)) {
      assert.deepEqual(
        target.selectObjects(`SELECT * FROM ${table} ORDER BY rowid`),
        source.selectObjects(`SELECT * FROM ${table} ORDER BY rowid`),
        table,
      );
    }
  } finally { source.close(); target.close(); }
});

test("snapshot rejects nonempty destinations and tampered schema", async () => {
  const s = await sqlite(), source = dbFixture(s), target = dbFixture(s);
  try {
    const snapshot = exportSnapshot(s, source);
    target.exec("INSERT INTO holidays VALUES('2026-12-26')");
    assert.throws(() => restoreSnapshot(s, target, snapshot.bytes), /empty/);
    assert.throws(() => restoreSnapshot(s, dbFixture(s), new Uint8Array([1, 2, 3])), /snapshot/i);
  } finally { source.close(); target.close(); }
});

test("foreign schema, corrupt file and mid-restore failure leave the target empty", async () => {
  const s = await sqlite(), source = dbFixture(s), target = dbFixture(s);
  try {
    source.exec("INSERT INTO holidays VALUES('2026-12-26'),('2026-12-27')");
    const { bytes } = exportSnapshot(s, source);
    source.exec("CREATE VIEW unexpected AS SELECT * FROM holidays");
    assert.throws(() => restoreSnapshot(s, target, s.capi.sqlite3_js_db_export(source.pointer)));
    source.exec("DROP VIEW unexpected; PRAGMA user_version=9");
    assert.throws(() => restoreSnapshot(s, target, s.capi.sqlite3_js_db_export(source.pointer)));
    const damaged = bytes.slice();
    damaged[0] = 0;
    assert.throws(() => restoreSnapshot(s, target, damaged));
    let writes = 0;
    const interrupted = new Proxy(target, {
      get(db, key) {
        if (key === "exec") return (arg) => {
          if (arg.sql?.startsWith("INSERT INTO holidays") && ++writes === 2)
            throw Error("interrupted");
          return db.exec(arg);
        };
        const value = db[key];
        return typeof value === "function" ? value.bind(db) : value;
      },
    });
    assert.throws(() => restoreSnapshot(s, interrupted, bytes), /interrupted/);
    assert.equal(target.selectValue("SELECT count(*) FROM holidays"), 0);
    assert.equal(target.selectValue("PRAGMA quick_check"), "ok");
  } finally { source.close(); target.close(); }
});

test("version 1 restores into the day workspace without cached connections", async () => {
  const s = await sqlite(), source = dbFixture(s), target = dbFixture(s);
  try {
    source.exec("DROP TABLE local_cache; PRAGMA user_version=1; INSERT INTO holidays VALUES('2027-01-06')");
    restoreSnapshot(s, target, s.capi.sqlite3_js_db_export(source.pointer));
    assert.equal(target.selectValue("SELECT count(*) FROM holidays"), 1);
    assert.equal(target.selectValue("SELECT count(*) FROM local_cache"), 0);
  } finally { source.close(); target.close(); }
});
