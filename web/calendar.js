(() => {
  'use strict';

  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  const formatTime = (value, allDay) => {
    if (!value) return '';
    if (allDay) {
      const datePart = String(value).slice(0, 10);
      const date = new Date(`${datePart}T12:00:00`);
      return new Intl.DateTimeFormat('fi-FI', { day: 'numeric', month: 'short' }).format(date);
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('fi-FI', { hour: '2-digit', minute: '2-digit' }).format(date);
  };

  const formatVerified = (value) => {
    if (!value) return 'Päivää ei ole vielä haettu';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return `Varmennettu ${value}`;
    return `Varmennettu ${new Intl.DateTimeFormat('fi-FI', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date)}`;
  };

  const kindLabel = (kind) => ({ waiting:'Odotan vastausta',topic:'Ota puheeksi',mine:'Minä lupasin',theirs:'Kollega lupasi',promise: 'Sovittu', commitment: 'Sovittu', decision: 'Päätös', blocker: 'Este', question: 'Avoin kysymys', open: 'Avoin aihe', follow_up: 'Jatkotoimi' }[String(kind || '').toLocaleLowerCase('fi')] || (kind || 'Aihe'));
  const commitmentKind = (kind) => ['mine','theirs','promise', 'commitment', 'decision', 'sovittu', 'päätös'].includes(String(kind || '').toLocaleLowerCase('fi'));

  window.renderCalendar = function renderCalendar(container, ctx) {
    const date = ctx.date || new Intl.DateTimeFormat('sv-SE').format(new Date());
    const selectedDate = date;
    container.replaceChildren();
    const section = node('section', 'panel calendar-panel');
    const header = node('div', 'panel-heading calendar-heading');
    const titleBlock = node('div');
    titleBlock.append(node('h2', '', 'Päivän tapaamiset'), node('p', 'calendar-caption', 'Tapaamisten aiheet ja sovitut jatkotoimet.'));
    const controls = node('div', 'calendar-controls');
    const freshness = node('span', 'calendar-freshness', 'Haetaan päivän tapaamisia…');
    const refresh = node('button', 'button secondary calendar-refresh', 'Päivitä kalenteri');
    refresh.type = 'button';
    controls.append(freshness, refresh);
    header.append(titleBlock, controls);
    const statusHost = node('div', 'calendar-status');
    const body = node('div', 'calendar-events');
    const holidayInfo = node('div','calendar-caption');
    section.append(header, statusHost, holidayInfo, body);
    container.append(section);

    let latestData = null;
    let generation = 0;
    let disposed = false;
    let refreshInFlight = false;
    const renderStatus = (data, origin, failure = false) => {
      const verified = formatVerified(data?.verifiedAt);
      const verifiedDetail = verified.replace(/^Varmennettu\s*/, '').replace('Päivää ei ole vielä haettu', 'aikaa ei ilmoitettu');
      if (failure || data?.error) {
        const lastLocal = latestData?.verifiedAt ? formatVerified(latestData.verifiedAt).replace(/^Varmennettu\s*/, '') : '';
        freshness.textContent = lastLocal
          ? `Käytössä aiemmin haettu kalenteritieto · ${lastLocal}`
          : 'Kalenteritietoa ei ole vielä haettu.';
        window.scratchStatus?.render(statusHost, {
          state: 'error',
          message: lastLocal ? 'Kalenterin päivitys ei onnistunut. Näytössä ovat viimeksi tällä laitteella haetut tiedot.' : 'Kalenterin tietoja ei saatu haettua.',
          action: 'Tarkista yhteys ja yritä uudelleen.'
        });
      } else if (!data?.verifiedAt) {
        freshness.textContent = 'Kalenteripäivää ei ole vielä haettu.';
        window.scratchStatus?.render(statusHost, {
          state: 'unknown',
          message: 'Tämän päivän kalenteritietoa ei ole vielä saatavilla.',
          action: 'Päivitä kalenteri, kun haluat hakea tiedot.'
        });
      } else {
        if (origin === 'refresh' || origin === 'verified') {
          freshness.textContent = `Haettu lähdekalenterista · ${verifiedDetail}`;
          window.scratchStatus?.render(statusHost, { state: 'confirmed', message: 'Kalenteritiedot päivitettiin.' });
        } else {
          freshness.textContent = `Paikallinen kalenteritieto · ${verifiedDetail}`;
          window.scratchStatus?.render(statusHost, { state: 'saved', message: 'Näytössä tällä laitteella oleva kalenteritieto.' });
        }
      }
    };

    const renderData = (data, origin = 'cache', failure = '') => {
      if (data && (Array.isArray(data.events) || data.verifiedAt)) latestData = data;
      const shown = latestData || data || {};
      holidayInfo.replaceChildren();
      if (!window.scratchpadLocal || window.scratchpadWebConfig?.bridge === false) {
        if (shown.holidayWarning) holidayInfo.append(node('p','calendar-error',shown.holidayWarning));
        const source = shown.holidays;
        if (source) {
          const details = node('details');
          const label = source.days.includes(selectedDate) ? 'Valittu päivä on pyhäpäivä. ' : '';
          details.append(node('summary','',label+'Pyhäpäivät '+selectedDate.slice(0,4)+' · Google Kalenteri · '+formatVerified(source.verifiedAt)));
          details.append(node('p','',source.days.map(day=>formatTime(day,true)).join(' · ')));
          holidayInfo.append(details);
        } else holidayInfo.append(node('p','','Vuoden pyhäpäiviä ei ole haettu. Valitse Päivitä kalenteri.'));
      }
      ctx.onCalendar?.(shown);
      renderStatus(shown, origin, Boolean(failure));
      body.replaceChildren();
      const events = Array.isArray(shown.events) ? shown.events : [];
      if (!events.length) {
        const empty = node('div', 'calendar-empty');
        empty.append(node('span', 'calendar-empty-mark', '◷'), node('strong', '', shown.verifiedAt ? 'Ei tapaamisia tälle päivälle' : 'Kalenteripäivää ei ole ladattu'), node('p', '', (failure || shown.error || !shown.verifiedAt) ? 'Kalenteria ei saatu luettua. Päivitä tiedot tai tarkista yhteys.' : 'Valitulle päivälle ei löytynyt tapaamisia.'));
        body.append(empty);
        return;
      }
      events.forEach((event) => {
        const card = node('article', 'calendar-event');
        const time = node('div', 'calendar-event-time');
        const dayOf = value=>new Intl.DateTimeFormat('sv-SE').format(new Date(value));
        const stamp = value=>dayOf(value)===selectedDate ? formatTime(value,false) : formatVerified(value).replace('Varmennettu ','');
        const timeText = event.allDay ? 'Koko päivä' : [stamp(event.start),stamp(event.end)].filter(Boolean).join('–');
        time.append(node('span', 'calendar-time-label', timeText || 'Aika ei tiedossa'));
        const content = node('div', 'calendar-event-content');
        content.append(node('h3', '', event.title || 'Nimetön tapaaminen'));
        const attendees = Array.isArray(event.attendees) ? event.attendees : [];
        if(window.openWorkspace && event.id) {
          const pivot=node('button','text-button','Kirjaa tapaamisen muistiinpanot →');
          pivot.type='button';
          pivot.onclick=()=>window.openWorkspace(workspaceSource.calendar({...event,date:selectedDate,verifiedAt:shown.verifiedAt}),'meeting');
          content.append(pivot);
        }
        if (!attendees.length) content.append(node('p', 'calendar-no-attendees', 'Tapaamiselle ei ole ilmoitettu osallistujia.'));
        attendees.forEach((attendee) => {
          const person = node('section', 'calendar-person');
          const personHeading = node('div', 'calendar-person-heading');
          const personName = attendee.name || attendee.email || 'Osallistuja';
          personHeading.append(node('strong', '', personName));
          if (attendee.email && typeof ctx.catchup === 'function') {
            const catchup = node('button', 'text-button calendar-catchup', `Avaa ${personName}`);
            catchup.type = 'button';
            catchup.setAttribute('aria-label', `Avaa kollega ${personName}`);
            catchup.addEventListener('click', () => ctx.catchup(attendee.email));
            personHeading.append(catchup);
          }
          person.append(personHeading);
          const context = Array.isArray(attendee.context) ? attendee.context.filter((line) => typeof line === 'string' && line.trim()) : [];
          if (context.length) {
            const contextList = node('ul', 'calendar-attendee-context');
            context.forEach((line) => contextList.append(node('li', '', line)));
            person.append(contextList);
          }
          const topics = Array.isArray(attendee.topics) ? attendee.topics : [];
          const promises = topics.filter((topic) => commitmentKind(topic.kind));
          const openTopics = topics.filter((topic) => !commitmentKind(topic.kind));
          const addTopicGroup = (label, values, groupClass) => {
            if (!values.length) return;
            const group = node('div', `calendar-topic-group ${groupClass}`);
            group.append(node('h4', '', label));
            const list = node('ul', 'calendar-topic-list');
            values.forEach((topic) => {
              const row = node('li', 'calendar-topic');
              const title = node('span', 'calendar-topic-kind', kindLabel(topic.kind));
              const details = node('span', 'calendar-topic-body', topic.body || 'Aihetta ei kuvattu');
              row.append(title, details);
              if (topic.due) row.append(node('span', 'calendar-topic-due', `Määräaika ${topic.due}`));
              list.append(row);
            });
            group.append(list);
            person.append(group);
          };
          if (!topics.length) person.append(node('p', 'calendar-no-topics', 'Ei kirjattuja avoimia aiheita tai lupauksia.'));
          addTopicGroup('Sovitut asiat ja lupaukset', promises, 'commitments');
          addTopicGroup('Avoimet aiheet', openTopics, 'open-topics');
          content.append(person);
        });
        card.append(time, content);
        body.append(card);
      });
    };

    const urlForDate = (method) => `/api/calendar${method === 'POST' ? '/refresh' : ''}?date=${encodeURIComponent(selectedDate)}`;
    const load = async () => {
      const current=++generation;

      refresh.disabled = true;
      if (!latestData) body.replaceChildren(node('p', 'calendar-loading', 'Haetaan valitun päivän kalenteria…'));
      titleBlock.querySelector('.calendar-caption').textContent = `Kalenteripäivä ${selectedDate}`;
      try {
        const data = await ctx.api(urlForDate('GET'), { method: 'GET' });
        if(current!==generation)return;
        renderData(data || {},ctx.plan.verified==='yes'?'verified':'cache',ctx.plan.warning||'');
      } catch (error) {
        if(current!==generation)return;
        renderData({}, 'cache', 'failed');
      } finally { if(current===generation)refresh.disabled = false; }
    };
    const refreshCalendar = async () => {
      if (disposed || !section.isConnected || section.closest('[hidden]') || refreshInFlight) return;
      refreshInFlight = true;
      const current=++generation;
      refresh.disabled = true;
      freshness.textContent = 'Päivitetään kalenteria…';
      window.scratchStatus?.render(statusHost, { state: 'pending', message: 'Haetaan uusimmat kalenteritiedot.' });
      try {
        const result = await ctx.api(urlForDate('POST'), { method: 'POST', body: '{}' });
        if(current===generation) {
          renderData(result || {}, 'refresh');
          if (ctx.canSwitch?.()) {
            const today = new Intl.DateTimeFormat('sv-SE').format(new Date());
            const next = await ctx.api('/api/workday?date='+(ctx.manualDate ? selectedDate+'&exact=1' : today));
            if (next.date!==selectedDate && ctx.canSwitch() && current===generation) {
              await ctx.api('/api/calendar/refresh?date='+next.date+'&followUp=1', {method:'POST',body:'{}',followUp:true});
              if (ctx.canSwitch() && current===generation) ctx.changeDate('');
            } else if (ctx.canSwitch() && current===generation && !result.holidayWarning &&
                       (next.previous!==ctx.plan.previous || next.next!==ctx.plan.next)) {
              ctx.changeDate(ctx.manualDate ? selectedDate : '');
            }
          }
        }
      } catch (error) {
        if(current!==generation)return;
        renderData(error.data && Array.isArray(error.data.events) ? error.data : {}, 'cache', 'failed');
      } finally { refreshInFlight = false; if(current===generation)refresh.disabled = false; }
    };
    refresh.addEventListener('click', () => { void refreshCalendar(); });

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      generation += 1;
      observer?.disconnect();
    };
    const observer = new MutationObserver(() => {
      if (!section.isConnected) dispose();
      // Calendar reads stay local. A Google refresh only follows the button click.
    });
    if (document.documentElement) observer.observe(document.documentElement, { childList: true, subtree: true });
    void load();
  };
})();
