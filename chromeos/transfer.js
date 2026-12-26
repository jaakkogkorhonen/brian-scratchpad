(() => {
  "use strict";

  const labels = {
    items: "Kirjaukset",
    drafts: "Luonnosrivit (myös suljetut)",
    workspace: "Työnäkymän kirjaukset",
    workspace_records: "Työnäkymän kirjaukset",
    item_history: "Kirjausten historiaversiot",
    workspace_history: "Työnäkymän historiaversiot",
    history: "Historiaversiot",
    sources: "Lähdeviitteet",
    receipts: "Kuitit",
  };

  function countText(counts) {
    if (!counts || typeof counts !== "object") return "";
    return Object.entries(counts)
      .filter(([key, value]) => labels[key] && Number.isFinite(Number(value)))
      .map(([key, value]) => `${labels[key] || key}: ${Number(value)}`)
      .join(" · ");
  }

  function setupTransfer(container, request) {
    container.replaceChildren();
    container.classList.add("transfer-page");
    const heading = document.createElement("h1");
    heading.textContent = "Varmistus ja palautus";
    const intro = document.createElement("p");
    intro.textContent = "Siirrä tämän laitteen paikallinen työtila tiedostoon tai palauta työtila aiemmasta varmistuksesta.";
    const warning = document.createElement("p");
    warning.className = "transfer-warning";
    warning.setAttribute("role", "note");
    warning.textContent = "Varmistustiedostoa ei salata. Säilytä se paikassa, johon muilla ei ole pääsyä.";

    const exportSection = document.createElement("section");
    exportSection.className = "transfer-card";
    const exportTitle = document.createElement("h2");
    exportTitle.textContent = "Luo varmistus";
    const exportCopy = document.createElement("p");
    exportCopy.textContent = "Lataa tietokannan kopio omalle laitteellesi. Valmis tiedosto tarkistetaan ennen latauksen tarjoamista.";
    const exportButton = document.createElement("button");
    exportButton.type = "button";
    exportButton.textContent = "Luo varmistustiedosto";
    const download = document.createElement("a");
    download.className = "transfer-download";
    download.hidden = true;
    download.textContent = "Lataa varmistustiedosto";
    download.download = `scratchpad-varmistus-${new Date().toISOString().slice(0, 10)}.db`;
    const exportResult = document.createElement("p");
    exportResult.className = "transfer-result";
    exportResult.setAttribute("role", "status");
    const choose = document.createElement("button");
    choose.textContent = "Tallenna nimellä ja tarkista tiedosto";
    choose.hidden = !window.showSaveFilePicker;
    exportSection.append(exportTitle, exportCopy, exportButton, download, choose, exportResult);

    const restoreSection = document.createElement("section");
    restoreSection.className = "transfer-card";
    const restoreTitle = document.createElement("h2");
    restoreTitle.textContent = "Palauta varmistus";
    const restoreCopy = document.createElement("p");
    restoreCopy.textContent = "Valitse Scratchpadin varmistustiedosto. Palautus onnistuu vain tyhjään työtilaan. Nykyisiä tietoja ei korvata.";
    const fileLabel = document.createElement("label");
    fileLabel.className = "transfer-file-label";
    fileLabel.textContent = "Varmistustiedosto";
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".db,.sqlite,.sqlite3,application/octet-stream,application/x-sqlite3";
    fileLabel.append(fileInput);
    const restoreButton = document.createElement("button");
    restoreButton.type = "button";
    restoreButton.textContent = "Palauta valittu tiedosto";
    restoreButton.disabled = true;
    const restoreResult = document.createElement("p");
    restoreResult.className = "transfer-result";
    restoreResult.setAttribute("role", "status");
    restoreSection.append(restoreTitle, restoreCopy, fileLabel, restoreButton, restoreResult);

    const history = document.createElement("p");
    history.className = "transfer-history";
    history.textContent = "Varmistus sisältää paikalliset kirjaukset, luonnokset ja niiden historiatiedot.";
    container.append(heading, intro, warning, exportSection, restoreSection, history);

    let objectURL = "";
    let transferring = false;
    function busy(value) {
      transferring = value;
      container.setAttribute("aria-busy", String(value));
      document.body.dataset.transferBusy = String(value);
      exportButton.disabled = choose.disabled = value;
      fileInput.disabled = value;
      restoreButton.disabled = value || !fileInput.files?.[0];
      document.dispatchEvent(new CustomEvent("scratchpad-transfer-state", { detail: { busy: value } }));
    }
    function showCounts(target, verb, counts) {
      const details = countText(counts);
      target.textContent = details ? `${verb} Valmiina: ${details}.` : `${verb} Valmis.`;
    }
    function releaseURL() {
      if (objectURL) URL.revokeObjectURL(objectURL);
      objectURL = "";
    }
    fileInput.addEventListener("change", () => {
      restoreResult.textContent = "";
      restoreButton.disabled = transferring || !fileInput.files?.[0];
    });
    exportButton.onclick = () => createBackup(false);
    choose.onclick = () => createBackup(true);
    async function createBackup(pick) {
      if (transferring) return;
      busy(true);
      exportResult.textContent = "Odotetaan keskeneräisten luonnosten tallentumista…";
      download.hidden = true;
      releaseURL();
      try {
        if (window.workspaceDrafts?.flushAll) await window.workspaceDrafts.flushAll();
        const result = await request("export");
        const bytes = result?.bytes;
        if (!(bytes instanceof Uint8Array) || bytes.byteLength < 100)
          throw Error("Varmistustiedostoa ei saatu muodostettua.");
        const blob = new Blob([bytes], { type: "application/octet-stream" });
        // Keep a visible conventional download link as the supported fallback.
        if (pick) {
          try {
            const handle = await window.showSaveFilePicker({
              suggestedName: download.download,
              types: [{ description: "Scratchpad-varmistus", accept: { "application/octet-stream": [".db"] } }],
            });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            const saved = await handle.getFile();
            if (saved.size !== bytes.byteLength) throw Error("Tallennetun tiedoston koko ei täsmää.");
            const savedBytes = new Uint8Array(await saved.arrayBuffer());
            if (savedBytes.length !== bytes.length || savedBytes.some((v, i) => v !== bytes[i]))
              throw Error("Tallennetun tiedoston tarkistus epäonnistui.");
            showCounts(exportResult, "Varmistus tallennettiin ja tarkistettiin.", result.counts);
          } catch (error) {
            if (error?.name === "AbortError") {
              exportResult.textContent = "Tallennus peruttiin. Varmistusta ei tallennettu.";
              return;
            }
            throw error;
          }
        } else {
          objectURL = URL.createObjectURL(blob);
          download.href = objectURL;
          download.hidden = false;
          showCounts(exportResult, "Varmistus on valmis ladattavaksi.", result.counts);
        }
      } catch (error) {
        exportResult.textContent = error?.message || "Varmistuksen luonti epäonnistui.";
      } finally {
        busy(false);
      }
    }
    restoreButton.addEventListener("click", async () => {
      const file = fileInput.files?.[0];
      if (!file || transferring) return;

      busy(true);
      restoreResult.textContent = "Luetaan ja tarkistetaan varmistustiedostoa…";
      try {
        if (window.workspaceDrafts?.flushAll) await window.workspaceDrafts.flushAll();
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (bytes.byteLength < 100) throw Error("Tiedosto on liian pieni ollakseen kelvollinen varmistus.");
        const counts = await request("restore", bytes);
        showCounts(restoreResult, "Palautus onnistui.", counts);
        restoreResult.textContent += " Sivua ladataan uudelleen.";
        await new Promise((resolve) => setTimeout(resolve, 900));
        location.reload();
      } catch (error) {
        restoreResult.textContent = error?.message || "Palautus epäonnistui. Nykyinen työtila säilyy ennallaan.";
        busy(false);
      }
    });
  }

  window.setupTransfer = setupTransfer;
})();
