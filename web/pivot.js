(() => {
  'use strict';
  // The dialog keeps the source editor mounted, including its cursor and scroll position.
  window.openNotePivot = async function({area, kind, selection, prepare, api, notice, onSaved}) {
    const drafts = window.workspaceDrafts;
    const dialog = document.createElement('dialog');
    dialog.className = 'note-pivot-dialog';
    const add = (parent, tag, content = '') => {
      const node = document.createElement(tag);
      node.textContent = content;
      parent.append(node);
      return node;
    };
    const action = (parent, name, fn, primary = false) => {
      const button = add(parent, 'button', name);
      button.type = 'button';
      button.className = 'button ' + (primary ? 'primary' : 'secondary');
      button.onclick = fn;
      return button;
    };
    const title = window.workspaceLabel(kind);
    dialog.setAttribute('aria-label', title);
    const heading = add(dialog, 'h2', title);
    const message = add(dialog, 'p', 'Valmistellaan paikallista luonnosta…');
    message.setAttribute('role','status');
    let busy = true;
    const close = () => {
      if (!busy) dialog.close();
    };
    dialog.oncancel = event => { if (busy) event.preventDefault(); };
    dialog.onclose = () => {
      dialog.remove();
      if (area.isConnected && area.getClientRects().length) window.restoreNoteSelection(area, selection);
    };
    document.body.append(dialog);
    dialog.showModal();
    try {
      if (!selection.text.trim()) throw Error('Kirjoita tai valitse ensin tekstiä.');
      const source = await prepare();
      if (!source?.id) throw Error('Alkuperäistä kirjausta ei voitu tallentaa. Tarkista tiedot.');
      const seed = window.selectedDerivative(source, kind, selection.text);
      const records = await api('/api/workspace');
      const matches = row => row.sourceId === source.id && row.kind === kind && row.body === seed.body;
      const previous = records.find(matches);
      const draft = drafts.forms().find(([,v]) => !v.record.id && matches(v.record));
      const key = draft?.[0] || 'workspace:form:' + crypto.randomUUID();
      const record = draft?.[1].record || seed;
      message.textContent = 'Lähde · ' + source.title;
      busy = false;
      const edit = () => {
        dialog.replaceChildren(heading, message);
        const form = add(dialog,'form');
        const fields = {};
        const input = (field, text, type='text') => {
          const label = add(form,'label',text);
          const control = add(label,type === 'textarea' ? 'textarea' : 'input');
          if (type !== 'textarea') control.type = type;
          control.className = 'line-input';
          control.value = record[field] || '';
          fields[field] = control;
          return control;
        };
        input('title','Aihe').required = true;
        input('body',kind === 'hours' ? 'Työkuvaus' : 'Valittu teksti','textarea').rows = 4;
        if (['task','promise'].includes(kind)) input('due','Määräpäivä','date');
        if (['topic','promise'].includes(kind)) {
          input('person','Henkilö').placeholder = 'Nimi tai työosoite';
          add(form,'p','Käytä kalenterin sähköpostiosoitetta, jos haluat asian näkyvän Aamudailyssa.');
        }
        if (kind === 'correction') input('customer','Asiakas');
        if (kind === 'hours') {
          input('date','Työpäivä','date');
          input('project','Projekti');
          const minutes = input('minutes','Toteutuneet minuutit','number');
          minutes.min = '0'; minutes.max = '1440';
        }
        const status = add(form,'p','Luonnos säilyy tällä laitteella myös palatessasi lähteeseen. Mitään ei lähetetä.');
        status.setAttribute('role','status');
        status.dataset.draftKey = key;
        const footer = add(form,'div');
        const save = action(footer,'Tallenna kirjauksiin',null,true);
        save.type = 'submit';
        action(footer,'Palaa lähteeseen',close);
        action(footer,'Hylkää luonnos', async () => {
          if (busy) return;
          busy = form.inert = true;
          try {
            drafts.put(key,null);
            await drafts.settle([key]);
            busy = false;
            close();
          } catch {
            status.textContent = 'Luonnoksen poisto epäonnistui. Yritä uudelleen.';
          } finally { busy = form.inert = false; }
        });
        const stash = () => {
          for (const [k,v] of Object.entries(fields))
            record[k] = k === 'minutes' ? Number(v.value) || 0 : v.value;
          drafts.put(key,{record,mode:'form'});
        };
        form.oninput = stash;
        stash();
        fields.title.focus();
        form.onsubmit = async event => {
          event.preventDefault();
          if (busy) return;
          if (!fields.title.value.trim()) { fields.title.focus(); return; }
          busy = form.inert = true;
          try {
            stash();
            await drafts.settle([key]);
            const saved = await api('/api/workspace',{method:'POST',body:JSON.stringify(record)});
            drafts.put(key,null);
            onSaved?.(saved);
            busy = false;
            close();
            notice(title + ' tallennettu kirjauksiin. Alkuperäinen teksti säilyi.');
          } catch {
            status.textContent = 'Tallennus epäonnistui. Tarkista tiedot ja yritä uudelleen.';
          } finally { busy = form.inert = false; }
        };
      };
      if (previous && !draft) {
        add(dialog,'p','Tästä tekstistä on jo tehty kirjaus.');
        add(dialog,'strong',previous.title);
        const footer = add(dialog,'div');
        action(footer,'Palaa lähteeseen',close);
        action(footer,'Tee toinen',edit);
        action(footer,'Avaa kirjaus',() => { close(); window.openWorkspace(previous); });
      } else edit();
    } catch (error) {
      busy = false;
      message.textContent = error.message || 'Luonnoksen avaaminen epäonnistui.';
      action(dialog,'Palaa lähteeseen',close);
    }
  };
})();
