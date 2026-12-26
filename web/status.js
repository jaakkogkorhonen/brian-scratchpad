'use strict';
window.scratchStatus = {
  render(host, {state, message, action, detail}) {
    host.classList.add('scratch-status');
    host.dataset.state = state;
    host.setAttribute('role','status');
    host.setAttribute('aria-live','polite');
    host.setAttribute('aria-atomic','true');
    host.textContent = [message, action].filter(Boolean).join(' ');
    if (detail) {
      const more = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = 'Lisätiedot';
      more.append(title, String(detail));
      host.append(more);
    }
  },
  draft(host, state) {
    if (state === 'idle') return;
    this.render(host, {
      state,
      message: {saved:'Luonnos tallessa tällä laitteella.', pending:'Tallennetaan luonnosta…',
        error:'Luonnos tallentamatta. Kopioi muutokset talteen ennen uudelleenavausta.'}[state]
    });
  }
};
