(() => {
  const zones = ['Северна врата', 'Южна врата', 'Център', 'Източен фланг', 'Западен фланг', 'Цял терен'];
  const tasks = ['Оглед на настилката и зоните пред вратите', 'Проверка на маркировката', 'Проверка на вратите и мрежите', 'Оглед след мача'];
  const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Sofia'}).format(new Date());
  const element = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };

  window.mountPitchOperations = (target, key, name, surface) => {
    const storage = 'surface-pitch-operations:' + key;
    let state = {inspections:[], plans:{}};
    const feedback = () => target.querySelector('[role=status]');
    try {
      const saved = JSON.parse(localStorage.getItem(storage));
      if (saved && Array.isArray(saved.inspections) && saved.plans && typeof saved.plans === 'object') state = saved;
    } catch {}
    function save(next) {
      try {
        localStorage.setItem(storage, JSON.stringify(next));
        state = next;
        feedback().textContent = 'Запазено в този браузър.';
        return true;
      } catch {
        feedback().textContent = 'Записът не можа да се запази.';
        return false;
      }
    }

    target.innerHTML = `
      <h4>Паспорт на настилката</h4>
      <p class="note">Инспекциите и плановете се пазят в този браузър.</p>
      <details>
        <summary>Инспекция по зони</summary>
        <form class="league-form pitch-inspection">
          <label>Дата <input type="date" name="date" required></label>
          <label>Зона <select name="zone">${zones.map(z=>'<option>'+z+'</option>').join('')}</select></label>
          <label>Състояние <select name="condition"><option>Без забележки</option><option>За наблюдение</option><option>Нужна е намеса</option></select></label>
          <label>Дейност <select name="action"><option value="">Избери при нужда</option><option>Аерация</option><option>Опесъчаване</option><option>Подсяване</option><option>Смяна на чим</option><option>Ремонт на изкуствена настилка</option><option>Друга</option></select></label>
          <label>Повторна проверка <input type="date" name="followup"></label>
          <label>Бележка <input name="note" maxlength="240" placeholder="Напр. протрита трева пред вратата"></label>
          <button type="submit">Запази инспекцията</button>
        </form>
        <div class="pitch-inspections"></div>
      </details>
      <details>
        <summary>План за мач</summary>
        <label>Дата на мача <input type="date" class="pitch-match-date" required></label>
        <div class="pitch-match-tasks"></div>
      </details>
      <details>
        <summary>Отчет за треньора</summary>
        <label>Текст на отчета <textarea class="pitch-report" rows="8" readonly style="width:100%"></textarea></label>
        <button type="button" class="pitch-copy">Копирай отчета</button>
      </details>
      <p class="note" role="status"></p>`;
    const form = target.querySelector('.pitch-inspection');
    const date = target.querySelector('.pitch-match-date');
    const list = target.querySelector('.pitch-inspections');
    const taskList = target.querySelector('.pitch-match-tasks');
    const report = target.querySelector('.pitch-report');
    form.elements.date.value = today();
    form.elements.date.max = today();
    date.value = today();

    function reportText() {
      const recent = [...state.inspections].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
      const done = state.plans[date.value] || [];
      return [
        name, 'Настилка · '+surface, 'Мач · '+(date.value||'не е избрана дата'),
        'Инспекции по зони',
        ...(recent.length ? recent.map(i=>[i.date,i.zone,i.condition,i.note,i.action,i.followup?'следваща проверка '+i.followup:''].filter(Boolean).join(' · ')) : ['Няма въведена инспекция.']),
        'План за мача',
        ...tasks.map((task,i)=>(done.includes(i)?'✓ ':'○ ')+task)
      ].join('\n');
    }

    function render() {
      list.replaceChildren();
      for (const i of state.inspections) {
        const card = document.createElement('article');
        card.append(element('strong', i.date+' · '+i.zone+' · '+i.condition));
        const notes = [i.note,i.action,i.followup?'Повторна проверка '+i.followup:''].filter(Boolean);
        if (notes.length) card.append(element('p', notes.join(' · ')));
        const repeat = element('button', 'Повтори проверката');
        repeat.type = 'button';
        repeat.onclick = () => {
          form.elements.zone.value = i.zone;
          form.elements.date.value = today();
          form.elements.condition.focus();
        };
        card.append(repeat);
        list.append(card);
      }
      taskList.replaceChildren();
      for (const [i, task] of tasks.entries()) {
        const label = document.createElement('label');
        label.style.cssText = 'display:flex;gap:8px;align-items:center;margin:8px 0';
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.disabled = !date.value;
        check.checked = (state.plans[date.value] || []).includes(i);
        check.onchange = () => {
          const done = new Set(state.plans[date.value] || []);
          check.checked ? done.add(i) : done.delete(i);
          save({...state, plans:{...state.plans, [date.value]:[...done]}});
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
      const entry = Object.fromEntries(new FormData(form));
      if (save({...state, inspections:[entry,...state.inspections]})) {
        form.elements.note.value = '';
        form.elements.action.value = '';
        form.elements.followup.value = '';
        render();
      }
    };
    date.onchange = render;
    target.querySelector('.pitch-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(report.value);
        feedback().textContent = 'Отчетът е копиран.';
      } catch {
        report.focus();
        report.select();
        feedback().textContent = 'Маркирах текста на отчета за копиране.';
      }
    };
    render();
  };
})();
