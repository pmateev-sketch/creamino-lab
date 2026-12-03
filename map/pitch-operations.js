(() => {
  // Pitch passport: one record per inspection. A record holds the signal that triggered it,
  // the observed condition, the action (planned or done) and the date of the follow-up check.
  // A follow-up check is a new record linked to the previous one and closes it.
  // Everything is kept in localStorage of the current browser.
  const zones = ['Северна врата', 'Южна врата', 'Център', 'Източен фланг', 'Западен фланг', 'Цял терен'];
  const sources = ['Оглед на място', 'Сателитен сигнал', 'Полево измерване', 'Сигнал от треньора или поддръжката'];
  const naturalActions = ['Аерация', 'Опесъчаване', 'Подсяване', 'Смяна на чим', 'Поливане', 'Друга'];
  const syntheticActions = ['Четкане', 'Допълване на гранули', 'Ремонт на шев или лепене', 'Подмяна на участък', 'Друга'];
  const tasks = ['Оглед на настилката и зоните пред вратите', 'Проверка на маркировката', 'Проверка на вратите и мрежите', 'Оглед след мача'];
  const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Sofia'}).format(new Date());
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const element = (tag, text, style) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (style) node.style.cssText = style;
    return node;
  };
  const readJSON = (storageKey, fallback) => {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey));
      return value ?? fallback;
    } catch {
      return fallback;
    }
  };

  // Shared reader, also used by the "Терени за проверка" overview.
  window.pitchPassportSummary = key => {
    const state = readJSON('surface-pitch-operations:' + key, null);
    const inspections = Array.isArray(state?.inspections) ? state.inspections : [];
    const checks = readJSON('surface-field-checks:' + key, []);
    const journal = readJSON('surface-league-journal:' + key, []);
    const dates = [
      ...inspections.map(i => i.date),
      ...(Array.isArray(checks) ? checks.flatMap(c => [c.before?.date, c.after?.date]) : []),
      ...(Array.isArray(journal) ? journal.filter(j => j.activity === 'Проверка на място').map(j => j.date) : [])
    ].filter(Boolean).sort();
    const open = inspections.filter(i => !i.closed && i.followup);
    return {
      lastCheck: dates.at(-1) || null,
      needsAction: inspections.some(i => !i.closed && i.condition === 'Нужна е намеса'),
      overdue: open.filter(i => i.followup < today()).map(i => i.followup).sort()[0] || null,
      nextFollowup: open.map(i => i.followup).sort()[0] || null
    };
  };

  window.mountPitchOperations = (target, key, name, surface, context = {}) => {
    const storage = 'surface-pitch-operations:' + key;
    const synthetic = /изкуствен/i.test(surface);
    let state = {inspections: [], plans: {}, artificial: {}};
    const saved = readJSON(storage, null);
    if (saved && Array.isArray(saved.inspections) && saved.plans && typeof saved.plans === 'object') {
      state = {artificial: {}, ...saved, inspections: saved.inspections.map(i => ({id: i.id || id(), source: i.source || 'Оглед на място', ...i}))};
    }
    const legacyJournal = readJSON('surface-league-journal:' + key, []);
    let match = {date: today(), label: ''};
    const feedback = () => target.querySelector('.pitch-status');
    function save(next, message = 'Запазено в този браузър.') {
      try {
        localStorage.setItem(storage, JSON.stringify(next));
        state = next;
        feedback().textContent = message;
        return true;
      } catch {
        feedback().textContent = 'Записът не можа да се запази.';
        return false;
      }
    }
    const actions = synthetic ? syntheticActions : naturalActions;
    target.innerHTML = `
      <h4>Паспорт на настилката</h4>
      <p class="note">Сигнал → проверка на място → дейност → повторна проверка. Всеки запис се въвежда веднъж. Записите се пазят само в този браузър и не се изпращат.</p>
      <dl class="pitch-layers" style="margin:6px 0;font-size:13px"></dl>
      ${synthetic ? `<details class="pitch-artificial">
        <summary>Данни за изкуствената настилка</summary>
        <form class="league-form">
          <label>Дата на полагане <input type="date" name="installed"></label>
          <label>Система или производител <input name="system" maxlength="120" placeholder="Ако е документирано"></label>
          <label>Известни дефекти <input name="defects" maxlength="240" placeholder="Напр. разлепен шев при южната врата"></label>
          <button type="submit">Запази данните</button>
        </form>
      </details>` : ''}
      <details class="pitch-inspection-box">
        <summary>Инспекция по зони</summary>
        <form class="league-form pitch-inspection">
          <input type="hidden" name="parent">
          <p class="pitch-parent note" hidden></p>
          <label>Дата <input type="date" name="date" required></label>
          <label>Зона <select name="zone">${zones.map(z => '<option>' + z + '</option>').join('')}</select></label>
          <label>Сигнал <select name="source">${sources.map(z => '<option>' + z + '</option>').join('')}</select></label>
          <label>Състояние <select name="condition"><option>Без забележки</option><option>За наблюдение</option><option>Нужна е намеса</option></select></label>
          <label>Дейност <select name="action"><option value="">Без дейност</option>${actions.map(a => '<option>' + a + '</option>').join('')}</select></label>
          <label>Статус на дейността <select name="actionState"><option>Планирана</option><option>Извършена</option></select></label>
          <label>Повторна проверка <input type="date" name="followup"></label>
          <label>Бележка <input name="note" maxlength="240" placeholder="Напр. протрита трева пред вратата"></label>
          <button type="submit">Запази инспекцията</button>
        </form>
      </details>
      <div class="pitch-inspections"></div>
      <details class="pitch-legacy" hidden><summary>По-стари записи от дневника на поддръжката</summary><ul></ul></details>
      <details>
        <summary>План за мач</summary>
        <p class="pitch-match-label note"></p>
        <label>Дата на мача <input type="date" class="pitch-match-date" required></label>
        <div class="pitch-match-tasks"></div>
      </details>
      <details>
        <summary>Отчет за треньора</summary>
        <label>Текст на отчета <textarea class="pitch-report" rows="12" readonly style="width:100%"></textarea></label>
        <button type="button" class="pitch-copy">Копирай отчета</button>
      </details>
      <p class="note pitch-status" role="status"></p>`;
    const form = target.querySelector('.pitch-inspection');
    const date = target.querySelector('.pitch-match-date');
    const list = target.querySelector('.pitch-inspections');
    const taskList = target.querySelector('.pitch-match-tasks');
    const report = target.querySelector('.pitch-report');
    const parentNote = target.querySelector('.pitch-parent');
    form.elements.date.value = today();
    form.elements.date.max = today();
    date.value = today();
    const planKey = () => date.value + (match.label && match.date === date.value ? '|' + match.label : '');

    const layers = target.querySelector('.pitch-layers');
    const sat = context.satellite;
    const layerRows = [
      ['Сателитен сигнал за растителността', synthetic ? 'Не се прилага при изкуствена настилка' : sat ? sat : 'Няма валидна сателитна оценка'],
      ['Полево измерване', 'Виж „Полеви проверки“ по-долу (TDR, Clegg)'],
      ['Оценка на настилката', 'От инспекциите по зони в този паспорт']
    ];
    for (const [term, value] of layerRows) {
      const row = element('div', undefined, 'display:flex;justify-content:space-between;gap:8px');
      row.append(element('dt', term, 'font-weight:650'), element('dd', value, 'margin:0;text-align:right'));
      layers.append(row);
    }

    if (synthetic) {
      const art = target.querySelector('.pitch-artificial form');
      for (const field of ['installed', 'system', 'defects']) art.elements[field].value = state.artificial?.[field] || '';
      art.elements.installed.max = today();
      art.onsubmit = event => {
        event.preventDefault();
        save({...state, artificial: Object.fromEntries(new FormData(art))}, 'Данните за настилката са запазени.');
        render();
      };
    }

    function fieldChecks() {
      const rows = readJSON('surface-field-checks:' + key, []);
      return Array.isArray(rows) ? rows : [];
    }

    function line(i) {
      return [i.date, i.zone, i.source, i.condition, i.action ? i.action + ' (' + (i.actionState || 'Планирана').toLowerCase() + ')' : '', i.note,
        i.closed ? 'затворено с проверка ' + i.closedDate : i.followup ? 'повторна проверка ' + i.followup : ''].filter(Boolean).join(' · ');
    }

    function reportText() {
      const sorted = [...state.inspections].sort((a, b) => b.date.localeCompare(a.date));
      const open = sorted.filter(i => !i.closed && i.followup);
      const done = sorted.filter(i => i.action && i.actionState === 'Извършена').slice(0, 5);
      const checks = fieldChecks().slice(-5).reverse();
      const plan = state.plans[planKey()] || [];
      const units = {tdr: '% об.', clegg: 'Gmax'};
      const art = state.artificial || {};
      return [
        name,
        'Настилка · ' + surface,
        ...(synthetic ? [
          'Полагане · ' + (art.installed || 'не е документирано'),
          ...(art.system ? ['Система · ' + art.system] : []),
          ...(art.defects ? ['Известни дефекти · ' + art.defects] : [])
        ] : ['Сателитен сигнал (не е измерване) · ' + (sat || 'няма валидна оценка')]),
        '',
        'Последни проверки',
        ...(sorted.length ? sorted.slice(0, 5).map(line) : ['Няма записана проверка.']),
        '',
        'Отворени повторни проверки',
        ...(open.length ? open.map(i => i.followup + ' · ' + i.zone + (i.followup < today() ? ' · просрочена' : '')) : ['Няма.']),
        '',
        'Изпълнени дейности',
        ...(done.length ? done.map(i => i.date + ' · ' + i.zone + ' · ' + i.action) : ['Няма записани.']),
        '',
        'Полеви измервания',
        ...(checks.length ? checks.map(c => c.zone + ' · ' + (c.metric === 'tdr' ? 'TDR' : 'Clegg') + ' · ' + c.before.date + ' ' + c.before.value + ' ' + units[c.metric] +
          (c.after ? ' → ' + c.after.date + ' ' + c.after.value + ' ' + units[c.metric] + ' след ' + c.activity : '')) : ['Няма записани.']),
        '',
        'План за мача · ' + (match.label && match.date === date.value ? match.label : date.value || 'не е избрана дата'),
        ...tasks.map((task, i) => (plan.includes(i) ? '✓ ' : '○ ') + task),
        '',
        'Записите са от този браузър. Сателитният индекс показва растителността и не замества проверката на място.'
      ].join('\n');
    }

    function startFollowup(parent) {
      target.querySelector('.pitch-inspection-box').open = true;
      form.elements.parent.value = parent.id;
      form.elements.zone.value = parent.zone;
      form.elements.source.value = 'Оглед на място';
      form.elements.date.value = today();
      form.elements.followup.value = '';
      form.elements.action.value = '';
      parentNote.hidden = false;
      parentNote.textContent = 'Повторна проверка на запис от ' + parent.date + ' · ' + parent.zone + '. Записът ще затвори предишния.';
      form.elements.condition.focus();
    }

    function render() {
      list.replaceChildren();
      const sorted = [...state.inspections].sort((a, b) => (Boolean(a.closed) - Boolean(b.closed)) || b.date.localeCompare(a.date));
      if (!sorted.length) list.append(element('p', 'Няма записана проверка.', 'font-size:13px;color:#586861'));
      for (const i of sorted) {
        const card = element('article');
        card.append(element('strong', i.date + ' · ' + i.zone + ' · ' + i.condition));
        card.append(element('p', [i.source, i.action ? i.action + ' · ' + (i.actionState || 'Планирана') : '', i.note].filter(Boolean).join(' · ')));
        if (i.closed) {
          card.append(element('p', 'Затворено с повторна проверка от ' + i.closedDate + '.', 'color:#087953'));
        } else if (i.followup) {
          const late = i.followup < today();
          card.append(element('p', (late ? 'Просрочена повторна проверка · ' : 'Повторна проверка до ') + i.followup, late ? 'color:#a92c3f;font-weight:650' : ''));
        }
        if (!i.closed) {
          const repeat = element('button', 'Направи повторна проверка');
          repeat.type = 'button';
          repeat.onclick = () => startFollowup(i);
          card.append(repeat);
        }
        list.append(card);
      }
      const legacy = target.querySelector('.pitch-legacy');
      const legacyRows = Array.isArray(legacyJournal) ? legacyJournal : [];
      legacy.hidden = !legacyRows.length;
      legacy.querySelector('ul').replaceChildren(...legacyRows.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .map(row => element('li', [row.date, row.activity, row.state, row.note].filter(Boolean).join(' · '))));
      taskList.replaceChildren();
      target.querySelector('.pitch-match-label').textContent = match.label && match.date === date.value ? 'Мач · ' + match.label : 'Избери мач в „Мач и терен на противника“ или въведи дата.';
      for (const [i, task] of tasks.entries()) {
        const label = element('label', undefined, 'display:flex;gap:8px;align-items:center;margin:8px 0');
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.disabled = !date.value;
        check.checked = (state.plans[planKey()] || []).includes(i);
        check.onchange = () => {
          const done = new Set(state.plans[planKey()] || []);
          check.checked ? done.add(i) : done.delete(i);
          save({...state, plans: {...state.plans, [planKey()]: [...done]}});
          render();
        };
        label.append(check, task);
        taskList.append(label);
      }
      report.value = reportText();
    }

    form.elements.date.onchange = () => { form.elements.followup.min = form.elements.date.value; };
    form.elements.followup.min = today();
    form.onsubmit = event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      if (data.followup && data.followup < data.date) { feedback().textContent = 'Повторната проверка трябва да е след датата на инспекцията.'; return; }
      if (!data.action) data.actionState = '';
      const entry = {...data, id: id()};
      if (!entry.parent) delete entry.parent;
      const inspections = state.inspections.map(i => i.id === entry.parent ? {...i, closed: entry.id, closedDate: entry.date} : i);
      if (save({...state, inspections: [entry, ...inspections]}, entry.parent ? 'Повторната проверка е запазена и затвори предишния запис.' : 'Инспекцията е запазена в този браузър.')) {
        form.elements.note.value = '';
        form.elements.action.value = '';
        form.elements.followup.value = '';
        form.elements.parent.value = '';
        parentNote.hidden = true;
        render();
        context.onChange?.();
      }
    };
    date.onchange = render;
    target.querySelector('.pitch-copy').onclick = async () => {
      report.value = reportText();
      try {
        await navigator.clipboard.writeText(report.value);
        feedback().textContent = 'Отчетът е копиран.';
      } catch {
        report.focus();
        report.select();
        feedback().textContent = 'Маркирах текста на отчета за копиране.';
      }
    };
    target.setMatch = next => {
      match = {date: next?.date || today(), label: next?.label || ''};
      if (next?.date) date.value = next.date;
      render();
    };
    target.refreshReport = () => { report.value = reportText(); };
    render();
  };
})();
