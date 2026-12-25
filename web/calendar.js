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

  const kindLabel = (kind) => ({ topic:'Ota puheeksi',mine:'Minä lupasin',theirs:'Kollega lupasi',promise: 'Sovittu', commitment: 'Sovittu', decision: 'Päätös', blocker: 'Este', question: 'Avoin kysymys', open: 'Avoin aihe', follow_up: 'Jatkotoimi' }[String(kind || '').toLocaleLowerCase('fi')] || (kind || 'Aihe'));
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
    const errorBox = node('div', 'calendar-error'); errorBox.hidden = true;
    const body = node('div', 'calendar-events');
    section.append(header, errorBox, body);
    container.append(section);

    let latestData = null;
    let lastAttemptAt = 0;
    let generation = 0;
    let disposed = false;
    let refreshInFlight = false;
    const renderStatus = (data, origin, failure = '') => {
      const verified = formatVerified(data?.verifiedAt);
      const verifiedDetail = verified.replace(/^Varmennettu\s*/, '').replace('Päivää ei ole vielä haettu', 'aikaa ei ilmoitettu');
      const explicitLive = origin === 'verified';
      if (failure) {
        const action = origin === 'refresh' ? 'Päivitys epäonnistui' : 'Kalenterin haku epäonnistui';
        freshness.textContent = `${action} · ${latestData ? 'näytetään välimuistissa oleva tieto' : 'kalenteritietoa ei ole saatavilla'}`;
        errorBox.textContent = failure;
        errorBox.hidden = false;
      } else if (data?.error) {
        freshness.textContent = `Kalenterivirhe · ${latestData ? 'näytetään välimuistissa oleva tieto' : 'tietoja ei ole saatavilla'}`;
        errorBox.textContent = data.error;
        errorBox.hidden = false;
      } else {
        errorBox.hidden = true;
        if (origin === 'refresh' || explicitLive) freshness.textContent = `Varmennettu lähdekalenterista · ${verifiedDetail}`;
        else freshness.textContent = `Välimuistissa · ${verifiedDetail}`;
      }
    };

    const renderData = (data, origin = 'cache', failure = '') => {
      if (data && (Array.isArray(data.events) || data.verifiedAt)) latestData = data;
      const shown = latestData || data || {};
      renderStatus(shown, origin, failure);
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
        if (!attendees.length) content.append(node('p', 'calendar-no-attendees', 'Tapaamiselle ei ole ilmoitettu osallistujia.'));
        attendees.forEach((attendee) => {
          const person = node('section', 'calendar-person');
          const personHeading = node('div', 'calendar-person-heading');
          const personName = attendee.name || attendee.email || 'Osallistuja';
          personHeading.append(node('strong', '', personName));
          if (attendee.email && typeof ctx.catchup === 'function') {
            const catchup = node('button', 'text-button calendar-catchup', 'Avaa kollega');
            catchup.type = 'button';
            catchup.setAttribute('aria-label', `Avaa kollega ${personName}`);
            catchup.addEventListener('click', () => ctx.catchup(attendee.email));
            personHeading.append(catchup);
          }
          person.append(personHeading);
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
        if(data.live && ctx.manualDate)queueMicrotask(()=>refreshCalendar(true));
        lastAttemptAt = Date.now();
      } catch (error) {
        if(current!==generation)return;
        lastAttemptAt = Date.now();
        renderData({}, 'cache', error?.message || 'Kalenterin lukeminen epäonnistui.');
      } finally { if(current===generation)refresh.disabled = false; }
    };
    const refreshCalendar = async (automatic = false) => {
      if (disposed || !section.isConnected || section.closest('[hidden]') || document.hidden || refreshInFlight) return;
      refreshInFlight = true;
      const current=++generation;
      refresh.disabled = true;
      freshness.textContent = automatic ? 'Tarkistetaan lähdekalenteria…' : 'Päivitetään kalenteria…';
      try {
        let result;
        if(!ctx.manualDate && latestData?.live){
          const plan=await ctx.api('/api/workday?date='+new Intl.DateTimeFormat('sv-SE').format(new Date()));
          if(current!==generation||section.closest('[hidden]'))return;
          if(plan.date!==date){
            lastAttemptAt=Date.now();
            if(ctx.canSwitch())ctx.changeDate('');
            else renderStatus(latestData,'cache','Työpäivä vaihtui. Tallenna suunnitelma ja palaa oletuspäivään.');
            return;
          }
          result=await ctx.api(urlForDate('GET'));
          if(plan.verified!=='yes'){
            lastAttemptAt=Date.now();
            renderData(result,'cache',plan.warning||'Kalenteria ei voitu varmentaa.');
            return;
          }
        }else result = await ctx.api(urlForDate('POST'), { method: 'POST', body: '{}' });
        if(current===generation) {
          lastAttemptAt = Date.now();
          renderData(result || {}, 'refresh');
        }
      } catch (error) {
        if(current!==generation)return;
        lastAttemptAt = Date.now();
        const detail = error?.message || 'Kalenterin päivitys epäonnistui.';
        renderData(error.data && Array.isArray(error.data.events) ? error.data : {}, 'cache', detail);
      } finally { refreshInFlight = false; if(current===generation)refresh.disabled = false; }
    };
    refresh.addEventListener('click', () => { void refreshCalendar(false); });

    const scheduler = window.CalendarSchedule.createCalendarSchedule({
      now: Date.now,
      setInterval,
      clearInterval,
      periodMs: 30 * 1000,
      refreshAfterMs: 5 * 60 * 1000,
      getLastAttemptAt: () => lastAttemptAt,
      isVisible: () => !document.hidden && !section.closest('[hidden]'),
      isAttached: () => section.isConnected,
      refresh: () => refreshCalendar(true),
    });
    const onVisibilityChange = () => scheduler.onVisibilityChange();
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      generation += 1;
      scheduler.dispose();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      observer?.disconnect();
    };
    const observer = new MutationObserver(() => {
      if (!section.isConnected) dispose();
      else scheduler.start();
    });
    if (document.documentElement) observer.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    scheduler.start();
    void load();
  };
})();
