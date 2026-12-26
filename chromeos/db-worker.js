import initSQLite from "./vendor/index.mjs";
import { checkVersion, openStore } from "./schema.js";
import { exportSnapshot, restoreSnapshot } from "./snapshot.js";

async function openWorkspace(lock) {
  if (!lock) {
    postMessage({ type: "locked" });
    // Queue for takeover. The browser releases the lock even after a crash.
    return navigator.locks.request("scratchpad-opfs-v1", openWorkspace);
  }
  const sqlite = await initSQLite();
  const pool = await sqlite.installOpfsSAHPoolVfs({
    directory: ".scratchpad-v1",
    initialCapacity: 6,
    preserveOnInitFailure: true,
  });
  const db = new pool.OpfsSAHPoolDb("/scratchpad.db", "c");
  checkVersion(db);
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
  const dispatch = openStore(reopened);
  self.onmessage = ({ data: { id, path, options } }) => {
    try {
      if (path === "export" || path === "restore") {
        const body = path === "export"
          ? exportSnapshot(sqlite, reopened)
          : restoreSnapshot(sqlite, reopened, options.body);
        postMessage({ id, status: 200, body });
        return;
      }
      const result = dispatch(path, options);
      postMessage({ id, ...result });
    } catch (error) {
      postMessage({
        id,
        status: error.status || 500,
        body: {
          message: path === "restore"
            ? error.status === 409
              ? "Työtila sisältää jo tietoja. Avaa varmistus tyhjässä Chrome-profiilissa."
              : "Palautus epäonnistui. Tarkista tiedosto, sovellusversio ja vapaa levytila."
            : error.status ? error.message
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
