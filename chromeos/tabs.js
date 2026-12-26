(() => {
  'use strict';
  const sw = navigator.serviceWorker;
  const menu = document.querySelector('.workspace-menu');
  if (!sw || !menu) return;

  let child;
  const open = document.createElement('button');
  open.type = 'button';
  open.textContent = 'Avaa uusi välilehti';
  open.onclick = () => {
    child = window.open(new URL('./', location.href).href, '_blank');
    menu.open = false;
  };
  menu.querySelector('.workspace-menu-tools').append(open);
  function linkedTab() {
    for (const peer of [child, window.opener]) {
      try {
        if (peer && !peer.closed && peer.location.origin === location.origin &&
            peer.document.querySelector('.workspace-menu')) return peer;
      } catch { /* The other tab has navigated away. */ }
    }
  }
  function markTab(event) {
    if (event.data?.type !== 'SCRATCHPAD_MARK_TAB' || document.hasFocus()) return;
    const prefix = '● Työtila – ';
    if (document.title.startsWith(prefix)) return;
    document.title = prefix + document.title;
    window.addEventListener('focus', () => {
      if (document.title.startsWith(prefix)) document.title = document.title.slice(prefix.length);
    }, {once:true});
  }
  sw.addEventListener('message', markTab);
  window.addEventListener('message', event => {
    if (event.origin === location.origin) markTab(event);
  });
  function otherTab(focus) {
    return new Promise(resolve => {
      if (!sw.controller) return resolve(false);
      const channel = new MessageChannel();
      function finish(result) {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(result);
      }
      const timeout = setTimeout(() => finish(false), 2000);
      channel.port1.onmessage = event => finish(event.data);
      sw.controller.postMessage({type:'SCRATCHPAD_OTHER_TAB', focus}, [channel.port2]);
    });
  }
  function attach(container) {
    const button = document.createElement('button');
    button.type = 'button';
    button.hidden = true;
    button.textContent = 'Siirry avoimeen työtilaan';
    const message = document.createElement('span');
    message.setAttribute('role','status');
    container.append(button, message);
    button.onclick = async () => {
      const peer = linkedTab();
      if (peer) {
        peer.focus();
        // Chrome may ignore focus() without throwing. Check the target before
        // dismissing the menu, and mark the exact tab when switching is denied.
        await new Promise(resolve => setTimeout(resolve, 200));
        try {
          if (peer.document.hasFocus()) {
            menu.open = false;
            return;
          }
          peer.postMessage({type:'SCRATCHPAD_MARK_TAB'}, location.origin);
          message.textContent = 'Valitse selaimesta välilehti, jonka otsikko alkaa merkillä ● Työtila.';
          return;
        } catch { /* The other tab navigated away. */ }
      }
      const result = await otherTab(true);
      message.textContent = result === true ? '' : result === 'marked'
        ? 'Valitse selaimesta välilehti, jonka otsikko alkaa merkillä ● Työtila.'
        : 'Toinen työtila ei ole enää käytettävissä.';
    };
    return async () => {
      message.textContent = '';
      button.hidden = !linkedTab() && !(await otherTab(false));
    };
  }
  const check = attach(menu.querySelector('.workspace-menu-tools'));
  menu.addEventListener('toggle', () => { if (menu.open) void check(); });
  function checkBlock() {
    const block = document.getElementById('local-block');
    if (!block) return;
    observer.disconnect();
    void attach(block)();
  }
  const observer = new MutationObserver(checkBlock);
  observer.observe(document.body, {childList:true});
  checkBlock();
})();
