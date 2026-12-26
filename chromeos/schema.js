import { createStore } from "./store.js";

export function checkVersion(db) {
  const version = db.selectValue("PRAGMA user_version");
  if (version !== 0 && version !== 1)
    throw Error("Työtila vaatii uudemman sovellusversion.");
}

// The original release created the same tables without a version marker.
// Only commit the marker after schema creation and integrity checks succeed.
export function openStore(db) {
  checkVersion(db);
  db.exec("BEGIN IMMEDIATE");
  try {
    const dispatch = createStore(db);
    if (db.selectValue("PRAGMA quick_check") !== "ok")
      throw Error("Työtilan tarkistus epäonnistui.");
    db.exec("PRAGMA user_version=1; COMMIT");
    return dispatch;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
