import { workspaceSchema } from "./store.js";
// Version 2 portable snapshots. Keep this table list in lockstep with store.js.
const TABLES = {
  local_cache: ["key", "data"],
  drafts: ["key", "version", "data"],
  items: ["id", "title", "body", "next", "done_when", "source", "kind", "shared", "target", "previous", "status", "updated", "version", "due"],
  item_history: ["id", "version", "saved_at", "payload"],
  workspace_records: ["id", "version", "kind", "title", "body", "next", "done_when", "date", "customer", "person", "contact", "project", "task", "minutes", "match", "reason", "target", "source_id", "source_title", "source_version", "source_url", "updated", "refs"],
  workspace_progress: ["record_id", "status", "due", "question"],
  workspace_history: ["id", "version", "saved_at", "payload"],
  workspace_entities: ["kind", "name", "normalized"],
  workspace_links: ["record_id", "field", "entity_kind", "entity_name"],
  daily_state: ["date", "version", "data"],
  holidays: ["day"],
  user_settings: ["profile", "gitea_repo"],
};
const CREATE = workspaceSchema.replaceAll(" IF NOT EXISTS", "");
const EXPECTED_SQL = new Map(CREATE.split(";\n").map((sql) => {
  const m = /^CREATE TABLE (\w+)/.exec(sql);
  return [m[1], sql.replace(/;$/, "").replace(/\s+/g, " ").trim().toLowerCase()];
}));
const fail = (message) => { const e = new Error(`Invalid SQLite snapshot: ${message}`); e.status = 400; e.safe = true; throw e; };
function requireDb(db) {
  if (!db || typeof db.exec !== "function" || typeof db.selectObjects !== "function") throw new TypeError("SQLite WASM oo1 database required");
}
function schemaCheck(db, allowProbe = false) {
  const version = db.selectValue("PRAGMA user_version");
  if (version !== 2 && !(version === 1 && !allowProbe)) fail("unsupported schema version");
  if (db.selectValue("PRAGMA quick_check") !== "ok") fail("quick_check failed");
  if (db.selectValue("SELECT count(*) FROM sqlite_master WHERE type IN ('index','trigger','view') AND name NOT LIKE 'sqlite_%'") !== 0) fail("unexpected indexes, triggers, or views");
  const found = db.selectValues("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").filter((n) => !(allowProbe && n === "browser_probe")).sort();
  if (allowProbe && db.selectValue("SELECT count(*) FROM sqlite_master WHERE type='table' AND name='browser_probe'") === 1) {
    const probeSql = db.selectValue("SELECT sql FROM sqlite_master WHERE type='table' AND name='browser_probe'");
    if (String(probeSql).replace(/\s+/g, " ").replace(/, /g, ",").trim().toLowerCase() !== "create table browser_probe(id integer primary key,value text not null)") fail("unexpected browser_probe definition");
  }
  const expected = Object.keys(TABLES).filter(t => version === 2 || t !== "local_cache").sort();
  if (JSON.stringify(found) !== JSON.stringify(expected)) fail("unexpected table set");
  for (const [table, columns] of Object.entries(TABLES)) {
    if (!expected.includes(table)) continue;
    const info = db.selectObjects(`PRAGMA table_info(${table})`).map((r) => r.name);
    if (JSON.stringify(info) !== JSON.stringify(columns)) fail(`unexpected columns in ${table}`);
    const sql = db.selectValue("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", [table]);
    if (String(sql).replace(/\s+/g, " ").trim().toLowerCase() !== EXPECTED_SQL.get(table)) fail(`unexpected definition for ${table}`);
  }
}
function compareRows(source, target) {
  for (const table of Object.keys(TABLES)) {
    if (table === "local_cache" && source.selectValue("PRAGMA user_version") === 1) continue;
    const query = `SELECT * FROM ${table} ORDER BY rowid`;
    if (JSON.stringify(source.selectObjects(query)) !== JSON.stringify(target.selectObjects(query)))
      fail("data mismatch");
  }
}
function countsOf(db) {
  return Object.fromEntries(Object.keys(TABLES).map((t) => [t, t === "local_cache" && db.selectValue("PRAGMA user_version") === 1 ? 0 : db.selectValue(`SELECT count(*) FROM ${t}`)]));
}
function dbFrom(sqlite, bytes) {
  const db = new sqlite.oo1.DB(":memory:", "c");
  try {
    const wasm = sqlite.wasm;
    if (typeof wasm.allocFromTypedArray !== "function" || typeof sqlite.capi.sqlite3_deserialize !== "function") throw new Error("SQLite deserialize API unavailable");
    const p = wasm.allocFromTypedArray(bytes);
    const rc = sqlite.capi.sqlite3_deserialize(db.pointer, 0, p, bytes.byteLength, bytes.byteLength, 1 | 4);
    if (rc !== 0) throw new Error(`sqlite3_deserialize failed (${rc})`);
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON");
    return db;
  } catch (e) { db.close(); throw e; }
}
export function exportSnapshot(sqlite, db) {
  requireDb(db);
  if (!sqlite?.capi?.sqlite3_js_db_export || !sqlite?.oo1?.DB) throw new TypeError("SQLite WASM C API required");
  schemaCheck(db, true);
  const clean = new sqlite.oo1.DB(":memory:", "c");
  try {
    clean.exec(CREATE);
    clean.exec("BEGIN IMMEDIATE");
    try {
      for (const [table, cols] of Object.entries(TABLES)) {
        const names = cols.join(",");
        for (const row of db.selectObjects(`SELECT ${names} FROM ${table} ORDER BY rowid`)) clean.exec({sql:`INSERT INTO ${table}(${names}) VALUES(${cols.map(()=>"?").join(",")})`,bind:cols.map((c)=>row[c])});
      }
      clean.exec("PRAGMA user_version=2; COMMIT");
    } catch (e) { clean.exec("ROLLBACK"); throw e; }
    const counts = countsOf(clean);
    if (clean.selectValue("PRAGMA quick_check") !== "ok") throw new Error("Snapshot quick_check failed");
    const bytes = sqlite.capi.sqlite3_js_db_export(clean.pointer);
    const check = dbFrom(sqlite, bytes);
    try {
      schemaCheck(check);
      compareRows(db, check);
      if (JSON.stringify(countsOf(check)) !== JSON.stringify(counts)) throw new Error("Snapshot readback counts differ");
    } finally { check.close(); }
    return { bytes, counts };
  } finally { clean.close(); }
}
export function restoreSnapshot(sqlite, db, bytes) {
  requireDb(db);
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 100) fail("missing database bytes");
  const source = dbFrom(sqlite, bytes);
  try {
    schemaCheck(source);
    const counts = countsOf(source);
    for (const table of Object.keys(TABLES)) if (db.selectValue(`SELECT count(*) FROM ${table}`) !== 0) {
      const e = new Error("Restore target must be empty"); e.status = 409; e.safe = true; throw e;
    }
    schemaCheck(db, true);
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const [table, cols] of Object.entries(TABLES)) {
        if (table === "local_cache" && source.selectValue("PRAGMA user_version") === 1) continue;
        const names = cols.join(","), marks = cols.map(()=>"?").join(",");
        for (const row of source.selectObjects(`SELECT ${names} FROM ${table} ORDER BY rowid`)) db.exec({sql:`INSERT INTO ${table}(${names}) VALUES(${marks})`,bind:cols.map((c)=>row[c])});
      }
      db.exec("PRAGMA user_version=2");
      compareRows(source, db);
      const actual = countsOf(db);
      if (JSON.stringify(actual) !== JSON.stringify(counts)) throw new Error("Restored row counts differ");
      db.exec("COMMIT");
      return actual;
    } catch (e) {
      try { db.exec("ROLLBACK"); } catch {}
      throw e;
    }
  } finally { source.close(); }
}
