(() => {
  "use strict";
  const global = typeof window !== "undefined" ? window : globalThis;

  // Drive metadata, cached source text, local drafts and verified publication
  // receipts share one small OPFS SQLite JSON value. No request is made until
  // the user refreshes Drive or asks to view the Gitea archive.
  const CACHE_PATH = "/local/cache/drive-documents";
  const REMOTE_ACTIONS = new Set([
    "refresh", "fetch", "save", "publish", "rebase", "read", "list", "open",
  ]);
  const empty = () => ({ files: [], updated: "", documents: {} });
  const mergeFiles = (cached, incoming) => {
    const oldById = new Map((cached || []).map((file) => [file.id, file]));
    for (const file of incoming || []) oldById.set(file.id,{ ...(oldById.get(file.id) || {}), ...file });
    return [...oldById.values()];
  };
  const statusError = (error) => {
    if (error?.status) return error;
    const wrapped = new Error(error?.message || "Drive-toiminto epäonnistui.");
    wrapped.status = 502;
    return wrapped;
  };
  const parse = (options) => {
    if (!options?.body) return {};
    if (typeof options.body === "object") return options.body;
    try { return JSON.parse(options.body); }
    catch { throw Object.assign(new Error("Virheellinen Drive-pyyntö."), { status: 400 }); }
  };
  const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

  async function cacheRead() {
    const value = await global.scratchpadLocal.api(CACHE_PATH, { method: "GET" });
    return value && typeof value === "object" ? value : empty();
  }
  async function cacheWrite(value) {
    await global.scratchpadLocal.api(CACHE_PATH, {
      method: "POST",
      body: JSON.stringify(value),
    });
    return value;
  }
  const matches = (file, query, document = {}) => {
    const terms = String(query || "").toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return true;
    const text = `${file?.name || ""} ${file?.mimeType || ""} ${document.text || ""} ${document.draft || ""}`.toLocaleLowerCase();
    return terms.every((term) => text.includes(term));
  };

  async function localAction(action, input) {
    const cache = await cacheRead();
    cache.files = Array.isArray(cache.files) ? cache.files : [];
    cache.documents = cache.documents && typeof cache.documents === "object" ? cache.documents : {};
    if (action === "list")
      return { files: cache.files.filter((file) => matches(file, input.q, cache.documents[file.id])), updated: cache.updated || "" };
    if (action === "draft") {
      const doc = cache.documents[input.id];
      if (!doc) fail(404, "Avaa tiedosto ennen paikallisen luonnoksen tallentamista.");
      if (doc.revision !== input.revision) fail(409, "Tiedosto tai luonnos muuttui. Avaa se uudelleen.");
      doc.draft = String(input.text ?? "");
      doc.bridgeRevision = Number.isInteger(doc.bridgeRevision) ? doc.bridgeRevision : doc.revision;
      doc.revision += 1;
      await cacheWrite(cache);
      return { ...doc, file: { ...doc.file, dirty: true } };
    }
    if (action === "open") {
      const doc = cache.documents[input.id];
      if (doc) return { ...doc, file: { ...doc.file, dirty: doc.draft != null } };
      return null;
    }
    return null;
  }

  async function remoteAction(action, input) {
    const bridge = global.scratchpadConnections?.remote;
    if (typeof bridge !== "function") fail(503, "Drive- tai Gitea-yhteyttä ei ole käytettävissä tässä selaimessa.");
    try {
      return await bridge("/api/drive", {
        method: "POST",
        body: JSON.stringify(input),
      });
    } catch (error) { throw statusError(error); }
  }

  async function api(path, options = {}) {
    if (path !== "/api/drive") return undefined;
    if ((options.method || "GET").toUpperCase() !== "POST") fail(405, "Drive käyttää POST-pyyntöä.");
    const input = parse(options), action = String(input.action || "");
    if (action === "draft") return localAction(action, input);
    if (action === "list") return localAction(action, input);
    if (action === "archive-list") {
      const result = await remoteAction("list", { ...input, action: "list" });
      const cache = await cacheRead();
      const archived = (result.files || []).filter((file) => Boolean(file.savedVersion));
      cache.files = mergeFiles(cache.files, archived);
      cache.updated = result.updated || cache.updated;
      await cacheWrite(cache);
      return { ...result, files: archived };
    }
    if (action === "open") {
      const cached = await localAction(action, input);
      if (cached) return cached;
      // Opening an archived item is a user action; the Go bridge reads its
      // existing local DB and does not refresh Google or write to Gitea.
      const result = await remoteAction(action, input);
      const cache = await cacheRead();
      cache.documents[input.id] = { ...result, bridgeRevision: result.revision };
      if (result.file && !cache.files.some((file) => file.id === result.file.id)) cache.files.unshift(result.file);
      await cacheWrite(cache);
      return result;
    }
    if (!REMOTE_ACTIONS.has(action)) fail(400, "Tuntematon Drive-toiminto.");
    const cacheBefore = await cacheRead();
    const previous = cacheBefore.documents?.[input.id];
    const { preserveDraft, ...wire } = input;
    const sourceFields = (doc) => global.scratchpadWebConfig?.bridge === false ?
      {baseVersion:doc?.baseVersion,docsRevision:doc?.docsRevision,account:doc?.account} : {};
    let bridgeInput = wire;
    if (previous?.pendingPublication && action !== "fetch" && action !== "read")
      fail(409, "Tarkista julkaisun tila hakemalla tiedosto Giteaan ennen uutta kirjoitusta.");
    if (action === "publish" && previous?.baseVersion && previous.baseVersion !== previous.file.savedVersion)
      fail(409, "Tarkista muuttunut lähde ennen julkaisua.");
    if (previous && (action === "save" || action === "rebase"))
      bridgeInput = { ...input, revision: previous.bridgeRevision ?? previous.revision, ...sourceFields(previous) };
    let result;
    if (action === "publish" && previous) {
      const baseRevision = previous.bridgeRevision ?? previous.revision;
      const staged = await remoteAction("draft", { action: "draft", id: input.id, text: input.text, revision: baseRevision, ...sourceFields(previous) });
      const stagedCache = await cacheRead();
      const stagedDoc = stagedCache.documents?.[input.id];
      if (stagedDoc) {
        stagedDoc.pendingPublication = { revision:staged.revision, base:staged.baseVersion, text:input.text };
        stagedDoc.bridgeRevision = staged.revision;
        stagedDoc.draft = input.text;
        stagedDoc.baseVersion = staged.baseVersion;
        await cacheWrite(stagedCache);
      }
      result = await remoteAction("publish", { ...input, revision: staged.revision, ...sourceFields(staged) });
    } else result = await remoteAction(action, bridgeInput);
    const cache = await cacheRead();
    if (action === "refresh" || action === "list") {
      if (Array.isArray(result.files)) cache.files = input.q ? mergeFiles(cache.files, result.files) : result.files;
      cache.updated = result.updated || cache.updated;
    }
    if (result.file?.id) {
      const old = cache.documents[result.file.id] || {};
      const next = { ...old, ...result, bridgeRevision: result.revision };
      const recovered = action === "fetch" && old.pendingPublication &&
        result.receipt?.revision === old.pendingPublication.revision && result.receipt?.base === old.pendingPublication.base &&
        result.text === old.pendingPublication.text && result.text === old.draft;
      if (action === "fetch" || action === "publish") delete next.pendingPublication;
      if (action === "fetch" && !recovered && (old.draft != null || input.preserveDraft)) {
        next.draft = input.preserveDraft ? String(input.text ?? old.draft ?? "") : old.draft;
        next.baseVersion = old.baseVersion || old.file?.savedVersion || result.baseVersion;
        next.revision = Math.max(old.revision || 0, (result.revision || 0) + 1);
      }
      cache.documents[result.file.id] = next;
      cache.files = cache.files.filter((file) => file.id !== result.file.id);
      cache.files.unshift(result.file);
    }
    // Keep an explicit Google publication receipt with its cached document.
    // The bridge result is only accepted after its existing read-back check.
    if (action === "publish" && result.receipt && input.id && cache.documents[input.id])
      cache.documents[input.id].receipt = result.receipt;
    await cacheWrite(cache);
    if (action === "fetch" && result.file?.id) return cache.documents[result.file.id];
    return result;
  }
  global.scratchpadDocuments = { api };
  if (typeof module !== "undefined") module.exports = { api, CACHE_PATH, empty };
})();
