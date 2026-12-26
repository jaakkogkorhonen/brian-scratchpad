"use strict";
(function (global) {
  const txt = (value) => String(value == null ? "" : value);
  function fileTypeLabel(mime) {
    return (
      {
        "application/vnd.google-apps.document": "Google Docs -asiakirja",
        "application/vnd.google-apps.folder": "Kansio",
        "text/plain": "Tekstitiedosto",
        "text/markdown": "Markdown-tiedosto",
        "application/pdf": "PDF-tiedosto",
      }[mime] || "Drive-tiedosto"
    );
  }
  function isFolder(file) {
    return file?.mimeType === "application/vnd.google-apps.folder";
  }
  function compareText(a, b) {
    const left = txt(a).split("\n"),
      right = txt(b).split("\n"),
      rows = [];
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      if (left[i] === right[i])
        rows.push({ kind: "same", text: left[i] ?? "" });
      else {
        if (left[i] !== undefined)
          rows.push({ kind: "removed", text: left[i] });
        if (right[i] !== undefined)
          rows.push({ kind: "added", text: right[i] });
      }
    }
    return rows;
  }
  function createDrive(root, api, initialID) {
    let files = [],
      current = null,
      versions = [],
      busy = false,
      q = "",
      savedDraft = null,
      baseVersion = "",
      unsaved = new Map(),
      currentRevision = 0,
      visibleCount = 50,
      autosaveTimer = null,
      activeArea = null;
    const add = (parent, tag, content = "", cls = "") => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (content !== undefined) node.textContent = content;
      parent.append(node);
      return node;
    };
    const btn = (parent, label, fn, cls = "button secondary") => {
      const node = add(parent, "button", label, cls);
      node.type = "button";
      node.addEventListener("click", fn);
      return node;
    };
    let notice;
    const status = (message, error = false, state = error ? "error" : "idle", action = "", detail = "") => {
      if (typeof global.scratchStatus?.render === "function") {
        global.scratchStatus.render(notice, { state, message, action, detail });
        return;
      }
      notice.textContent = message + (action ? " " + action : "") + (detail ? " " + detail : "");
      notice.classList.toggle("is-error", error || state === "unknown");
    };
    root.replaceChildren();
    root.classList.add("drive-view");
    add(root, "p", "OMAT TIEDOSTOT", "eyebrow");
    add(root, "h1", "Google Drive");
    add(
      root,
      "p",
      "Paikalliset tiedostot näkyvät heti. Hae Driveen tallennettuja muutoksia erillisellä päivityksellä.",
      "lede",
    );
    notice = add(
      root,
      "p",
      "Drive-yhteys muodostetaan Yhteydet-näkymässä. Ulkoinen haku käynnistyy vain Päivitä-painikkeesta.",
      "drive-notice",
    );
    notice.setAttribute("aria-live", "polite");
    if (typeof global.addEventListener === "function")
      global.addEventListener("beforeunload", (event) => {
        if (!unsaved.size) return;
        event.preventDefault();
        event.returnValue = "";
      });
    const controls = add(root, "form", "", "drive-search");
    const search = add(controls, "input", "", "line-input");
    search.type = "search";
    search.placeholder = "Hae tiedostoja";
    search.setAttribute("aria-label", "Hae Drive-tiedostoja");
    const find = add(controls, "button", "Hae", "button primary");
    find.type = "submit";
    btn(controls, "Päivitä luettelo", () => { q = search.value.trim(); return list("refresh"); });
    btn(controls, "Näytä Giteassa arkistoidut tiedostot", () => list("archive-list"));
    controls.addEventListener("submit", (event) => {
      event.preventDefault();
      q = search.value;
      list("list");
    });
    const listing = add(root, "section", "", "drive-files"),
      editor = add(root, "section", "", "drive-editor");
    async function call(action, data = {}) {
      busy = true;
      try {
        return await api("/api/drive", {
          method: "POST",
          body: JSON.stringify({ action, ...data }),
        });
      } finally {
        busy = false;
      }
    }
    async function list(action) {
      if (busy) return;
      status(
        action === "refresh"
          ? "Päivitetään tiedostoluetteloa…"
          : action === "archive-list"
            ? "Luetaan aiemmin arkistoidut tiedostot…"
          : "Haetaan tiedostoja…",
        false,
        "pending",
      );
      try {
        const result = await call(action, { q });
        files = result.files || [];
        if (current && !files.some((file) => file.id === current.id)) {
          current = null;
          editor.replaceChildren();
        }
        visibleCount = 50;
        renderList();
        status(
          action === "archive-list"
            ? files.length + (files.length === 1 ? " arkistoitu tiedosto" : " arkistoitua tiedostoa") + " · Gitean paikallinen luettelo"
            : result.updated
            ? files.length +
                (files.length === 1 ? " osuma" : " osumaa") +
                " · Luettelo päivitetty " +
                new Date(result.updated).toLocaleString("fi-FI")
            : "Yhdistä Google Drive Yhteydet-näkymässä ja valitse Päivitä luettelo.",
          false,
          action === "archive-list" || result.updated ? "confirmed" : "idle",
        );
      } catch (error) {
        status("Tiedostoja ei voitu hakea.", true, "error", "Tarkista yhteys ja päivitä tiedostot uudelleen.", txt(error.message || ""));
      }
    }
    function renderList() {
      listing.replaceChildren();
      add(listing, "h2", "Tiedostot");
      if (!files.length) {
        add(listing, "p", "Ei tiedostoja. Tarkista haku tai päivitä luettelo.");
        return;
      }
      for (const file of files.slice(0, visibleCount)) {
        const card = add(listing, "article", "", "drive-file panel");
        add(card, "h3", file.name || "Nimetön tiedosto");
        add(
          card,
          "p",
          [
            fileTypeLabel(file.mimeType),
            file.modifiedTime ? "Muokattu " + file.modifiedTime : "",
            file.dirty ? "Paikallisia muutoksia" : "",
          ]
            .filter(Boolean)
            .join(" · "),
          "drive-meta",
        );
        if (isFolder(file)) {
          add(card, "p", "Kansiota ei voi avata tiedostona.", "drive-meta");
        } else btn(card, "Avaa paikallinen sisältö", () => open(file));
        if (
          /^https:\/\/(docs|drive)\.google\.com\//.test(file.webViewLink || "")
        ) {
          const a = add(card, "a", "Avaa Google Drivessa");
          a.href = file.webViewLink;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
      }
      if (files.length > visibleCount)
        btn(listing, "Näytä lisää tiedostoja", () => {
          visibleCount += 50;
          renderList();
        });
    }
    async function open(file) {
      if (
        current &&
        activeArea &&
        unsaved.has(current.id)
      ) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
        while (busy) await new Promise((resolve) => setTimeout(resolve, 20));
        while (
          unsaved.has(current.id) &&
          unsaved.get(current.id) !== savedDraft
        ) {
          clearTimeout(autosaveTimer);
          autosaveTimer = null;
          if (!(await mutate("draft", activeArea, currentRevision, true))) return;
          while (busy) await new Promise((resolve) => setTimeout(resolve, 20));
        }
      }
      if (busy) return;
      try {
        const result = await call("open", { id: file.id });
        current = { ...(result.file || file), receipt: result.receipt };
        versions = result.versions || [];
        savedDraft = result.draft;
        baseVersion = result.baseVersion || "";
        currentRevision = 0;
        renderEditor(result.text || "", result.revision || 0);
        editor.scrollIntoView({ block: "start" });
      } catch (error) {
        status("Tiedostoa ei voitu avata.", true, "error", "Tarkista käyttöoikeus ja avaa tiedosto uudelleen.", txt(error.message || ""));
      }
    }
    function renderEditor(content, revision) {
      currentRevision = revision;
      editor.replaceChildren();
      add(editor, "h2", current.name || "Tiedosto");
      add(
        editor,
        "p",
        "Muokkaus on paikallinen luonnos. Tallenna Giteaan tai julkaise Google Docsiin vain erillisellä toiminnolla.",
        "drive-meta",
      );
      const localState = unsaved.has(current.id) && unsaved.get(current.id) !== savedDraft
        ? "muutos odottaa paikallista kuittausta"
        : savedDraft != null
          ? "tallennettu tällä laitteella"
          : "ei vielä tallennettua luonnosta";
      add(editor, "p", "Paikallinen luonnos: " + localState + ".", "drive-meta");
      const archive = versions.find((version) => version.kind === "draft" || version.kind === "published");
      add(
        editor,
        "p",
        "Gitea-arkisto: " + (archive ? "versio arkistoitu" : "ei vielä arkistoversiota") + ".",
        "drive-meta",
      );
      if (current.receipt?.version)
        add(
          editor,
          "p",
          `Google Docs -kuittaus: julkaisu varmennettu versioon ${current.receipt.version}` +
            (current.receipt.base ? ` (pohja ${current.receipt.base})` : "") + ".",
          "drive-meta",
        );
      else add(editor, "p", "Google Docs -kuittaus: julkaisua ei ole varmennettu.", "drive-meta");
      if (
        current.version != null &&
        baseVersion &&
        String(current.version) !== String(baseVersion)
      )
        add(
          editor,
          "p",
          "Lähde on muuttunut luonnoksen pohjaversiosta. Voit silti tallentaa oman tekstisi; tarkista vertailu ennen julkaisua.",
          "drive-notice is-error drive-stale",
        );
      const sourceReady = Boolean(current.savedVersion);
      const area = add(editor, "textarea", "", "drive-text");
      area.value = unsaved.has(current.id)
        ? unsaved.get(current.id)
        : savedDraft == null
          ? content
          : savedDraft;
      activeArea = area;
      area.disabled = !sourceReady;
      area.setAttribute("aria-label", "Tiedoston luonnosteksti");
      area.addEventListener("input", () => {
        if (area.value === savedDraft) {
          unsaved.delete(current.id);
          clearTimeout(autosaveTimer);
          autosaveTimer = null;
          status("Paikallinen luonnos tallennettu tällä laitteella.", false, "saved");
        } else {
          unsaved.set(current.id, area.value);
          scheduleAutosave(current.id, area);
        }
      });
      if (unsaved.has(current.id) && unsaved.get(current.id) !== savedDraft)
        scheduleAutosave(current.id, area);
      const actions = add(editor, "div", "", "drive-actions");
      if (sourceReady) {
        btn(actions, "Tallenna paikallinen luonnos", () =>
          mutate("draft", area, currentRevision),
        );
        btn(actions, "Arkistoi versio Giteaan", () =>
          mutate("save", area, currentRevision),
        );
      } else
        add(
          actions,
          "p",
          "Hae lähteen sisältö ennen luonnoksen tekemistä.",
          "drive-meta",
        );
      if (
        sourceReady &&
        /google.?apps\.document|google.?docs/i.test(current.mimeType || "")
      )
        btn(actions, "Julkaise Google Docsiin", () => {
          if (area.value === content) {
            status("Asiakirjan teksti ei ole muuttunut.", true);
            return;
          }
          if (savedDraft !== area.value) {
            status("Tallenna muokattu teksti ensin luonnokseksi.", true);
            return;
          }
          if (
            current.version != null &&
            baseVersion &&
            String(current.version) !== String(baseVersion)
          ) {
            status(
              "Julkaisua ei voi tehdä, koska Google Docs -lähde on muuttunut luonnoksen pohjaversiosta.",
              true,
            );
            return;
          }
          ask("publish", "Julkaise alkuperäiseen Google Docsiin");
        });
      btn(actions, "Hae tiedosto Giteaan", () =>
        ask("fetch", "Tallenna yksityiseen Giteaan"),
      );
      if (
        current.version != null &&
        baseVersion &&
        String(current.version) !== String(baseVersion)
      )
        btn(actions, "Sovita luonnos haettuun versioon", () => {
          ask("rebase", "Hyväksy uusin lähde luonnoksen pohjaksi");
        });
      const confirmation = add(editor, "div", "", "drive-confirm");
      confirmation.hidden = true;
      function ask(action, label) {
        if (busy) return;
        const id = current.id;
        const text = area.value;
        const version = currentRevision;
        confirmation.replaceChildren();
        confirmation.hidden = false;
        add(confirmation, "strong", current.name);
        add(
          confirmation,
          "p",
          {
            fetch:
              "Tiedoston sisältö tallennetaan yksityiseen scratchpad-drive-repoon. Alkuperäinen säilyy ennallaan.",
            publish:
              "Tallennettu luonnos muuttaa tätä alkuperäistä Google Docs -asiakirjaa.",
            rebase:
              "Varmista, että olet verrannut tekstejä ja sovittanut muutokset.",
          }[action],
        );
        const accept = btn(
          confirmation,
          label,
          () => {
            confirmation.hidden = true;
            if (
              !current ||
              current.id !== id ||
              version !== currentRevision ||
              area.value !== text
            ) {
              status(
                "Teksti tai tiedosto vaihtui. Tarkista muutos uudelleen.",
                true,
              );
              return;
            }
            mutate(action, area, version);
          },
          "button primary",
        );
        btn(confirmation, "Peruuta", () => {
          confirmation.hidden = true;
        });
        accept.focus();
      }
      btn(actions, "Jatka tehtävänä", () =>
        global.openWorkspace({
          kind: "task",
          title: current.name || "",
          target: "Google Drive",
          sourceId: current.id,
          sourceTitle: current.name || "",
          sourceVersion:
            Number(baseVersion || current.savedVersion || current.version) || 0,
          refs: [{ system: "google_drive", kind: "document", id: current.id }],
          sourceUrl: current.webViewLink || "",
          body: area.value,
        }),
      );
      btn(actions, "Kirjaa työtuntina", () =>
        global.openWorkspace({
          kind: "hours",
          title: current.name || "",
          target: "Google Drive",
          sourceId: current.id,
          sourceTitle: current.name || "",
          sourceVersion:
            Number(baseVersion || current.savedVersion || current.version) || 0,
          refs: [{ system: "google_drive", kind: "document", id: current.id }],
          sourceUrl: current.webViewLink || "",
          body: area.value,
        }),
      );
      if (!versions.length) return;
      const compare = add(editor, "section", "", "drive-compare");
      add(compare, "h3", "Versiovertailu");
      const pick = add(compare, "select", "", "line-input");
      pick.setAttribute("aria-label", "Valitse tallennettu versio");
      for (const v of versions) {
        const option = add(
          pick,
          "option",
          `${new Date(v.created).toLocaleString("fi-FI")} · ${{ source: "Alkuperäinen", draft: "Oma luonnos", published: "Julkaistu" }[v.kind] || "Versio"}`,
        );
        option.value = v.sha;
      }
      const namePick = add(compare, "select", "", "line-input");
      namePick.setAttribute("aria-label", "Valitse ladattava tiedostonimi");
      const representationNames = [
        ...new Set(versions.flatMap((v) => v.names || [])),
      ];
      function setNames(v) {
        namePick.replaceChildren();
        for (const name of v?.names || representationNames) {
          const option = add(namePick, "option", name);
          option.value = name;
          if (
            [
              "document.txt",
              "draft.md",
              "spreadsheet.csv",
              "presentation.txt",
              "original.bin",
            ].includes(name)
          )
            option.selected = true;
        }
      }
      setNames(versions.find((v) => v.sha === pick.value));
      pick.addEventListener("change", () =>
        setNames(versions.find((v) => v.sha === pick.value)),
      );
      btn(compare, "Lataa valittu versio", async () => {
        const v = versions.find((item) => item.sha === pick.value);
        if (!v) return;
        try {
          const result = await call("read", {
            id: current.id,
            sha: v.sha,
            name: namePick.value || (v.names || [current.name])[0],
          });
          const bytes = Uint8Array.from(atob(result.data || ""), (c) =>
            c.charCodeAt(0),
          );
          const url = URL.createObjectURL(new Blob([bytes]));
          const link = document.createElement("a");
          link.href = url;
          link.download =
            namePick.value === "original.bin"
              ? current.name
              : namePick.value ||
                (v.names || [current.name || "drive-document"])[0];
          link.click();
          URL.revokeObjectURL(url);
        } catch (e) {
          status(txt(e.message || "Versiota ei voitu ladata."), true);
        }
      });
      btn(compare, "Vertaa nykyiseen tekstiin", async () => {
        const v = versions.find((item) => item.sha === pick.value);
        if (!v) return;
        try {
          const result = await call("read", {
            id: current.id,
            sha: v.sha,
            name: namePick.value,
          });
          const old = new TextDecoder("utf-8", { fatal: true }).decode(
            Uint8Array.from(atob(result.data || ""), (c) => c.charCodeAt(0)),
          );
          showDiff(compare, old, area.value);
        } catch (e) {
          status(txt(e.message || "Versiota ei voitu lukea."), true);
        }
      });
      const diff = add(compare, "pre", "", "drive-diff");
      diff.setAttribute("aria-label", "Versioiden erot");
    }
    function showDiff(parent, a, b) {
      const pre = parent.querySelector(".drive-diff");
      pre.replaceChildren();
      for (const row of compareText(a, b)) {
        const span = document.createElement("span");
        span.className = "drive-diff-" + row.kind;
        span.textContent =
          (row.kind === "added" ? "+ " : row.kind === "removed" ? "− " : "  ") +
          row.text +
          "\n";
        pre.append(span);
      }
    }
    function scheduleAutosave(id, area) {
      clearTimeout(autosaveTimer);
      status("Tallennetaan paikallista luonnosta…", false, "pending");
      autosaveTimer = setTimeout(() => {
        autosaveTimer = null;
        if (!current || current.id !== id) return;
        if (busy) {
          scheduleAutosave(id, area);
          return;
        }
        if (activeArea === area && unsaved.has(id) && unsaved.get(id) !== savedDraft)
          void mutate("draft", area, currentRevision, true);
      }, 500);
    }
    async function mutate(action, area, revision, automatic = false) {
      if (busy || !current) return;
      const id = current.id,
        text = area.value;
      if (action !== "fetch" || unsaved.has(id)) unsaved.set(id, text);
      if (!automatic) area.readOnly = true;
      status(
        action === "publish"
          ? "Julkaistaan ja tarkistetaan alkuperäinen asiakirja…"
          : action === "fetch"
            ? "Haetaan tiedostoa ja tallennetaan Giteaan…"
            : "Tallennetaan…",
        false,
        "pending",
      );
      try {
        const result = await call(action, {
          id,
          text,
          revision,
          ...(global.scratchpadLocal && action === "fetch" ? { preserveDraft: savedDraft != null || unsaved.has(id) } : {}),
        });
        if (
          action === "draft" ||
          action === "save" ||
          action === "publish" ||
          action === "rebase"
        )
          unsaved.delete(id);
        const recovered =
          action === "fetch" &&
          result.versions?.[0]?.kind === "published" &&
          result.draft == null;
        if (recovered && unsaved.get(id) === savedDraft) unsaved.delete(id);
        current = { ...(result.file || current), receipt: result.receipt || current.receipt };
        versions = result.versions || versions;
        savedDraft = result.draft;
        baseVersion = result.baseVersion ?? baseVersion;
        currentRevision = result.revision ?? revision;
        const editedAgain = area.value !== text;
        if (automatic && editedAgain) {
          unsaved.set(id, area.value);
          status("Paikallinen luonnos kuitattu. Uudempi muutos odottaa tallennusta.", false, "pending");
          scheduleAutosave(id, area);
          return true;
        }
        if (automatic && unsaved.get(id) === text) unsaved.delete(id);
        if (!automatic) renderEditor(result.text ?? text, currentRevision);
        status(
          automatic
            ? "Paikallinen luonnos tallennettu tällä laitteella."
            : action === "publish" || recovered
              ? "Julkaisu kuitattu Google Docsissa."
              : action === "save"
                ? "Versio arkistoitu Giteaan."
                : action === "fetch"
                  ? "Drive-lähde tallennettu Giteaan."
                  : action === "rebase"
                    ? "Luonnos sovitettu haettuun lähdeversioon."
                    : "Paikallinen luonnos tallennettu tällä laitteella.",
          false,
          automatic ? "saved" : "confirmed",
        );
        return true;
      } catch (e) {
        area.readOnly = false;
        if (action !== "fetch") unsaved.set(id, area.value);
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
        const message = txt(e.message || "Toimintoa ei voitu tehdä.");
        const unknownPublish = action === "publish" && /ei voitu varmentaa|julkaisu.*epäselvä/i.test(message);
        const publishedArchiveFailed = /Julkaisu varmistettiin Google Docsista, mutta Gitea-tallennus epäonnistui/i.test(message);
        status(
          unknownPublish
            ? "Google Docs -julkaisun tila on epäselvä. Älä julkaise uudelleen. Tarkista julkaistu tiedosto hakemalla se Giteaan."
            : publishedArchiveFailed
              ? "Google Docs -julkaisu on kuitattu, mutta Gitea-arkistointi epäonnistui. Hae julkaistu tiedosto Giteaan."
              : message,
          !unknownPublish,
          unknownPublish ? "unknown" : "error",
          unknownPublish || publishedArchiveFailed ? "Tarkista hakemalla tiedosto Giteaan." : "",
          message,
        );
      }
    }
    if (initialID) void open({ id: initialID });
    else void list("list");
    return {
      list,
      open,
      get hasUnsavedChanges() { return unsaved.size > 0; },
      get files() {
        return files.slice();
      },
    };
  }
  const instances = new WeakMap();
  global.driveChangesPending = root => !!instances.get(root)?.hasUnsavedChanges;
  global.renderDrive = (root, api, initialID) => {
    if (!instances.has(root))
      instances.set(root, createDrive(root, api, initialID));
    else if (initialID) void instances.get(root).open({ id: initialID });
    return instances.get(root);
  };
  if (typeof module !== "undefined")
    module.exports = { compareText, createDrive, fileTypeLabel, isFolder };
})(typeof window !== "undefined" ? window : globalThis);
