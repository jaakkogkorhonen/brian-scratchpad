(() => {
  'use strict';
  window.setupSettings = async (api) => {
    const profile = document.querySelector('#settings-profile');
    const repo = document.querySelector('#settings-gitea-repo');
    const button = document.querySelector('#settings-save');
    const status = document.querySelector('#settings-status');
    const guidance = document.querySelector('#settings-guidance');
    if (!profile || !repo || !button || !status || !guidance) return;
    const show = value => {
      profile.textContent = [value.profile || 'default', value.version && 'Scratchpad ' + value.version].filter(Boolean).join(' · ');
      repo.value = value.giteaRepo || '';
      guidance.hidden = !!value.giteaRepo;
    };
    try { show(await api('/api/settings')); }
    catch (error) { profile.textContent = 'Asetuksia ei saatu ladattua'; status.textContent = error.message; }
    button.addEventListener('click', async () => {
      button.disabled = true;
      status.textContent = 'Tallennetaan…';
      try {
        show(await api('/api/settings', {method:'PUT', body:JSON.stringify({giteaRepo:repo.value})}));
        status.textContent = 'Gitea-asetus tallennettu tähän profiiliin.';
      } catch (error) {
        status.textContent = error.message;
      } finally { button.disabled = false; }
    });
  };
})();
