(() => {
  let archiveRequest;
  const periodMs = 30 * 86400000;
  const archiveStart = Date.parse('2025-12-03');
  const labels = ['NDVI', 'NDMI', 'SAVI', 'EVI'];
  const number = new Intl.NumberFormat('bg-BG', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const date = new Intl.DateTimeFormat('bg-BG', {dateStyle: 'medium', timeZone: 'UTC'});
  const descriptions = [
    "NDVI показва колко активно и плътно е зеленото покритие. По-високи стойности обикновено означават повече активна растителност. Сравнявай същия терен в сходен сезон, защото зимният покой и рядкото покритие също понижават индекса.",
    "NDMI показва водното съдържание на растителността. Спад при стабилен NDVI може да подскаже воден стрес. За решение за поливане го съпостави с измерване на почвената влага на място.",
    "SAVI отчита влиянието на видимата почва. Подходящ е за проследяване след подсяване или при протрита трева, когато между стръковете има открита почва.",
    "EVI е чувствителен към промени в по-гъста растителност. Използва и синия канал, за да намали част от атмосферното влияние. Сравнявай EVI със стойности на EVI от сходни периоди."
  ];
  const changeThreshold = 0.10;
  const signed = new Intl.NumberFormat('bg-BG', {signDisplay: 'always', minimumFractionDigits: 2, maximumFractionDigits: 2});
  const colors = ['#087953', '#245b9e', '#90500e', '#72339e'];
  const formatDate = value => date.format(new Date(value));

  window.mountStadiumHistory = async (target, key, name) => {
    const heading = document.createElement('h4');
    heading.textContent = 'Сателитна история · ' + name;
    target.append(heading);
    const status = document.createElement('p');
    status.className = 'note';
    status.textContent = 'Зареждане на измерванията…';
    target.append(status);
    const rows = await (archiveRequest ||= fetch('stadium-monthly.json?v=e2cf602').then(response => {
      if (!response.ok) throw new Error('Satellite archive unavailable');
      return response.json();
    })).then(data => data[key], () => {
      archiveRequest = null;
      status.textContent = 'Архивът временно не се зарежда.';
      return null;
    });
    if (!target.isConnected || rows === null) return;
    if (!rows?.rows.length) {
      status.textContent = 'Месечната история предстои след проверка на контура на игрището.';
      return;
    }
    const {rows: periods, way} = rows;
    target.innerHTML = `
      <p class="note">Sentinel‑2 L2A · ${periods.length} валидни 30-дневни периода · дек. 2025 – дек. 2026.
        Датите са начало на периода. Прекъсване означава недостатъчно валидни пиксели.
        ${way ? `<a href="https://www.openstreetmap.org/way/${way}">Контур © OpenStreetMap</a>` : 'Контур, очертан по сателитна снимка.'}</p>
      <label>Индекс <select>${labels.map(label => `<option>${label}</option>`).join('')}</select></label>
      <p class="lazur-explanation" aria-live="polite"></p>
      <p class="note"><a href="#indices" onclick="showIndices()">Методика и формули за всички индекси</a></p>
      <p class="lazur-latest" aria-live="polite"></p>
      <div class="lazur-chart"></div>
      <p class="note">Вертикални линии при промяна от поне 0,10 спрямо предишния валиден период. Червено за спад, синьо за покачване. Прагът служи за преглед на графиката.</p>
      <ul class="lazur-changes" aria-label="Резки промени по периоди"></ul>
      <details>
        <summary>Стойности по периоди</summary>
        <div style="overflow:auto"><table class="match-metrics">
          <thead><tr><th scope="col">Начало на периода</th>${labels.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
          <tbody>${periods.map(([start, ...values]) => `<tr><th scope="row">${formatDate(start)}</th>${values.map(value => `<td>${value === null ? '—' : number.format(value)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div>
      </details>`;
    target.prepend(heading);
    const select = target.querySelector('select');
    const latest = target.querySelector('.lazur-latest');
    const chart = target.querySelector('.lazur-chart');
    function render() {
      const index = select.selectedIndex;
      target.querySelector('.lazur-explanation').textContent = descriptions[index];
      const rows = periods.filter(row => Number.isFinite(row[index + 1]));
      const last = rows.at(-1);
      latest.textContent = last ? `${labels[index]} ${number.format(last[index + 1])} · период от ${formatDate(last[0])}` : 'Няма валидни стойности.';
      const low = Math.min(0, Math.floor(Math.min(...rows.map(row => row[index + 1])) * 4) / 4);
      const high = Math.max(1, Math.ceil(Math.max(...rows.map(row => row[index + 1])) * 4) / 4);
      const yFor = value => 172 - (value - low) / (high - low) * 150;
      const points = rows.map(row => [48 + (Date.parse(row[0]) - archiveStart) / periodMs * 40, yFor(row[index + 1])]);
      const segments = [];
      for (let i = 0; i < rows.length; i++) {
        if (!i || Date.parse(rows[i][0]) - Date.parse(rows[i - 1][0]) > periodMs) segments.push([]);
        segments.at(-1).push(points[i]);
      }
      const changes = rows.slice(1).map((row, i) => ({
        i: i + 1,
        delta: Number((row[index + 1] - rows[i][index + 1]).toFixed(5))
      })).filter(({delta}) => Math.abs(delta) >= changeThreshold);
      const changeColor = delta => delta < 0 ? '#a92c3f' : '#1f5795';
      const changesList = target.querySelector('.lazur-changes');
      changesList.replaceChildren(...changes.map(({i, delta}) => {
        const item = document.createElement('li');
        const gap = Date.parse(rows[i][0]) - Date.parse(rows[i - 1][0]) > periodMs;
        item.textContent = `${formatDate(rows[i - 1][0])} → ${formatDate(rows[i][0])} · ${delta < 0 ? 'спад' : 'покачване'} ${signed.format(delta)}${gap ? ' (след пропуск в наблюденията)' : ''}`;
        item.style.color = changeColor(delta);
        return item;
      }));
      changesList.hidden = changes.length === 0;
      chart.innerHTML = `<svg role="img" aria-label="Графика на ${labels[index]} за ${rows.length} периода" viewBox="0 0 560 205" style="display:block;width:100%;max-width:560px">
        ${Array.from({length: 5}, (_, i) => low + (high - low) * i / 4).map(tick => {
          const y = yFor(tick);
          return `<path d="M48 ${y}H532" stroke="#bfd3c7"/><text x="42" y="${y + 4}" text-anchor="end" fill="#355448" font-size="12">${String(Number(tick.toFixed(2))).replace('.', ',')}</text>`;
        }).join('')}
        ${changes.map(({i, delta}) => {
          const [x] = points[i];
          return `<path d="M${x} 12V172" stroke="${changeColor(delta)}" stroke-width="2" stroke-dasharray="4 3"><title>${formatDate(rows[i][0])} · ${signed.format(delta)}</title></path>`;
        }).join('')}
        ${segments.map(segment => `<polyline points="${segment.map(point => point.join(',')).join(' ')}" fill="none" stroke="${colors[index]}" stroke-width="3"/>`).join('')}
        ${points.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="4" fill="${colors[index]}"><title>${formatDate(rows[i][0])} · ${number.format(rows[i][index + 1])}</title></circle>`).join('')}
        <text x="48" y="194" fill="#355448" font-size="12">дек. 2025</text>
        <text x="532" y="194" text-anchor="end" fill="#355448" font-size="12">ноем. 2026</text>
      </svg>`;
    }
    select.addEventListener('change', render);
    render();
  };
})();
