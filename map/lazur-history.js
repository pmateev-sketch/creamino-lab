(() => {
  const rows = [
    ['2025-12-03', .61196, .10388, .30105, .30514],
    ['2026-01-02', .67374, .10238, .35718, .35883],
    ['2026-02-01', .78688, .20710, .50443, .54576],
    ['2026-03-03', .63124, .15237, .42366, .47147],
    ['2026-04-02', .72369, .26624, .55767, .65829],
    ['2026-05-02', .70442, .22984, .55595, .65658],
    ['2026-06-01', .63805, .18363, .50366, .60985],
    ['2026-07-01', .67364, .20350, .51830, .63825],
    ['2026-07-31', .62943, .19036, .45505, .54951],
    ['2026-08-30', .63209, .22975, .47656, .56745],
    ['2026-09-29', .69395, .21934, .49495, .56213],
    ['2026-10-29', .56158, .09822, .32691, .36557]
  ];
  const labels = ['NDVI', 'NDMI', 'SAVI', 'EVI'];
  const number = new Intl.NumberFormat('bg-BG', {minimumFractionDigits: 3, maximumFractionDigits: 3});
  const date = new Intl.DateTimeFormat('bg-BG', {dateStyle: 'medium', timeZone: 'UTC'});
  const descriptions = [
    "NDVI показва колко активно и плътно е зеленото покритие. По-високи стойности обикновено означават повече активна растителност. Сравнявай същия терен в сходен сезон, защото зимният покой и рядкото покритие също понижават индекса.",
    "NDMI показва водното съдържание на растителността. Спад при стабилен NDVI може да подскаже воден стрес. За решение за поливане го съпостави с измерване на почвената влага на място.",
    "SAVI отчита влиянието на видимата почва. Подходящ е за проследяване след подсяване или при протрита трева, когато между стръковете има открита почва.",
    "EVI е чувствителен към промени в по-гъста растителност. Използва и синия канал, за да намали част от атмосферното влияние. Сравнявай EVI със стойности на EVI от сходни периоди."
  ];
  const changeThreshold = 0.10;
  const signed = new Intl.NumberFormat('bg-BG', {signDisplay: 'always', minimumFractionDigits: 3, maximumFractionDigits: 3});
  const colors = ['#087953', '#245b9e', '#90500e', '#72339e'];
  const formatDate = value => date.format(new Date(value));

  window.mountLazurHistory = target => {
    target.innerHTML = `
      <h4>Сателитна история на „Лазур“</h4>
      <p class="note">Sentinel-2 L2A · 12 валидни 30-дневни периода по тестов контур на игрището.
        Всяка дата е начало на период. Периоди без достатъчно валидни пиксели са пропуснати.</p>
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
          <tbody>${rows.map(([start, ...values]) => `<tr><th scope="row">${formatDate(start)}</th>${values.map(value => `<td>${number.format(value)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div>
      </details>`;
    const select = target.querySelector('select');
    const latest = target.querySelector('.lazur-latest');
    const chart = target.querySelector('.lazur-chart');
    function render() {
      const index = select.selectedIndex;
      target.querySelector('.lazur-explanation').textContent = descriptions[index];
      const last = rows.at(-1);
      latest.textContent = `${labels[index]} ${number.format(last[index + 1])} · период от ${formatDate(last[0])}`;
      const points = rows.map((row, i) => [48 + i * 44, 172 - row[index + 1] * 150]);
      const changes = rows.slice(1).map((row, i) => ({
        i: i + 1,
        delta: Number((row[index + 1] - rows[i][index + 1]).toFixed(5))
      })).filter(({delta}) => Math.abs(delta) >= changeThreshold);
      const changeColor = delta => delta < 0 ? '#a92c3f' : '#1f5795';
      const changesList = target.querySelector('.lazur-changes');
      changesList.replaceChildren(...changes.map(({i, delta}) => {
        const item = document.createElement('li');
        item.textContent = `${formatDate(rows[i - 1][0])} → ${formatDate(rows[i][0])} · ${delta < 0 ? 'спад' : 'покачване'} ${signed.format(delta)}`;
        item.style.color = changeColor(delta);
        return item;
      }));
      changesList.hidden = changes.length === 0;
      chart.innerHTML = `<svg role="img" aria-label="Графика на ${labels[index]} за 12 периода" viewBox="0 0 560 205" style="display:block;width:100%;max-width:560px">
        ${[0, .25, .5, .75, 1].map(tick => {
          const y = 172 - tick * 150;
          return `<path d="M48 ${y}H532" stroke="#bfd3c7"/><text x="42" y="${y + 4}" text-anchor="end" fill="#355448" font-size="12">${String(tick).replace('.', ',')}</text>`;
        }).join('')}
        ${changes.map(({i, delta}) => {
          const [x] = points[i];
          return `<path d="M${x} 12V172" stroke="${changeColor(delta)}" stroke-width="2" stroke-dasharray="4 3"><title>${formatDate(rows[i][0])} · ${signed.format(delta)}</title></path>`;
        }).join('')}
        <polyline points="${points.map(point => point.join(',')).join(' ')}" fill="none" stroke="${colors[index]}" stroke-width="3"/>
        ${points.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="4" fill="${colors[index]}"><title>${formatDate(rows[i][0])} · ${number.format(rows[i][index + 1])}</title></circle>`).join('')}
        <text x="48" y="194" fill="#355448" font-size="12">дек. 2025</text>
        <text x="532" y="194" text-anchor="end" fill="#355448" font-size="12">окт. 2026</text>
      </svg>`;
    }
    select.addEventListener('change', render);
    render();
  };
})();
