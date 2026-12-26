(() => {
  "use strict";
  const params = new URLSearchParams(location.search);
  const message = { type: "scratchpad-odoo-oauth", code: params.get("code"), state: params.get("state"), error: params.get("error") };
  if (window.opener) window.opener.postMessage(message, location.origin);
  document.querySelector("p").textContent = message.code ? "Palaa Scratchpadiin tarkistamaan yhteyden tila." : "Odoo-kirjautuminen jäi kesken. Voit sulkea ikkunan.";
  history.replaceState(null, "", location.pathname);
})();
