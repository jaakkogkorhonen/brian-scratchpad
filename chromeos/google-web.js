(() => {
  "use strict";
  const API = "https://www.googleapis.com";
  const DOCS = "https://docs.googleapis.com/v1";
  const SCOPES = [
    "https://www.googleapis.com/auth/calendar.events.readonly",
    "https://www.googleapis.com/auth/drive.readonly",
    "https://www.googleapis.com/auth/documents",
    "openid",
    "email",
  ];
  const fail = (status, message, data) => Object.assign(new Error(message), { status, data });
  const asText = (value) => String(value ?? "");
  const q = (value) => encodeURIComponent(value);
  const fileFields = "id,name,mimeType,version,modifiedTime,webViewLink,headRevisionId";
  const DEFAULT_HOLIDAY_CALENDAR = "en-gb.finnish#holiday@group.v.calendar.google.com";

  function createGoogleWeb({ read, put, config = {} } = {}) {
    if (typeof read !== "function" || typeof put !== "function") throw new TypeError("Google web adapter needs read and put callbacks.");
    const fetcher = config.fetch || globalThis.fetch?.bind(globalThis);
    let token = null;
    let identityValue = "";
    let tokenUntil = 0;
    let tokenClient = null;
    let tokenResolve = null;
    let tokenReject = null;
    let loadingGIS = null;
    let connectPending = null;
    let boundAccount = null;

    async function get(key) { return read(key); }
    async function set(key, value) { await put(key, value); return value; }
    async function ensureGIS() {
      if (globalThis.google?.accounts?.oauth2) return;
      if (loadingGIS) return loadingGIS;
      loadingGIS = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.onload = () => globalThis.google?.accounts?.oauth2 ? resolve() : reject(fail(502, "Google-kirjautumista ei voitu ladata."));
        script.onerror = () => reject(fail(502, "Google-kirjautumista ei voitu ladata."));
        document.head.append(script);
      }).finally(() => { loadingGIS = null; });
      return loadingGIS;
    }
    async function requestToken() {
      await ensureGIS();
      if (!config.clientId) throw fail(503, "Google-selainasiakkaan tunniste puuttuu.");
      if (!tokenClient) tokenClient = globalThis.google.accounts.oauth2.initTokenClient({
        client_id: config.clientId,
        scope: SCOPES.join(" "),
        callback: (response) => {
          if (!tokenResolve) return;
          const resolve = tokenResolve, reject = tokenReject; tokenResolve = tokenReject = null;
          if (!response?.access_token) return reject(fail(401, response?.error_description || "Google-yhteyttä ei avattu."));
          token = response.access_token;
          tokenUntil = Date.now() + Math.max(0, (Number(response.expires_in) || 3600) - 60) * 1000;
          identityValue = "";
          resolve(token);
        },
        error_callback: (error) => { if (tokenReject) { const reject = tokenReject; tokenResolve = tokenReject = null; reject(fail(401, error?.message || "Google-yhteyttä ei avattu.")); } },
        include_granted_scopes: true,
      });
      return new Promise((resolve, reject) => {
        tokenResolve = resolve; tokenReject = reject;
        tokenClient.requestAccessToken({ prompt: "select_account" });
      });
    }
    async function ensureToken({ force = false } = {}) {
      if (!force && token && Date.now() < tokenUntil) return token;
      if (!connectPending) connectPending = requestToken().finally(() => { connectPending = null; });
      return connectPending;
    }
    async function googleFetch(url, options = {}) {
      if (!token || Date.now() >= tokenUntil) throw fail(401,"Google-istunto päättyi. Avaa Yhteydet ja valitse työtili uudelleen.");
      const access = token;
      const response = await fetcher(url, { ...options, headers: { Accept: "application/json", ...(options.headers || {}), Authorization: `Bearer ${access}` }, cache: "no-store", redirect: "error" });
      let data = null;
      const type = response.headers?.get?.("content-type") || "";
      if (type.includes("json")) data = await response.json();
      if (!response.ok) {
        if (response.status === 401) { token = null; tokenUntil = 0; }
        throw fail(response.status, data?.error?.message || data?.error_description || `Google-pyyntö epäonnistui (${response.status}).`, data);
      }
      return data;
    }
    async function identity() {
      await ensureToken();
      if (!identityValue) {
        const data = await googleFetch(`${API}/oauth2/v3/userinfo`);
        if (!data?.sub || !data?.email || data.email_verified !== true) throw fail(403, "Google-tiliä ei voitu vahvistaa.");
        const subject = String(data.sub);
        const saved = await get("google-account");
        if (saved && saved !== subject) throw fail(409, "Google-tili vaihtui. Avaa erillinen selainprofiili.");
        if (!saved) await set("google-account", subject);
        identityValue = subject;
        boundAccount = subject;
      }
      return identityValue;
    }
    async function connect() { await ensureToken(); await identity(); return { account: identityValue }; }
    async function disconnect() { token = null; tokenUntil = 0; identityValue = ""; boundAccount = null; }
    async function assertIdentity(expected) {
      const actual = await identity();
      if (boundAccount && boundAccount !== actual) throw fail(409, "Google-tili vaihtui. Avaa erillinen selainprofiili.");
      if (expected && expected !== actual) throw fail(409, "Asiakirjan Google-tili ei vastaa yhdistettyä tiliä.");
      return actual;
    }
    function addDays(day, amount) {
      const [year, month, date] = day.split("-").map(Number);
      const value = new Date(Date.UTC(year, month - 1, date + amount));
      return value.toISOString().slice(0, 10);
    }
    function helsinkiMidnight(day) {
      const [year, month, date] = day.split("-").map(Number);
      const target = Date.UTC(year, month - 1, date);
      let instant = target;
      const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
      for (let attempt = 0; attempt < 4; attempt++) {
        const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map((part) => [part.type, part.value]));
        const observed = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
        const delta = target - observed;
        instant += delta;
        if (delta === 0) break;
      }
      return new Date(instant).toISOString();
    }
    function localDate(value) {
      if (!value) return "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
      const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki", year: "numeric", month: "2-digit", day: "2-digit" });
      const parts = Object.fromEntries(formatter.formatToParts(new Date(value)).map((part) => [part.type, part.value]));
      return `${parts.year}-${parts.month}-${parts.day}`;
    }
    async function calendar(path, options = {}) {
      const url = new URL(path, globalThis.location?.href || "https://scratchpad.invalid/");
      const date = url.searchParams.get("date") || options.date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) throw fail(400, "Kalenteripäivä puuttuu tai on virheellinen.");
      await assertIdentity();
      const timeMin = helsinkiMidnight(date);
      const timeMax = helsinkiMidnight(addDays(date, 1));
      const params = new URLSearchParams({ timeMin, timeMax, singleEvents: "true", orderBy: "startTime", maxResults: "2500", fields: "items(id,summary,description,location,start,end,attendees(email,displayName,responseStatus),eventType,transparency,status),nextPageToken" });
      const events = [];
      let pageToken = "";
      do {
        if (pageToken) params.set("pageToken", pageToken); else params.delete("pageToken");
        const data = await googleFetch(`${API}/calendar/v3/calendars/primary/events?${params}`);
        for (const event of data.items || []) {
          if (event.status === "cancelled") continue;
          events.push({ id: event.id, title: event.summary || "(ilman otsikkoa)", description: event.description || "", location: event.location || "", start: event.start?.dateTime || event.start?.date || "", end: event.end?.dateTime || event.end?.date || "", attendees: (event.attendees || []).map((person) => ({ email: person.email || "", name: person.displayName || "", responseStatus: person.responseStatus || "" })), allDay: Boolean(event.start?.date), eventType: event.eventType || "default" });
        }
        pageToken = data.nextPageToken || "";
      } while (pageToken);
      const nonworking = {};
      for (const event of events) if (event.eventType === "outOfOffice" && event.start) {
        let startDay = localDate(event.start);
        if(!event.allDay && Date.parse(event.start)>Date.parse(helsinkiMidnight(startDay)))startDay=addDays(startDay,1);
        const endDay = localDate(event.end);
        for (let day = startDay, count = 0; day && day < (endDay || addDays(startDay, 1)) && count < 366; day = addDays(day, 1), count++) nonworking[day] = true;
      }
      return { date, verifiedAt: new Date().toISOString(), events, nonworking, account: await identity() };
    }
    async function holidays(date, calendarId = DEFAULT_HOLIDAY_CALENDAR) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) throw fail(400, "Kalenteripäivä puuttuu tai on virheellinen.");
      if (typeof calendarId !== "string" || !calendarId.trim()) throw fail(400, "Pyhäpäiväkalenterin tunniste puuttuu.");
      await assertIdentity();
      const year = Number(date.slice(0, 4));
      const from = `${String(year - 1).padStart(4, "0")}-01-01`;
      const to = `${String(year + 2).padStart(4, "0")}-01-01`;
      const params = new URLSearchParams({ timeMin: `${from}T00:00:00Z`, timeMax: `${to}T00:00:00Z`, singleEvents: "true", orderBy: "startTime", maxResults: "2500", fields: "items(description,start,end,status),nextPageToken" });
      const days = new Set();
      let pageToken = "";
      do {
        if (pageToken) params.set("pageToken", pageToken); else params.delete("pageToken");
        const data = await googleFetch(`${API}/calendar/v3/calendars/${q(calendarId)}/events?${params}`);
        for (const event of data.items || []) {
          if (event.status === "cancelled" || !event.start?.date || !event.end?.date || String(event.description || "").trim().toLowerCase() !== "public holiday") continue;
          for (let day = event.start.date, count = 0; day < event.end.date && day < to && count < 370; day = addDays(day, 1), count++) if (day >= from) days.add(day);
        }
        pageToken = data.nextPageToken || "";
      } while (pageToken);
      if (!days.size) throw fail(502, "Google Kalenterista ei löytynyt yhtään virallista pyhäpäivää. Aiemmat tiedot säilyvät.");
      return { days: [...days].sort(), calendarId, verifiedAt: new Date().toISOString(), from, to };
    }
    async function list(input = {}) {
      const account = await assertIdentity(input.account);
      const params = new URLSearchParams({ q: "trashed = false", pageSize: "1000", orderBy: "folder,name", fields: `nextPageToken,files(${fileFields})` });
      if (input.q) params.set("q", `trashed = false and name contains '${String(input.q).replaceAll("'", "\\'")}'`);
      const files = [];
      let pageToken = "";
      do {
        if (pageToken) params.set("pageToken", pageToken); else params.delete("pageToken");
        const data = await googleFetch(`${API}/drive/v3/files?${params}`);
        files.push(...(data.files || []));
        pageToken = data.nextPageToken || "";
      } while (pageToken);
      return { files, updated: new Date().toISOString(), account };
    }
    function extractText(doc) {
      const pieces = [];
      function walk(items) {
        for (const item of items || []) {
          if (item.paragraph) {
            for (const element of item.paragraph.elements || []) if (element.textRun?.content) pieces.push(element.textRun.content);
          } else if (item.table) {
            for (const row of item.table.tableRows || []) for (const cell of row.tableCells || []) walk(cell.content);
          } else if (item.tableOfContents) walk(item.tableOfContents.content);
        }
      }
      const tabs = doc.tabs || [];
      if (tabs.length) {
        if (tabs.length === 1) walk(tabs[0].documentTab?.body?.content);
      } else walk(doc.body?.content);
      return pieces.join("");
    }
    async function metadata(id) {
      return googleFetch(`${API}/drive/v3/files/${q(id)}?fields=${q(fileFields)}`);
    }
    async function download(input = {}) {
      if (!input.id) throw fail(400, "Google Docs -tunniste puuttuu.");
      const account = await assertIdentity(input.account);
      const file = await metadata(input.id);
      if (file.mimeType !== "application/vnd.google-apps.document") throw fail(415, "Vain Google Docs -asiakirjoja voi avata.");
      const doc = await googleFetch(`${DOCS}/documents/${q(input.id)}?includeTabsContent=true`);
      if (doc.tabs?.length > 1 || doc.tabs?.some(tab=>tab.childTabs?.length)) throw fail(415,"Usean välilehden asiakirjan tuontia ei tueta.");
      const after = await metadata(input.id);
      if (String(after.version) !== String(file.version)) throw fail(409, "Google Docs -lähde muuttui luvun aikana. Hae asiakirja uudelleen.");
      const revision = String(doc.revisionId || file.headRevisionId || file.version || "");
      const text = extractText(doc);
      return { file: { ...file, savedVersion: String(file.version || "") }, text, draft: null, baseVersion: String(file.version || ""), revision: 0, docsRevision: revision, account, versions: [] };
    }
    async function publish(input = {}) {
      if (!input.id || typeof input.text !== "string") throw fail(400, "Julkaisuun tarvitaan asiakirja ja teksti.");
      const account = await assertIdentity(input.account);
      const file = await metadata(input.id);
      if (file.mimeType !== "application/vnd.google-apps.document") throw fail(415, "Vain Google Docs -asiakirjoja voi julkaista.");
      if (input.version != null && String(input.version) !== String(file.version)) throw fail(409, "Google Docs -lähde muuttui. Hae asiakirja uudelleen.");
      const current = await googleFetch(`${DOCS}/documents/${q(input.id)}?includeTabsContent=true`);
      const currentRevision = String(current.revisionId || "");
      if (input.docsRevision && input.docsRevision !== currentRevision) throw fail(409, "Google Docs -asiakirja muuttui. Hae asiakirja uudelleen.");
      const content = extractText(current);
      const tabs = current.tabs || [];
      if (tabs.length > 1 || tabs.some((tab) => tab.childTabs?.length)) throw fail(415, "Usean Google Docs -välilehden julkaisu ei ole tuettu.");
      const body = tabs.length ? tabs[0]?.documentTab?.body?.content : current.body?.content;
      if (!Array.isArray(body) || body.some((item) => item.table || item.tableOfContents || (!item.paragraph && !item.sectionBreak) || item.paragraph?.elements?.some((part) => !part.textRun)))
        throw fail(415, "Asiakirjan taulukkoja tai upotettua sisältöä ei voi julkaista tällä yhteydellä.");
      const currentText = content.endsWith("\n") ? content : content + "\n";
      const targetText = input.text.endsWith("\n") ? input.text : input.text + "\n";
      let prefix = 0;
      while (prefix < Math.min(currentText.length, targetText.length) && currentText[prefix] === targetText[prefix]) prefix++;
      let suffix = 0;
      while (suffix < Math.min(currentText.length - prefix, targetText.length - prefix) && currentText[currentText.length - 1 - suffix] === targetText[targetText.length - 1 - suffix]) suffix++;
      const units = (value) => value.length;
      const startIndex = 1 + units(currentText.slice(0, prefix));
      const endIndex = 1 + units(currentText.slice(0, currentText.length - suffix));
      const target = tabs[0]?.tabProperties?.tabId ? { tabId: tabs[0].tabProperties.tabId } : {};
      const requests = [];
      if (endIndex > startIndex) requests.push({ deleteContentRange: { range: { ...target, startIndex, endIndex } } });
      if (targetText.slice(prefix, targetText.length - suffix)) requests.push({ insertText: { location: { ...target, index: startIndex }, text: targetText.slice(prefix, targetText.length - suffix) } });
      const beforeWrite = await metadata(input.id);
      if (String(beforeWrite.version) !== String(file.version)) throw fail(409, "Google Drive -tiedosto muuttui ennen julkaisua. Hae asiakirja uudelleen.");
      const update = requests.length ? await googleFetch(`${DOCS}/documents/${q(input.id)}:batchUpdate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requests, writeControl: { requiredRevisionId: currentRevision } }) }) : {};
      const verified = await googleFetch(`${DOCS}/documents/${q(input.id)}?includeTabsContent=true`);
      const readback = extractText(verified);
      const verifiedRevision = String(verified.revisionId || update.writeControl?.requiredRevisionId || "");
      if (readback !== targetText) throw fail(502, "Julkaisu tehtiin, mutta Google Docsin paluuluku ei täsmännyt. Tarkista julkaisun tila.");
      const receipt = { account, base: currentRevision, revision: verifiedRevision, verifiedAt: new Date().toISOString() };
      const nextFile = await metadata(input.id);
      receipt.version = nextFile.version;
      return { file: { ...nextFile, savedVersion: String(nextFile.version || "") }, text: readback, draft: null, baseVersion: "", revision: Number(input.revision || 0) + 1, docsRevision: verifiedRevision, account, versions: [], receipt };
    }
    return { connect, disconnect, calendar, holidays, list, download, publish, identity };
  }
  if (typeof window !== "undefined") window.createGoogleWeb = createGoogleWeb;
  if (typeof module !== "undefined") module.exports = { createGoogleWeb, SCOPES, DEFAULT_HOLIDAY_CALENDAR };
})();
