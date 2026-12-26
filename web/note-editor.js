(function () {
  "use strict";

  const allKinds = [
    ["task", "Tehtävä"],
    ["promise", "Lupaus"],
    ["topic", "Puheeksi otettava aihe"],
    ["correction", "Korjaus"],
    ["document", "Asiakirja"],
    ["hours", "Tunnit"],
  ];
  const privateKinds = new Set(["task", "promise", "topic"]);
  const attachments = new WeakMap();

  function selectionFor(textarea) {
    const text = textarea.value || "";
    let start = Number.isInteger(textarea.selectionStart) ? textarea.selectionStart : 0;
    let end = Number.isInteger(textarea.selectionEnd) ? textarea.selectionEnd : start;
    if (start === end) {
      start = 0;
      end = text.length;
    }
    return { text: text.slice(start, end), start, end, scrollTop: textarea.scrollTop || 0 };
  }

  function restoreNoteSelection(textarea, selection) {
    if (!textarea || !selection) return;
    const length = (textarea.value || "").length;
    const start = Math.max(0, Math.min(length, Number(selection.start) || 0));
    const end = Math.max(start, Math.min(length, Number(selection.end) || start));
    textarea.focus({ preventScroll: true });
    try { textarea.setSelectionRange(start, end); } catch (_) { /* detached or unsupported control */ }
    textarea.scrollTop = Math.max(0, Number(selection.scrollTop) || 0);
  }

  function attachNoteEditor(textarea, options) {
    if (!textarea || typeof textarea.insertAdjacentElement !== "function") {
      throw new TypeError("attachNoteEditor expects a textarea element");
    }
    options = options || {};
    const existing = attachments.get(textarea);
    if (existing) return existing.restore;

    const controls = document.createElement("div");
    controls.className = "note-pivot-controls";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Jatka tästä kirjauksesta");
    const label = document.createElement("span");
    label.className = "note-pivot-label";
    label.textContent = "Jatka tästä";
    controls.appendChild(label);

    const buttons = [];
    let pending = false;
    let lastSelection = selectionFor(textarea);
    function isPrivateText() {
      return typeof options.privateText === "function" ? !!options.privateText() : !!options.privateText;
    }
    function isDisabled() {
      const optionDisabled = typeof options.disabled === "function" ? !!options.disabled() : !!options.disabled;
      return pending || optionDisabled || textarea.disabled || textarea.readOnly;
    }
    function renderButtons() {
      const wanted = isPrivateText() ? allKinds.filter(([kind]) => privateKinds.has(kind)) : allKinds;
      const current = buttons.map((button) => button.dataset.kind);
      if (current.length === wanted.length && wanted.every(([kind], index) => current[index] === kind)) {
        buttons.forEach((button) => { button.disabled = isDisabled(); });
        return;
      }
      buttons.splice(0).forEach((button) => button.remove());
      for (const [kind, name] of wanted) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "note-pivot-button";
        button.dataset.kind = kind;
        button.textContent = name;
        button.setAttribute("aria-label", `Jatka tästä: ${name}`);
        button.disabled = isDisabled();
        button.addEventListener("pointerdown", () => { lastSelection = selectionFor(textarea); });
        button.addEventListener("click", () => {
          renderButtons();
          if (isDisabled() || (isPrivateText() && !privateKinds.has(kind))) return;
          const selection = selectionFor(textarea);
          lastSelection = selection;
          pending = true;
          buttons.forEach((item) => { item.disabled = true; });
          let result;
          try {
            result = typeof options.onPivot === "function" ? options.onPivot(kind, selection) : undefined;
          } catch (error) {
            pending = false;
            renderButtons();
            throw error;
          }
          Promise.resolve(result).catch((error) => {
            controls.dataset.error = "true";
            controls.setAttribute("aria-label", `Jatkaminen epäonnistui: ${error && error.message ? error.message : "yritä uudelleen"}`);
          }).finally(() => {
            pending = false;
            renderButtons();
          });
        });
        buttons.push(button);
        controls.appendChild(button);
      }
    }
    renderButtons();
    ["select", "keyup", "click", "input"].forEach((eventName) => {
      textarea.addEventListener(eventName, () => { lastSelection = selectionFor(textarea); });
    });
    textarea.addEventListener("focus", () => {
      lastSelection = selectionFor(textarea);
      renderButtons();
    });
    const wrappingLabel = textarea.parentElement && textarea.parentElement.tagName === "LABEL"
      ? textarea.parentElement
      : textarea;
    wrappingLabel.insertAdjacentElement("afterend", controls);

    const restore = (selection) => restoreNoteSelection(textarea, selection || lastSelection);
    restore.refresh = renderButtons;
    attachments.set(textarea, { controls, restore });
    return restore;
  }

  window.attachNoteEditor = attachNoteEditor;
  window.restoreNoteSelection = restoreNoteSelection;
})();
