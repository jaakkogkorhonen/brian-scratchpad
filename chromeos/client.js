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
  let dbChannel;
  try { if ("BroadcastChannel" in window) dbChannel = new BroadcastChannel("scratchpad-database-v1"); } catch { /* Optional on older browsers. */ }
  const pending = new Map();
  const remotePending = new Map();
  const tabID = crypto.randomUUID();
  let ownerWaiters = [];
  let worker,
    ready,
    blocked,
    next = 0,
    started = false,
    owner = false;
  window.scratchTabOwner = () => owner;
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
          if (!dbChannel) {
            worker.terminate();
            showBlock("Välilehtien yhteys ei ole käytettävissä. Jatka toisessa välilehdessä.");
            reject(Error("BroadcastChannel"));
            return;
          }
          state.textContent = "Yhdistetään avoimeen työtilaan…";
          resolve();
          return;
        }
        if (data.type === "ready") {
          owner = true;
          ownerWaiters.splice(0).forEach(dispatch => dispatch());
          dbChannel?.postMessage({ type: "owner-ready" });
          state.textContent = "Paikallinen työtila käytössä";
          resolve();
          return;
        }
        const remote = remotePending.get(data.id);
        if (remote) {
          remotePending.delete(data.id);
          if (data.status >= 200 && data.status < 300 && remote.method === "POST") {
            window.dispatchEvent(new CustomEvent("scratchpad-changed", { detail: { path: remote.path } }));
            dbChannel?.postMessage({ type: "db-committed", tab: remote.tab, path: remote.path });
          }
          dbChannel?.postMessage({ type: "rpc-result", tab: remote.tab, id: remote.id, status: data.status, body: data.body });
          return;
        }
        const task = pending.get(data.id);
        if (!task) return;
        pending.delete(data.id);
        clearTimeout(task.timer);
        if (data.status >= 200 && data.status < 300) {
          if (task.method === "POST") dbChannel?.postMessage({ type: "db-committed", tab: tabID, path: task.path });
          task.resolve(data.body);
        }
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
  if (dbChannel) dbChannel.onmessage = ({ data }) => {
    if (data?.type === "owner-ready") {
      ownerWaiters.splice(0).forEach(resolve => resolve());
      if (!owner) state.textContent = "Yhdistetty toisen ikkunan paikalliseen työtilaan";
    } else if (data?.type === "hello" && owner) {
      dbChannel?.postMessage({ type: "owner-ready" });
    } else if (data?.type === "rpc" && owner && worker) {
      const id = `remote:${data.tab}:${data.id}`;
      remotePending.set(id, { tab: data.tab, id: data.id, path: data.path, method: data.options?.method });
      worker.postMessage({ id, path: data.path, options: data.options || {} });
    } else if (data?.type === "db-committed" && data.tab !== tabID && typeof data.path === "string") {
      window.dispatchEvent(new CustomEvent("scratchpad-changed", { detail: { path: data.path } }));
    } else if (data?.type === "rpc-result" && data.tab === tabID) {
      const task = pending.get(data.id);
      if (!task) return;
      pending.delete(data.id);
      clearTimeout(task.timer);
      if (data.status >= 200 && data.status < 300) task.resolve(data.body);
      else task.reject(Object.assign(Error(data.body?.message || "Paikallinen toiminto epäonnistui."), { status: data.status, data: data.body }));
    }
  };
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
      if (
        !asked &&
        options.method === "POST" &&
        ["/api/drafts", "/api/workspace", "/api/save"].includes(path)
      ) {
        asked = true;
        void checkStorage(true);
      }
      return new Promise((resolve, reject) => {
        const id = `${tabID}:${++next}`;
        const request = { method: options.method, body: options.body };
        if (owner && worker) {
          pending.set(id, { resolve, reject, path, method: request.method });
          worker.postMessage({ id, path, options: request });
          return;
        }
        if (!dbChannel) return reject(Error("Toisen välilehden tietokantaan ei saada yhteyttä."));
        // Only requests not yet sent may move to a newly elected owner.
        const dispatch = () => {
          if (!pending.has(id)) return;
          if (owner) worker.postMessage({id, path, options:request});
          else dbChannel.postMessage({type:"rpc", tab:tabID, id, path, options:request});
        };
        const timer = setTimeout(() => {
          ownerWaiters = ownerWaiters.filter(fn => fn !== dispatch);
          pending.delete(id);
          reject(Error("Yhteys työtilaan katkesi. Tarkista tallennus ennen uutta yritystä."));
        }, 15000);
        pending.set(id, {resolve, reject, timer, path, method: request.method});
        ownerWaiters.push(dispatch);
        dbChannel.postMessage({type:"hello"});
      });
    },
    started() {
      started = true;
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
    ownerWaiters = [];
    dbChannel?.close();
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
