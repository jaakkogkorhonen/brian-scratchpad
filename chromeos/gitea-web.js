(() => {
  "use strict";
  const root = typeof window !== "undefined" ? window : globalThis;
  const enc = (value) => encodeURIComponent(String(value));
  const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
  const cleanText = (value) => String(value ?? "").replace(/\r\n?/g, "\n");
  const storedReceipt = (receipt, version) => receipt ? {
    version: String(receipt.version || version || ""),
    base: String(receipt.base || ""),
    revision: String(receipt.revision || ""),
    account: String(receipt.account || ""),
    verifiedAt: String(receipt.verifiedAt || ""),
  } : null;
  const digest = async (value) => {
    const bytes = new TextEncoder().encode(value);
    if (root.crypto?.subtle) {
      const hash = await root.crypto.subtle.digest("SHA-256", bytes);
      return [...new Uint8Array(hash)].map((x) => x.toString(16).padStart(2, "0")).join("");
    }
    // Stable non-cryptographic fallback is for test/older environments only;
    // the verified remote Git commit SHA remains the archive version.
    let h = 2166136261;
    for (const byte of bytes) h = Math.imul(h ^ byte, 16777619);
    return (h >>> 0).toString(16).padStart(8, "0");
  };
  const b64 = (value) => {
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  };
  const fromB64 = (value) => {
    const binary = atob(value.replace(/\s/g, ""));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  };
  const parse = (input) => {
    if (typeof input === "string") {
      try { return JSON.parse(input); } catch { fail(400, "Virheellinen Drive-pyyntö."); }
    }
    return input && typeof input === "object" ? input : {};
  };
  const safeConfig = (config) => {
    const base = String(config?.baseUrl || config?.url || "").replace(/\/+$/, "");
    let url;
    try { url = new URL(base); } catch { fail(400, "Anna Gitean HTTPS-osoite."); }
    if (url.username || url.password || url.search || url.hash ||
        !(url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname))))
      fail(400, "Gitea käyttää HTTPS-osoitetta ilman URL:ään upotettuja tunnuksia.");
    const owner = String(config.owner || "");
    const repo = String(config.repo || "scratchpad-drive").replace(/\.git$/, "");
    if (!/^[\w.-]{1,128}$/.test(owner) || !/^[\w.-]{1,128}$/.test(repo)) fail(400, "Gitean omistaja tai repositorio ei kelpaa.");
    return { base: url.origin + url.pathname.replace(/\/+$/, ""), owner, repo, branch: String(config.branch || "main") };
  };

  function createGiteaWeb({ read, put, config, google } = {}) {
    let session = null;
    let settings = null;
    const apiBase = () => `${settings.base}/api/v1/repos/${enc(settings.owner)}/${enc(settings.repo)}`;
    let boundRepoID = "";
    const request = async (method, path, body) => {
      if (!session) fail(401, "Yhdistä yksityiseen Giteaan uudelleen.");
      const headers = { Authorization: `token ${session.token}`, Accept: "application/json" };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      const fn = method === "GET" ? read : put;
      if (typeof fn !== "function") fail(503, "Gitea REST -yhteys ei ole käytettävissä.");
      let result;
      try {
        const url = path.startsWith("/api/v1/") ? `${settings.base}${path}` : `${apiBase()}${path}`;
        result = await fn(url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      } catch (error) { throw Object.assign(new Error(error?.message || "Gitea-yhteyttä ei saatu."), { status: error?.status || 502 }); }
      if (result?.ok === false || (result?.status && result.status >= 400)) {
        const status = result.status || 502;
        let message = "Gitea-pyyntö epäonnistui.";
        try { const data = await result.json(); message = data.message || message; } catch {}
        fail(status === 404 ? 404 : status === 409 ? 409 : 502, message);
      }
      if (result && typeof result.json === "function") return result.json();
      return result;
    };
    const docPath = (id) => `${enc(id)}`;
    const validID = (id) => {
      const value = String(id || "");
      if (!/^[A-Za-z0-9_-]{1,256}$/.test(value)) fail(400, "Tiedoston tunniste ei kelpaa.");
      return value;
    };
    async function readDoc(id, version) {
      const prefix = docPath(id);
      const ref = version ? `?ref=${enc(version)}` : "";
      const metaRaw = await request("GET", `/contents/${prefix}/metadata.json${ref}`);
      let meta;
      try { meta = JSON.parse(fromB64(metaRaw.content)); }
      catch { fail(502, "Gitean arkistometatieto on virheellinen."); }
      if (!meta || meta.id !== id || !meta.name && !meta.file?.name) fail(502, "Gitean arkistometatieto ei täsmää.");
      const file = meta.file && typeof meta.file === "object" ? meta.file : meta;
      let sourceText = "";
      const sourceRaw = await request("GET", `/contents/${prefix}/document.txt${ref}`).catch((error) => error.status === 404 ? null : Promise.reject(error));
      if (sourceRaw?.content) sourceText = fromB64(sourceRaw.content);
      const draftRaw = await request("GET", `/contents/${prefix}/draft.md${ref}`).catch((error) => error.status === 404 ? null : Promise.reject(error));
      const legacyDraft = draftRaw?.content ? fromB64(draftRaw.content) : null;
      const draftPresent = meta.scratchpadDraftPresent === false ? false : meta.scratchpadDraftPresent === true ? true : legacyDraft != null;
      const sourceVersion = String(file.savedVersion ?? file.version ?? "");
      const sha = String(metaRaw.last_commit_sha || metaRaw.sha || "");
      const names = meta.scratchpadNames || (meta.scratchpadKind === "draft" ? ["draft.md", "metadata.json"] : ["document.txt", "metadata.json"]);
      const versions = [...(meta.scratchpadVersions || meta.versions || [])];
      if (sha && !versions.some((version) => version.sha === sha)) {
        versions.unshift({ sha, version: sourceVersion, created: meta.scratchpadUpdated || metaRaw.last_author_date || new Date().toISOString(), kind: meta.scratchpadKind || "source", names });
      }
      return {
        file: { ...file, id, version: String(file.version || sourceVersion), savedVersion: sourceVersion },
        text: sourceText,
        draft: draftPresent ? legacyDraft : null,
        revision: Number(meta.scratchpadRevision || meta.revision || 0),
        baseVersion: String(meta.scratchpadBaseVersion ?? meta.baseVersion ?? ""),
        docsRevision: String(meta.scratchpadDocsRevision ?? meta.docsRevision ?? ""),
        account: String(meta.scratchpadAccount ?? meta.account ?? ""),
        receipt: meta.scratchpadReceipt || meta.receipt || null,
        kind: meta.scratchpadKind || meta.kind || "",
        versions,
        sha,
      };
    }
    async function versionHistory(id, current) {
      const history = await request("GET", `/commits?path=${enc(`${id}/metadata.json`)}&limit=100`);
      if (!Array.isArray(history)) return current?.versions || [];
      const versions = [];
      for (const item of history) {
        const sha = String(item?.sha || "");
        if (!/^[0-9a-f]{40,64}$/i.test(sha)) continue;
        let meta = current?.sha === sha ? { version: current.file.version, scratchpadKind: current.kind } : null;
        if (current?.sha !== sha) {
          const response = await request("GET", `/contents/${docPath(id)}/metadata.json?ref=${enc(sha)}`);
          try { meta = JSON.parse(fromB64(response.content)); } catch { continue; }
        }
        const details = await request("GET", `/commits/${enc(sha)}`);
        const names = (details.files || []).map((file) => String(file.filename || file.name || "")).filter((name) => name.startsWith(`${id}/`)).map((name) => name.slice(id.length + 1));
        if (!names.length) names.push("metadata.json");
        const source = meta || {};
        versions.push({
          sha,
          version: String(source.version || source.file?.version || current?.file?.version || ""),
          created: item.created || item.commit?.author?.date || details.commit?.author?.date || new Date().toISOString(),
          kind: source.scratchpadKind || (names.includes("draft.md") ? "draft" : names.includes("document.txt") ? "source" : "source"),
          names,
        });
      }
      if (!versions.length && current?.versions) return current.versions;
      return versions;
    }
    async function listDocs(q = "") {
      const entries = await request("GET", `/contents?ref=${enc(settings.branch)}`);
      const ids = (Array.isArray(entries) ? entries : []).filter((entry) => entry.type === "dir" && /^[A-Za-z0-9_-]{1,256}$/.test(entry.name)).map((entry) => entry.name);
      const files = [];
      for (const id of ids) {
        try {
          const doc = await readDoc(id);
          const file = { ...doc.file };
          const haystack = `${file.name || ""} ${file.mimeType || ""} ${doc.text}`.toLocaleLowerCase();
          if (!q || String(q).toLocaleLowerCase().trim().split(/\s+/).every((term) => haystack.includes(term))) files.push(file);
        } catch (error) { if (error.status !== 404) throw error; }
      }
      return { files, updated: new Date().toISOString() };
    }
    async function writeFiles(id, values, message) {
      const files = [];
      for (const [name, value] of values) {
        const path = `${docPath(id)}/${name}`;
        const prior = await request("GET", `/contents/${path}?ref=${enc(settings.branch)}`).catch((error) => error.status === 404 ? null : Promise.reject(error));
        files.push({ operation: prior?.sha ? "update" : "create", path, content: b64(value), ...(prior?.sha ? { sha: prior.sha } : {}) });
      }
      return request("POST", "/contents", { branch: settings.branch, message, files });
    }
    async function commitDoc(id, file, text, baseVersion, revision, kind, options = {}) {
      const previous = await readDoc(id).catch((error) => error.status === 404 ? null : Promise.reject(error));
      if (previous && kind==="draft" && Number(revision)!==previous.revision) fail(409,"Gitean luonnos on muuttunut.");
      if (previous) previous.versions = await versionHistory(id, previous);
      const nextRevision = (previous?.revision || 0) + 1;
      const sourceVersion = String(options.sourceVersion ?? (kind === "draft" ? (baseVersion || file?.version || previous?.file?.version) : (file?.version || previous?.file?.version)) ?? "");
      const nextFile = {
        id,
        name: String(file?.name || previous?.file?.name || id),
        mimeType: String(file?.mimeType || previous?.file?.mimeType || "text/plain"),
        version: sourceVersion,
        modifiedTime: file?.modifiedTime || previous?.file?.modifiedTime || "",
        parents: file?.parents || previous?.file?.parents || [],
        webViewLink: file?.webViewLink || previous?.file?.webViewLink || "",
      };
      const content = cleanText(text);
      const names = kind === "draft" ? ["draft.md", "metadata.json"] : ["document.txt", "metadata.json"];
      const receipt = storedReceipt(options.receipt ?? previous?.receipt, sourceVersion);
      const metadata = JSON.stringify({
        ...nextFile,
        scratchpadBaseVersion: String(baseVersion || ""),
        scratchpadRevision: nextRevision,
        scratchpadDocsRevision: String(options.docsRevision ?? previous?.docsRevision ?? ""),
        scratchpadAccount: String(options.account ?? previous?.account ?? ""),
        scratchpadReceipt: receipt,
        scratchpadKind: kind,
        scratchpadNames: names,
        scratchpadDraftPresent: kind === "published" ? false : kind === "draft" ? true : previous?.draft != null,
        scratchpadDigest: await digest(content),
        scratchpadUpdated: new Date().toISOString(),
        scratchpadVersions: previous?.versions || [],
      });
      const paths = kind === "draft"
        ? [["draft.md", content], ["metadata.json", metadata]]
        : [["document.txt", content], ["metadata.json", metadata]];
      const metaResult = await writeFiles(id, paths, `Save Scratchpad document ${id}`);
      const commitSHA = metaResult?.commit?.sha;
      if (!/^[0-9a-f]{40,64}$/i.test(String(commitSHA || ""))) fail(502, "Gitea ei vahvistanut arkistoversiota.");
      const detail = await readDoc(id,commitSHA);
      const expectedText = kind === "draft" ? previous?.text ?? "" : content;
      if (detail.sha !== commitSHA || detail.text !== expectedText || (kind === "draft" && detail.draft !== content) || detail.revision !== nextRevision || detail.file.name !== nextFile.name || detail.file.savedVersion !== sourceVersion)
        fail(502, "Gitean paluuluku ei vastannut tallennettua sisältöä.");
      detail.receipt = receipt || undefined;
      detail.versions = [{ sha: commitSHA, version: sourceVersion, created: JSON.parse(metadata).scratchpadUpdated, kind, names }, ...(previous?.versions || []).filter((entry) => entry.sha !== commitSHA)];
      return detail;
    }
    async function connect() {
      settings = safeConfig(config);
      const token = String(config?.token || "");
      if (!token) fail(401, "Gitean API-token puuttuu.");
      session = { token };
      try {
        const [user, repo] = await Promise.all([request("GET", "/api/v1/user"), request("GET", "")]);
        const login = String(user?.login || "");
        if (!login || login.toLocaleLowerCase() !== settings.owner.toLocaleLowerCase()) fail(403, "Gitean kirjautunut käyttäjä ei vastaa repositorion omistajaa.");
        if (repo?.private !== true || String(repo?.owner?.login || "").toLocaleLowerCase() !== login.toLocaleLowerCase())
          fail(403, "Scratchpadin arkiston pitää olla yksityinen ja kirjautuneen käyttäjän omistama.");
        const repoID = String(repo?.id || "");
        if (!repoID || (boundRepoID && repoID !== boundRepoID) || (config?.repositoryId && repoID !== String(config.repositoryId)))
          fail(403, "Gitean arkiston tunniste muuttui tai sitä ei voitu varmistaa.");
        boundRepoID = repoID;
        settings.branch = repo.default_branch || settings.branch;
        await request("GET", `/contents?ref=${enc(settings.branch)}`);
        return { connected: true, id: repoID, owner: settings.owner, repo: settings.repo, branch: settings.branch, login };
      } catch (error) { session = null; throw error; }
    }
    function disconnect() { session = null; }
    async function drive(raw) {
      if (!session) fail(401, "Yhdistä yksityiseen Giteaan.");
      const input = parse(raw), action = String(input.action || "");
      if (action === "list" || action === "archive-list") return listDocs(input.q);
      if (action === "refresh") {
        if (!google?.list) fail(503, "Google Drive -luettelo ei ole käytettävissä.");
        const [source, archived] = await Promise.all([google.list({ q: input.q }), listDocs(input.q)]);
        const byId = new Map(archived.files.map((file) => [file.id, file]));
        const files = (source.files || []).map((file) => ({ ...file, ...(byId.get(file.id) ? { savedVersion: byId.get(file.id).savedVersion } : {}) }));
        return { ...source, files };
      }
      const id = validID(input.id);
      if (action === "read") {
        const version = String(input.sha || "");
        if (!/^[0-9a-f]{40,64}$/i.test(version)) fail(400, "Gitean version tunniste ei kelpaa.");
        const name = ["metadata.json", "document.txt", "document.md", "document.json", "draft.md", "spreadsheet.csv", "spreadsheet.json", "presentation.txt", "presentation.json", "original.bin"].includes(input.name) ? input.name : "document.txt";
        const value = await request("GET", `/contents/${docPath(id)}/${name}?ref=${enc(version)}`);
        try { return { data: value.content }; }
        catch { fail(502, "Gitean arkistoversiota ei voitu lukea."); }
      }
      if (action === "open" || action === "fetch") {
        const archived = await readDoc(id).catch((error) => error.status === 404 ? null : Promise.reject(error));
        if (action === "open") return archived ? { ...archived, versions: await versionHistory(id, archived) } : null;
        if (!google?.download) {
          if (archived) return archived;
          fail(503, "Google Drive -luku ei ole käytettävissä.");
        }
        const source = await google.download({ id, account: archived?.account });
        const next = { ...source, file: { ...source.file, id } };
        if (archived && archived.docsRevision && archived.account && String(archived.file.version) === String(source.file?.version) && archived.text === cleanText(source.text))
          return { ...archived, docsRevision: source.docsRevision || archived.docsRevision, account: source.account || archived.account };
        return commitDoc(id, next.file, source.text, source.file?.version || "", input.revision, "source", { sourceVersion: source.file?.version, docsRevision: source.docsRevision, account: source.account, receipt: archived?.receipt });
      }
      if (action === "draft") {
        const prior = await readDoc(id).catch((error) => error.status === 404 ? null : Promise.reject(error));
        if (prior && Number(input.revision) !== prior.revision) fail(409, "Luonnoksen versio muuttui. Avaa tiedosto uudelleen.");
        return { ...(prior || {}), file: prior?.file || { id, name: String(input.name || id), mimeType: String(input.mimeType || "text/plain") }, text: cleanText(input.text), draft: cleanText(input.text), revision: (prior?.revision || 0) + 1, baseVersion: String(input.baseVersion || prior?.baseVersion || prior?.file?.savedVersion || ""), docsRevision: String(input.docsRevision || prior?.docsRevision || ""), account: String(input.account || prior?.account || "") };
      }
      if (action === "save") {
        const current = await readDoc(id).catch((error) => error.status === 404 ? null : Promise.reject(error));
        if (!current?.file?.savedVersion) fail(409, "Hae ja tallenna tiedoston lähde ennen luonnoksen arkistointia.");
        if (Number(input.revision) !== current.revision) fail(409, "Luonnoksen versio muuttui. Avaa tiedosto uudelleen.");
        const result = await commitDoc(id, input.file || current?.file || { id, name: input.name || id }, input.text ?? input.draft ?? "", input.baseVersion || current?.baseVersion || "", input.revision, "draft");
        return { ...result, draft: cleanText(input.text ?? input.draft ?? "") };
      }
      if (action === "publish") {
        if (!google?.publish) fail(503, "Google Docs -julkaisu ei ole käytettävissä.");
        const existing = await readDoc(id).catch((error) => error.status === 404 ? null : Promise.reject(error));
        const publicationBase = String(input.baseVersion || existing?.baseVersion || existing?.file?.savedVersion || "");
        if (!existing || !publicationBase || !existing.docsRevision) fail(409, "Hae ja tallenna nykyinen Google Docs -versio ennen julkaisua.");
        if (Number(input.revision) !== existing.revision + 1) fail(409, "Luonnoksen versio muuttui. Avaa tiedosto uudelleen.");
        // The source version and Docs revision come from the archived base.
        // Google validates both against the live document before batchUpdate.
        const pub = await google.publish({ id, text: cleanText(input.text), version: publicationBase, docsRevision: input.docsRevision || existing.docsRevision, account: input.account || existing.account, revision: input.revision });
        const result = await commitDoc(id, pub.file, pub.text, "", input.revision, "published", { sourceVersion: pub.file?.version, docsRevision: pub.docsRevision, account: pub.account, receipt: pub.receipt });
        return { ...result, draft: null, receipt: result.receipt };
      }
      if (action === "rebase") {
        if (!google?.download) fail(503, "Google Drive -luku ei ole käytettävissä.");
        const prior = await readDoc(id).catch((error) => error.status === 404 ? null : Promise.reject(error));
        const source = await google.download({ id, account: prior?.account });
        return { ...source, file: { ...source.file, id, savedVersion: String(source.file?.version || "") }, draft: cleanText(input.text ?? prior?.draft ?? ""), baseVersion: String(source.file?.version || ""), revision: Number(prior?.revision || 0), receipt: prior?.receipt, versions: prior?.versions || [] };
      }
      fail(400, "Tuntematon Drive-toiminto.");
    }
    return { connect, disconnect, drive };
  }
  root.createGiteaWeb = createGiteaWeb;
  if (typeof module !== "undefined") module.exports = { createGiteaWeb };
})();
