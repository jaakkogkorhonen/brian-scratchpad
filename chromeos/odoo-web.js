(() => {
  "use strict";
  const DEFAULT_ENDPOINT = "https://gateway.test.gcp.gapps.fi/servers/odoo";
  const DEFAULT_ISSUER = "https://gateway.test.gcp.gapps.fi";
  const retryableReads = new Set(["odoo_get_my_profile", "odoo_get_capabilities", "odoo_search_projects", "odoo_search_tasks"]);
  const PAGE_SIZE = 50;
  const fail = (message, cause) => Object.assign(new Error(message), { cause });

  function createOdooWeb({ read, put, config = {} } = {}) {
    if (typeof read !== "function" || typeof put !== "function") throw new TypeError("read and put are required");
    const endpoint = config.endpoint || DEFAULT_ENDPOINT;
    const issuer = config.issuer || DEFAULT_ISSUER;
    const redirectUri = config.redirectUri || new URL("/callback", location.href).href;
    const callbackOrigin = new URL(redirectUri).origin;
    const relay = config.relay !== false;
    const clientId = config.clientId || "scratchpad";
    const scope = config.scope || "mcp";
    let token = null, expiresAt = 0, mcpSession = null, identity = null, pending = null;
    let requestId = 0;

    function callbackMessage(event) {
      if (!pending || event.origin !== callbackOrigin || event.source !== pending?.popup) return;
      if (event.data?.type !== "scratchpad-odoo-oauth" || event.data.state!==pending.state) return;
      const p = pending; pending = null;
      p.popup.close(); p.resolve(event.data);
    }
    window.addEventListener("message", callbackMessage);

    async function metadata() {
      // The gateway registration and issuer are pinned by the test OAuth config.
      // Browser metadata/CORS probing is attempted only when the caller opts in.
      if (!config.probeMetadata) return { resource: { resource: endpoint }, server: { issuer, authorization_endpoint: issuer + "/authorize", token_endpoint: issuer + "/token", code_challenge_methods_supported: ["S256"] } };
      const resourceURL = new URL("/.well-known/oauth-protected-resource/servers/odoo", issuer);
      const resource = await jsonFetch(resourceURL.href);
      if (!Array.isArray(resource.authorization_servers) || resource.authorization_servers.length !== 1 || resource.authorization_servers[0] !== issuer)
        throw fail("Odoo OAuth issuer did not match the pinned gateway");
      const server = await jsonFetch(new URL("/.well-known/oauth-authorization-server", issuer).href);
      if (server.issuer !== issuer || !server.authorization_endpoint || !server.token_endpoint || !server.code_challenge_methods_supported?.includes("S256"))
        throw fail("Odoo OAuth metadata is incomplete or does not match the gateway");
      return { resource, server };
    }
    async function jsonFetch(url, options = {}) {
      const response = await fetch(url, { cache: "no-store", redirect: "error", ...options });
      const type = response.headers.get("content-type") || "";
      if (!response.ok || !type.includes("json")) throw fail(`Odoo-yhdyskäytävän pyyntö epäonnistui (${response.status})`);
      return response.json();
    }
    const base64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
    async function connect() {
      if(pending) throw fail("Kirjautuminen on jo käynnissä.");
      if (token && identity && Date.now() < expiresAt - 30000) return { connected: true, identity };
      const { server } = await metadata();
      let cid = clientId;
      if (config.dynamicRegistration && server.registration_endpoint) {
        try {
          const registration = await jsonFetch(server.registration_endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_name: "Scratchpad", grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none", redirect_uris: [redirectUri], scope, code_challenge_methods_supported: ["S256"] }) });
          if (typeof registration.client_id === "string" && registration.client_id) cid = registration.client_id;
        } catch { /* use the gateway's registered public client */ }
      }
      const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
      const challenge = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
      const state = base64url(crypto.getRandomValues(new Uint8Array(24)));
      const auth = new URL(server.authorization_endpoint);
      auth.search = new URLSearchParams({ response_type: "code", client_id: cid, redirect_uri: redirectUri, scope, resource: endpoint, code_challenge: challenge, code_challenge_method: "S256", state }).toString();
      const popup = window.open(auth.href, "scratchpad-odoo-oauth", "popup,width=560,height=720");
      if (!popup) throw fail("Salli Odoon kirjautumisikkuna ja yritä uudelleen.");
      const result = await new Promise((resolve, reject) => {
        const timer = setInterval(() => { if (popup.closed && pending) { clearInterval(timer); pending = null; reject(fail("Odoon kirjautumisikkuna suljettiin.")); } }, 500);
        pending = { popup, state, resolve: value => { clearInterval(timer); resolve(value); } };
      });
      if (result.state !== state || !result.code) throw fail("Odoon kirjautumista ei voitu vahvistaa.");
      const form = new URLSearchParams({ grant_type: "authorization_code", client_id: cid, code: result.code, redirect_uri: redirectUri, code_verifier: verifier, resource: endpoint });
      const received = await (relay ? jsonFetch("/relay/odoo/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form }) : jsonFetch(server.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form }));
      if (typeof received.access_token !== "string") throw fail("Odoon valtuutus puuttuu.");
      identity=null; token = received.access_token; expiresAt = Date.now() + (Number(received.expires_in) || 3600) * 1000;
      mcpSession = null;
      await mcp("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "scratchpad", version: "1.0" } });
      await mcp("notifications/initialized", {});
      const profile = await callTool("odoo_get_my_profile", {});
      const stable = profile?.user?.id;
      if (!stable) { disconnect(); throw fail("Odoo-profiilista puuttuu käyttäjätunniste."); }
      const nextIdentity = JSON.stringify([profile.company?.id,stable]);
      const bound = await read("odoo-web-identity");
      if (bound && bound !== nextIdentity) { disconnect(); throw fail("Odoo-tili vaihtui. Avaa erillinen Chrome-profiili."); }
      if (!bound) await put("odoo-web-identity", nextIdentity);
      identity=nextIdentity;
      return { connected: true, identity };
    }
    async function mcp(method, params = {}, retried = false) {
      if (!token || Date.now() >= expiresAt) throw fail("Yhdistä Odoohon uudelleen.");
      const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
      if (mcpSession) headers["Mcp-Session-Id"] = mcpSession;
      const notification = method.startsWith("notifications/");
      const envelope = { jsonrpc: "2.0", ...(notification ? {} : { id: ++requestId }), method, params };
      const response = relay
        ? await fetch("/relay/odoo/mcp", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(mcpSession ? { "Mcp-Session-Id": mcpSession } : {}) }, cache: "no-store", redirect:"error", body: JSON.stringify(envelope) })
        : await fetch(endpoint, { method: "POST", headers, cache: "no-store", redirect: "error", body: JSON.stringify(envelope) });
      // A gateway can fail after forwarding the request. Never replay a write.
      if (response.status === 502 && !retried && method === "tools/call" && retryableReads.has(params.name)) {
        const session = mcpSession;
        await response.body?.cancel().catch(() => {});
        await new Promise(resolve => setTimeout(resolve, 350 + Math.random() * 300));
        if (headers.Authorization !== `Bearer ${token}` || session !== mcpSession) throw fail("Odoo-yhteys vaihtui. Päivitä luettelo uudelleen.");
        return mcp(method, params, true);
      }
      if(response.status===401)disconnect();
      if (!response.ok) throw fail(`Odoo-pyyntö epäonnistui (${response.status}).`);
      mcpSession = response.headers.get("mcp-session-id") || mcpSession;
      const text = await response.text();
      if (notification && !text) return null;
      let payload;
      if ((response.headers.get("content-type") || "").includes("text/event-stream")) {
        const events = text.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trim());
        payload = JSON.parse(events.at(-1) || "{}");
      } else payload = JSON.parse(text);
      if (payload.error) throw fail("Odoo palautti virheen.");
      return payload.result;
    }
    async function callTool(name, args) {
      const result = (await mcp("tools/call", { name, arguments: args })) || {};
      if (result.isError) throw fail(`Odoo-haku epäonnistui.`);
      if (result.structuredContent != null) return result.structuredContent;
      for (const item of result.content || []) if (item.type === "text") { try { return JSON.parse(item.text); } catch {} }
      throw fail(`Odoo-haku ei palauttanut odotettuja tietoja.`);
    }
    async function pages(tool, args) {
      const rows = []; let offset = 0;
      for (;;) {
        const result = await callTool(tool, { ...args, limit: PAGE_SIZE, offset });
        if (Array.isArray(result)) return rows.concat(result);
        const page = result?.items ?? result?.results ?? result?.records;
        if (!Array.isArray(page)) throw fail(`Odoo palautti virheellisen tulossivun.`);
        rows.push(...page);
        const next = result.next_offset;
        if (next == null) return rows;
        if (!Number.isInteger(next) || next <= offset) throw fail("Odoon seuraava tulossivu ei ole kelvollinen.");
        offset = next;
      }
    }
    async function catalog() {
      if (!token || !identity || Date.now() >= expiresAt) await connect();
      const profile = await callTool("odoo_get_my_profile", {});
      const caps = await callTool("odoo_get_capabilities", {});
      if (!profile?.user?.id || JSON.stringify([profile.company?.id,profile.user.id])!==identity || !caps) throw fail("Odoo-profiilia ja käyttöoikeuksia ei voitu vahvistaa.");
      const owner={userId:profile.user.id,companyId:profile.company?.id,employeeId:profile.employee?.id,company:profile.company?.name,employee:profile.employee?.name};
      if(![owner.companyId,owner.userId,owner.employeeId].every(v=>Number.isSafeInteger(v)&&v>0))throw fail("Odoo-profiili on puutteellinen.");
      const employee=await read("odoo-web-employee");
      if(employee && employee!==owner.employeeId)throw fail("Työntekijä vaihtui. Avaa erillinen Chrome-profiili.");
      if(!employee)await put("odoo-web-employee",owner.employeeId);
      const projectRows = await pages("odoo_search_projects", {}), taskRows = await pages("odoo_search_tasks", {});
      const projects = new Map();
      for (const row of projectRows) if (Number.isInteger(row.id) && row.id > 0 && typeof row.name === "string" && row.name.trim()) projects.set(row.id, { id: row.id, name: row.name, customer: ref(row.customer)?.name || "", tasks: [] });
      for (const row of taskRows) {
        const p = ref(row.project);
        if (!Number.isInteger(row.id) || row.closed !== false || !p || !projects.has(p.id) || typeof row.name !== "string" || !row.name.trim()) continue;
        projects.get(p.id).tasks.push({ id: row.id, name: row.name, project: p, closed: false });
      }
      for (const p of projects.values()) p.tasks.sort((a,b) => a.name.localeCompare(b.name) || a.id-b.id);
      return { environment: "odoo_test", owner, projects: [...projects.values()].sort((a,b) => a.name.localeCompare(b.name) || a.id-b.id) };
    }
    function ref(value) { return value && Number.isInteger(value.id) && typeof value.name === "string" ? { id: value.id, name: value.name } : null; }
    function disconnect() { token = null; expiresAt = 0; mcpSession = null; identity = null; }
    async function publish({action, entry, owner, preview, odooId}, savePending) {
      if (!token || !identity || Date.now() >= expiresAt) await connect();
      const accountToken=token;
      const check = p => [p?.company?.id,p?.user?.id,p?.employee?.id].every((v,i) =>
        Number.isSafeInteger(v) && v>0 && v===[owner.companyId,owner.userId,owner.employeeId][i]);
      if (!check(await callTool("odoo_get_my_profile", {}))) throw fail("Palaa alkuperäiselle Odoo-tilille.");
      if (action !== "verify") {
        const review = await callTool("odoo_preview_timesheet", {entry});
        if (!check(review.profile) || !review.preview_id || review.blockers?.length || review.duplicate_ids?.length ||
            !Object.keys(entry).every(k => review.entry?.[k] === entry[k]) ||
            review.project?.id !== entry.project_id || (review.task?.id ?? null) !== entry.task_id)
          return {status:"blocked",message:"Tarkista työntekijä, kohdistus ja mahdollinen kaksoiskirjaus."};
        const refs=[review.profile.company,review.profile.employee,review.project,review.project.customer,review.task];
        const message=[...refs.filter(Boolean).map(r=>r.name),entry.date,entry.minutes+" min",entry.description].join(" · ");
        if(action==="preview") return {status:"ready",message};
        if(action!=="commit" || preview!==message) throw fail("Kohde muuttui. Esikatsele uudelleen.");
        await savePending(0);
        if(token!==accountToken)throw fail("Yhteys vaihtui. Tarkista kirjaus.");
        const created=await callTool("odoo_create_timesheet",{entry,preview_id:review.preview_id});
        if(!Number.isSafeInteger(created.id)||created.id<=0)throw fail("Tarkista kirjaus Odoosta.");
        odooId=created.id;
        await savePending(odooId);
      }
      if(token!==accountToken)throw fail("Yhteys vaihtui. Tarkista kirjaus.");
      const report=await callTool("odoo_list_my_timesheets",{start_date:entry.date,end_date:entry.date});
      const found=report.entries.filter(r=>(!odooId||r.id===odooId) && r.id>0 && r.date===entry.date &&
        r.minutes===entry.minutes && r.description.trim()===entry.description && r.project.id===entry.project_id &&
        (r.task?.id??null)===entry.task_id);
      if(found.length!==1)return {status:"pending",odooId,message:"Tarkista epäselvä kirjaus."};
      return {status:"confirmed",odooId:found[0].id,message:"Tarkistettu Odoosta · "+found[0].project.name+" · "+entry.date+" · "+entry.minutes+" min"};
    }
    return { connect, disconnect, catalog, publish };
  }
  window.createOdooWeb = createOdooWeb;
})();
