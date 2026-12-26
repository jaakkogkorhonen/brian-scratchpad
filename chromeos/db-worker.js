import initSQLite from "./vendor/index.mjs";
import { createStore } from "./store.js";

async function openWorkspace(lock) {
  if (!lock) {
    postMessage({ type: "locked" });
    return;
  }
  const sqlite = await initSQLite();
  const pool = await sqlite.installOpfsSAHPoolVfs({
    directory: ".scratchpad-v1",
    initialCapacity: 6,
    preserveOnInitFailure: true,
  });
  const db = new pool.OpfsSAHPoolDb("/scratchpad.db", "c");
  db.exec(
    "PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;",
  );
  if (
    db.selectValue("PRAGMA journal_mode") !== "delete" ||
    db.selectValue("PRAGMA synchronous") !== 2 ||
    db.selectValue("PRAGMA quick_check") !== "ok"
  )
    throw Error("SQLite integrity");
  // Read a committed value after closing the connection, before advertising readiness.
  const marker = crypto.randomUUID();
  db.exec(
    "CREATE TABLE IF NOT EXISTS browser_probe(id INTEGER PRIMARY KEY, value TEXT NOT NULL)",
  );
  db.exec({
    sql: "INSERT OR REPLACE INTO browser_probe VALUES(1,?)",
    bind: [marker],
  });
  db.close();
  const reopened = new pool.OpfsSAHPoolDb("/scratchpad.db", "w");
  reopened.exec(
    "PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;",
  );
  if (
    reopened.selectValue("SELECT value FROM browser_probe WHERE id=1") !==
    marker
  )
    throw Error("SQLite readback");
  const dispatch = createStore(reopened);
  self.onmessage = ({ data: { id, path, options } }) => {
    try {
      const result = dispatch(path, options);
      postMessage({ id, ...result });
    } catch (error) {
      postMessage({
        id,
        status: error.status || 500,
        body: {
          message: error.status
            ? error.message
            : "Paikallinen käsittely epäonnistui. Säilytä teksti ja tarkista vapaa levytila.",
        },
      });
    }
  };
  postMessage({ type: "ready" });
  // The worker lifetime owns both the Web Lock and the synchronous file handles.
  await new Promise(() => {});
}
navigator.locks
  .request("scratchpad-opfs-v1", { ifAvailable: true }, openWorkspace)
  .catch(() => postMessage({ type: "failed" }));
