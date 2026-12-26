(() => {
  "use strict";
  const params = new URLSearchParams(location.search);
  const message = { type: "scratchpad-odoo-oauth", code: params.get("code"), state: params.get("state"), error: params.get("error") };
  if (window.opener) window.opener.postMessage(message, location.origin);
  document.querySelector("p").textContent = message.code ? "Sign-in complete. You can close this window." : "Odoo sign-in did not complete. You can close this window.";
  history.replaceState(null, "", location.pathname);
})();
