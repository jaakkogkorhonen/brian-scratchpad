(() => {
  "use strict";

  function workerVersion(worker) {
    return new Promise((resolve) => {
      if (!worker || typeof MessageChannel === "undefined") return resolve(null);
      const channel = new MessageChannel();
      const timeout = setTimeout(() => {
        channel.port1.close();
        resolve(null);
      }, 1500);
      channel.port1.onmessage = ({ data }) => {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(typeof data?.version === "string" ? data.version : null);
      };
      worker.postMessage({ type: "SCRATCHPAD_GET_VERSION" }, [channel.port2]);
    });
  }

  window.setupScratchpadUpdate = async function setupScratchpadUpdate(registration, container) {
    if (!registration || !container) return;
    const status = document.createElement("span");
    status.setAttribute("role", "status");
    const check = document.createElement("button");
    check.type = "button";
    check.textContent = "Tarkista päivitykset";
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Versiotiedot";
    details.append(summary);
    container.replaceChildren(status, check, details);

    const loadedVersion = document.querySelector('meta[name="scratchpad-version"]')?.content || "tuntematon";
    details.append(loadedVersion);
    let confirmed = false;
    const updateStatus = () => {
      if (registration.waiting || registration.installing?.state === "installed") {
        status.textContent = "Päivitys odottaa. Odota tallennuskuittausta ja sulje kaikki Scratchpad-ikkunat. Avaa sitten Scratchpad uudelleen.";
      } else if (registration.installing) {
        status.textContent = "Ladataan päivitystä…";
      } else {
        status.textContent = confirmed ? "Sovellusversio vahvistettu." : "Tarkistetaan sovellusversiota…";
      }
    };

    registration.addEventListener("updatefound", () => {
      const installing = registration.installing;
      if (!installing) return updateStatus();
      installing.addEventListener("statechange", updateStatus);
      updateStatus();
    });
    updateStatus();
    const confirmedVersion = await workerVersion(registration.active);
    // The displayed version always identifies this page's loaded bundle. The
    // active worker response confirms that a service worker is ready; a
    // waiting worker is never represented as the version currently in use.
    if (confirmedVersion === `scratchpad-shell-${loadedVersion}`) {
      confirmed = true;
      container.dataset.workerReady = "true";
      container.dataset.activeWorker = confirmedVersion;
      updateStatus();
      registration.active?.postMessage({ type: "SCRATCHPAD_DATABASE_READY", version: confirmedVersion });
    } else {
      container.dataset.workerReady = "false";
      status.textContent = "Offline-version tarkistus epäonnistui. Avaa sovellus uudelleen.";
    }

    check.addEventListener("click", async () => {
      check.disabled = true;
      status.textContent = "Tarkistetaan päivityksiä…";
      try {
        await registration.update();
        updateStatus();
        if (!registration.waiting && !registration.installing && confirmed)
          status.textContent = "Uusia päivityksiä ei löytynyt.";
      } catch {
        status.textContent = "Päivitysten tarkistus epäonnistui. Yritä myöhemmin uudelleen.";
      } finally {
        check.disabled = false;
      }
    });
  };
})();
