(() => {
  "use strict";
  const shell = document.querySelector(".app-shell");
  const health = document.createElement("div");
  health.id = "local-health";
  health.setAttribute("role", "status");
  const state = document.createElement("span");
  state.textContent = "Avataan paikallista työtilaa…";
  const storage = document.createElement("small");
  health.append(state, storage);
  document.querySelector(".topbar").after(health);
  const alert = document.createElement("span");
  alert.id = "local-alert";
  alert.setAttribute("role", "status");
  alert.setAttribute("aria-live", "polite");
  alert.hidden = true;
  health.append(alert);
  const workspace = document.createElement("details");
  workspace.className = "workspace-menu";
  const summary = document.createElement("summary");
  summary.textContent = "Työtila";
  const tools = document.createElement("div");
  tools.className = "workspace-menu-tools";
  workspace.append(summary, tools);
  health.append(workspace);
  workspace.addEventListener("keydown", event => {
    if (event.key === "Escape" && workspace.open) {
      workspace.open = false;
      summary.focus();
    }
  });
  document.addEventListener("click", event => {
    if (workspace.open && !workspace.contains(event.target) && !event.target.closest("dialog"))
      workspace.open = false;
  });
  const install = document.createElement("button");
  install.textContent = "Asenna Muistilehtiö";
  install.hidden = true;
  tools.append(install);
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    install.hidden = false;
    install.onclick = async () => {
      install.hidden = true;
      try {
        await event.prompt();
        await event.userChoice;
      } catch {
        state.textContent = "Asennus ei käynnistynyt. Jatka selaimessa.";
      }
    };
  });
  window.addEventListener("appinstalled", () => { install.hidden = true; });
  let channel;
  try {
    if ("BroadcastChannel" in window) channel = new BroadcastChannel("scratchpad-navigation-v1");
  } catch { /* Cross-window navigation is optional. */ }
  const pending = new Map();
  let worker,
    ready,
    blocked,
    next = 0,
    started = false,
    owner = false;
  function showBlock(message) {
    shell.hidden = true;
    if (!blocked) {
      blocked = document.createElement("main");
      blocked.id = "local-block";
      const title = document.createElement("h1");
      title.textContent = "Muistilehtiö";
      const retry = document.createElement("button");
      retry.textContent = "Yritä uudelleen";
      retry.onclick = () => location.reload();
      blocked.append(title, document.createElement("p"), retry);
      document.body.append(blocked);
    }
    blocked.querySelector("p").textContent = message;
  }
  const driveID = () => /^#drive\/([a-zA-Z0-9_-]{1,256})$/.exec(location.hash)?.[1];
  const noteID = () =>
    /^#note\/([a-zA-Z0-9_-]{1,256})$/.exec(location.hash)?.[1];
  function openNote(id) {
    if (started && owner && id && typeof window.openLocalNote === "function")
      return window.openLocalNote(id);
  }
  if (channel) channel.onmessage = async ({ data }) => {
    if (data?.type === "open" && owner && started && !document.querySelector(".local-backup[open]")) {
      if (data.id || data.drive) {
        try { await window.workspaceDrafts.flushAll(); } catch { return; }
        if (window.driveChangesPending?.(document.getElementById("view-drive"))) return;
        if (data.drive ? !window.openLocalDrive?.(data.drive) : !(await openNote(data.id))) return;
      }
      channel?.postMessage({ type: "opened", nonce: data.nonce });
    } else if (data?.type === "opened" && blocked && data.nonce === requestID) {
      showBlock(dataMessage());
    }
  };
  const requestID = crypto.randomUUID();
  const dataMessage = () =>
    driveID() ? "Dokumenttilinkki ohjattiin aiempaan ikkunaan." : noteID()
      ? "Muistiinpano avattiin aiemmassa ikkunassa."
      : "Työtila on jo auki. Jatka aiemmassa ikkunassa tai sulje se ja yritä uudelleen.";
  function startDB() {
    return new Promise((resolve, reject) => {
      const fail = () => {
        owner = false;
        const missing = [];
        if (!isSecureContext) missing.push("suojattu HTTPS-yhteys tai localhost");
        if (!navigator.locks) missing.push("Web Locks");
        if (!navigator.storage?.getDirectory) missing.push("Origin Private File System (OPFS)");
        const message = missing.length
          ? `Tämä selain tai osoite ei tarjoa työtilan tarvitsemaa tallennusta (${missing.join(", ")}). Avaa Scratchpad ajantasaisessa selaimessa samalla HTTPS-osoitteella tai localhost-osoitteella. Älä poista sivustotietoja.`
          : "Paikallista kantaa ei voitu avata. Tarkista selaimen tallennustila ja käyttöoikeudet. Älä poista sivustotietoja.";
        if (!started) showBlock(message);
        else
          state.textContent =
            "Yhteys paikalliseen kantaan katkesi. Kopioi tallentamaton teksti talteen ennen uudelleenavausta.";
        worker?.terminate();
        reject(Error(message));
        for (const p of pending.values()) p.reject(Error(message));
        pending.clear();
      };
      if (
        !isSecureContext ||
        !navigator.locks ||
        !navigator.storage?.getDirectory
      )
        return fail();
      try {
        worker = new Worker("./db-worker.js", { type: "module" });
      } catch {
        return fail();
      }
      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        if (data.type === "failed") return fail();
        if (data.type === "locked") {
          showBlock(
            "Työtila on jo auki toisessa ikkunassa. Sulje se ennen uudelleenyritystä.",
          );
          channel?.postMessage({ type: "open", id: noteID(), drive: driveID(), nonce: requestID });
          worker.terminate();
          reject(Error("Työtila käytössä"));
          return;
        }
        if (data.type === "ready") {
          owner = true;
          state.textContent = "Paikallinen työtila käytössä";
          resolve();
          return;
        }
        const task = pending.get(data.id);
        if (!task) return;
        pending.delete(data.id);
        if (data.status >= 200 && data.status < 300) task.resolve(data.body);
        else
          task.reject(
            Object.assign(
              Error(
                data.body?.message ||
                  data.body?.error ||
                  "Paikallinen toiminto epäonnistui.",
              ),
              { status: data.status, data: data.body },
            ),
          );
      };
    });
  }
  async function checkStorage(ask) {
    try {
      const persistent =
        (await navigator.storage.persisted()) ||
        (ask && (await navigator.storage.persist()));
      const { usage, quota } = await navigator.storage.estimate();
      storage.textContent =
        quota - usage < 10485760
          ? "Levytila vähissä. Säilytä tallentamaton työ."
          : persistent
            ? ""
            : "Selain voi vapauttaa tilaa. Säilytä tärkeästä työstä erillinen kopio.";
    } catch {
      storage.textContent = "Tallennustilan pysyvyyttä ei voitu varmistaa.";
    }
  }
  let asked = false;
  ready = startDB();
  window.scratchpadLocal = {
    async api(path, options = {}) {
      await ready;
      if (!owner) throw Error("Avaa paikallinen työtila uudelleen.");
      if (
        !asked &&
        options.method === "POST" &&
        ["/api/drafts", "/api/workspace", "/api/save"].includes(path)
      ) {
        asked = true;
        void checkStorage(true);
      }
      return new Promise((resolve, reject) => {
        const id = ++next;
        pending.set(id, { resolve, reject });
        worker.postMessage({
          id,
          path,
          options: { method: options.method, body: options.body },
        });
      });
    },
    started() {
      started = true;
      if (!owner) return;
      window.scratchpadConnections.setup(tools);
      const panel = document.createElement("dialog");
      panel.className = "local-backup";
      panel.setAttribute("aria-label", "Varmistus ja palautus");
      const content = document.createElement("div");
      const open = document.createElement("button");
      open.textContent = "Varmistus ja palautus";
      open.onclick = () => panel.showModal();
      const close = document.createElement("button");
      close.textContent = "Sulje";
      close.onclick = () => panel.close();
      panel.append(close, content);
      document.body.append(panel);
      tools.append(open);
      panel.oncancel = (e) => { if (close.disabled) e.preventDefault(); };
      document.addEventListener("scratchpad-transfer-state", (e) => {
        close.disabled = e.detail.busy;
      });
      window.setupTransfer(content, (action, bytes) =>
        window.scratchpadLocal.api(action, { body: bytes }));

    },
  };
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
  window.addEventListener("pagehide", () => {
    channel?.close();
    worker?.terminate();
  });
  ready.then(
    async () => {
      void checkStorage(false);
      try {
        await navigator.serviceWorker.register("./sw.js", {
          scope: "./",
          updateViaCache: "none",
        });
        const registration = await navigator.serviceWorker.ready;
        void window.setupScratchpadUpdate(registration, tools, alert);
        if (owner) state.textContent = "Valmis offline-käyttöön";
      } catch {
        state.textContent =
          "Paikallinen työtila käytössä. Offline-käynnistys ei ole vielä valmis.";
      }
    },
    () => {},
  );
})();
