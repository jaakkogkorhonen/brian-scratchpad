import { createStore } from "./store.js";

export function checkVersion(db) {
  const version = db.selectValue("PRAGMA user_version");
  if (version !== 0 && version !== 1 && version !== 2)
    throw Error("Työtila vaatii uudemman sovellusversion.");
}

// Version 2 adds local_cache to both the unversioned and v1 layouts.
// Only commit the marker after schema creation and integrity checks succeed.
export function openStore(db) {
  checkVersion(db);
  db.exec("BEGIN IMMEDIATE");
  try {
    const dispatch = createStore(db);
    if (db.selectValue("PRAGMA quick_check") !== "ok")
      throw Error("Työtilan tarkistus epäonnistui.");
    db.exec("PRAGMA user_version=2; COMMIT");
    return dispatch;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
