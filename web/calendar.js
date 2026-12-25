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
    let selectedDate = ctx.calendarDate || date;
    container.replaceChildren();
    const section = node('section', 'panel calendar-panel');
    const header = node('div', 'panel-heading calendar-heading');
    const titleBlock = node('div');
    titleBlock.append(node('h2', '', 'Päivän tapaamiset'), node('p', 'calendar-caption', 'Tapaamisten aiheet ja sovitut jatkotoimet.'));
    const controls = node('div', 'calendar-controls');
    const freshness = node('span', 'calendar-freshness', 'Haetaan päivän tapaamisia…');
    const dateControls = node('div', 'calendar-date-controls');
    const dateLabel = node('label', 'calendar-date-label', 'Kalenteripäivä');
    const dateInput = node('input', 'calendar-date-input'); dateInput.type = 'date'; dateInput.value = selectedDate; dateInput.setAttribute('aria-label', 'Kalenteripäivä'); dateLabel.append(dateInput);
    const todayButton = node('button', 'button secondary calendar-today', 'Tänään'); todayButton.type = 'button';
    const refresh = node('button', 'button secondary calendar-refresh', 'Päivitä kalenteri');
    refresh.type = 'button';
    dateControls.append(dateLabel, todayButton);
    controls.append(dateControls, freshness, refresh);
    header.append(titleBlock, controls);
    const errorBox = node('div', 'calendar-error'); errorBox.hidden = true;
    const body = node('div', 'calendar-events');
    section.append(header, errorBox, body);
    container.append(section);

    const renderData = (data) => {
      body.replaceChildren();
      errorBox.hidden = !data.error;
      errorBox.textContent = data.error || '';
      freshness.textContent = formatVerified(data.verifiedAt);
      const events = Array.isArray(data.events) ? data.events : [];
      if (!events.length) {
        const empty = node('div', 'calendar-empty');
        empty.append(node('span', 'calendar-empty-mark', '◷'), node('strong', '', data.verifiedAt ? 'Ei tapaamisia tälle päivälle' : 'Kalenteripäivää ei ole ladattu'), node('p', '', (!data.verifiedAt||data.error) ? 'Kalenteria ei saatu luettua. Päivitä tiedot tai tarkista yhteys.' : 'Valitulle päivälle ei löytynyt tapaamisia.'));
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
    let generation=0;
    const load = async () => {
      const current=++generation;
      ctx.selectCalendarDate(selectedDate);
      refresh.disabled = true;
      body.replaceChildren(node('p', 'calendar-loading', 'Haetaan valitun päivän kalenteria…'));
      titleBlock.querySelector('.calendar-caption').textContent = `Kalenteripäivä ${selectedDate}`;
      try {
        const data = await ctx.api(urlForDate('GET'), { method: 'GET' });
        if(current!==generation)return;
        renderData(data || {});
        if(data.live) { refresh.disabled=false;refresh.click(); }
      } catch (error) {
        if(current!==generation)return;renderData({ events: [], error: error?.message || 'Kalenterin lukeminen epäonnistui.' });
      } finally { if(current===generation)refresh.disabled = false; }
    };
    dateInput.addEventListener('change', () => { if (!dateInput.value) return; selectedDate = dateInput.value; load(); });
    todayButton.addEventListener('click', () => { selectedDate = new Intl.DateTimeFormat('sv-SE').format(new Date()); dateInput.value = selectedDate; load(); });
    refresh.addEventListener('click', async () => {
      const current=++generation;
      refresh.disabled = true;
      freshness.textContent = 'Päivitetään…';
      errorBox.hidden = true;
      try {
        const result = await ctx.api(urlForDate('POST'), { method: 'POST', body: '{}' });
        if(current===generation)renderData(result || {});
      } catch (error) {
        if(current!==generation)return;
        if(error.data?.events){renderData(error.data);return;}
        errorBox.textContent = error?.message || 'Kalenterin päivitys epäonnistui.';
        errorBox.hidden = false;
        freshness.textContent = 'Edellisen tiedon tila ei muuttunut';
      } finally { if(current===generation)refresh.disabled = false; }
    });
    void load();
  };
})();
