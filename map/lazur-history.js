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
  const colors = ['#087953', '#245b9e', '#90500e', '#72339e'];
  const bounds = [[42.51188, 27.46971], [42.51263, 27.47102]];
  const pitch = [[42.51249, 27.46971], [42.51263, 27.47092], [42.51203, 27.47102], [42.51188, 27.46983]];
  const [southWest, northEast] = bounds;
  const mercatorY = latitude => Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360));
  const top = mercatorY(northEast[0]);
  const bottom = mercatorY(southWest[0]);
  const clip = 'polygon(' + pitch.map(([lat, lng]) => {
    const x = 100 * (lng - southWest[1]) / (northEast[1] - southWest[1]);
    const y = 100 * (top - mercatorY(lat)) / (top - bottom);
    return x.toFixed(5) + '% ' + y.toFixed(5) + '%';
  }).join(', ') + ')';
  const rasters = [
    'iVBORw0KGgoAAAANSUhEUgAAAAsAAAAICAYAAAAvOAWIAAAAUUlEQVR4XmNgQAaFzq99N8e+BtFYMTIHpBCGMRSCMEwCWSFJijEUwTC6AF7F6CZvv5EEpv+fDQbjJ3kGcMwAIkCCG42swQIgGhdmQBdAkUQDAEbcnuzZtkk9AAAAAElFTkSuQmCC',
    'iVBORw0KGgoAAAANSUhEUgAAAAUAAAAECAYAAABGM/VAAAAAK0lEQVR4XmNYmXf5NQinu+6CYwaYILIEiuCjjrlgzPBte8VrGP7/9i4YAwC+4Di65fVPdAAAAABJRU5ErkJggg==',
    'iVBORw0KGgoAAAANSUhEUgAAAAsAAAAICAYAAAAvOAWIAAAAR0lEQVR4XmNgQAL/zwa/huHtN5IwMAOIgCl4kmcAxuiaYGwU09AVY5iMrBgdY1WMzSnYMAO6wEYja5yYAV0AH8arGDlYQQAAPm3Q/2ja6HEAAAAASUVORK5CYII=',
    'iVBORw0KGgoAAAANSUhEUgAAAAsAAAAICAYAAAAvOAWIAAAAUUlEQVR4XmNgQAL/zwa/huHtN5LA2HdzLBwzwARBGJtiZAw2DV0hNsVgk/EpRnYC3BkgBjYNMPwkzwCMGUAEssBGI2ucmAFdAB/Gqxg5WEEAABrXz8VFmZPHAAAAAElFTkSuQmCC'
  ];
  const vegetation = {
    cuts: [0.2, 0.4, 0.5, 0.6, 0.7],
    palette: ['#b1323b', '#e46e30', '#ffcd53', '#b7d862', '#4db35d', '#007143']
  };
  const moisture = {
    cuts: [-0.1, 0, 0.1, 0.2, 0.3],
    palette: ['#ffeddd', '#f6b778', '#e2889d', '#a96ed3', '#6745ba', '#362986']
  };
  const formatDate = value => date.format(new Date(value));

  window.mountLazurHistory = target => {
    target.innerHTML = `
      <h4>Сателитна история на „Лазур“</h4>
      <p class="note">Sentinel-2 L2A · 12 валидни 30-дневни периода по тестов контур на игрището.
        Всяка дата е начало на период. Периоди без достатъчно валидни пиксели са пропуснати.</p>
      <label>Индекс <select>${labels.map(label => `<option>${label}</option>`).join('')}</select></label>
      <p class="lazur-latest" aria-live="polite"></p>
      <button type="button" class="lazur-zoom">Приближи цветния слой</button>
      <label><input type="checkbox" class="lazur-layer" checked> Цветен слой на картата</label>
      <p class="note">Карта за периода 29.10–28.11.2026 г. · <span class="lazur-resolution"></span>. Белият контур е приблизителен. Клетките по края може да включват части от пистата или трибуните.</p>
      <ul class="lazur-legend" aria-label="Легенда на цветния слой" style="display:flex;flex-wrap:wrap;gap:4px 12px;list-style:none;padding:0"></ul>
      <div class="lazur-chart"></div>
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
    const map = window.CMAP;
    const overlay = L.layerGroup().addTo(map);
    const layer = target.querySelector('.lazur-layer');
    const legend = target.querySelector('.lazur-legend');
    target.querySelector('.lazur-zoom').onclick = () => {
      layer.checked = true;
      renderLayer();
      map.fitBounds(bounds, {padding: [28, 28], maxZoom: 19});
      map.getContainer().scrollIntoView({block: 'nearest'});
    };
    const observer = new MutationObserver(() => {
      if (target.isConnected) return;
      overlay.remove();
      observer.disconnect();
    });
    observer.observe(target.parentNode, {childList: true});
    layer.addEventListener('change', renderLayer);

    function renderLayer() {
      overlay.clearLayers();
      legend.hidden = !layer.checked;
      legend.replaceChildren();
      if (!layer.checked) return;
      const index = select.selectedIndex;
      target.querySelector('.lazur-resolution').textContent = index === 1 ? 'спектрални канали с 20 м резолюция' : 'спектрални канали с 10 м резолюция';
      const {cuts, palette} = index === 1 ? moisture : vegetation;
      const image = L.imageOverlay('data:image/png;base64,' + rasters[index], bounds, {
        alt: 'Цветен слой ' + labels[index]
      }).addTo(overlay);
      image.getElement().style.imageRendering = 'pixelated';
      image.getElement().style.clipPath = clip;
      L.polygon(pitch, {color: '#fff', weight: 2, fill: false, interactive: false}).addTo(overlay);
      const formatCut = value => String(value).replace('.', ',');
      palette.forEach((color, i) => {
        const label = i === 0 ? '< ' + formatCut(cuts[0]) : i === cuts.length
          ? '≥ ' + formatCut(cuts[i - 1]) : formatCut(cuts[i - 1]) + ' – < ' + formatCut(cuts[i]);
        const li = document.createElement('li');
        const swatch = document.createElement('span');
        swatch.style.cssText = 'display:inline-block;width:12px;height:12px;border:1px solid #53675c;margin-right:4px;background:' + color;
        li.append(swatch, label);
        legend.append(li);
      });
    }

    function render() {
      const index = select.selectedIndex;
      const last = rows.at(-1);
      latest.textContent = `${labels[index]} ${number.format(last[index + 1])} · период от ${formatDate(last[0])}`;
      const points = rows.map((row, i) => [48 + i * 44, 172 - row[index + 1] * 150]);
      chart.innerHTML = `<svg role="img" aria-label="Графика на ${labels[index]} за 12 периода" viewBox="0 0 560 205" style="display:block;width:100%;max-width:560px">
        ${[0, .25, .5, .75, 1].map(tick => {
          const y = 172 - tick * 150;
          return `<path d="M48 ${y}H532" stroke="#bfd3c7"/><text x="42" y="${y + 4}" text-anchor="end" fill="#355448" font-size="12">${String(tick).replace('.', ',')}</text>`;
        }).join('')}
        <polyline points="${points.map(point => point.join(',')).join(' ')}" fill="none" stroke="${colors[index]}" stroke-width="3"/>
        ${points.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="4" fill="${colors[index]}"><title>${formatDate(rows[i][0])} · ${number.format(rows[i][index + 1])}</title></circle>`).join('')}
        <text x="48" y="194" fill="#355448" font-size="12">дек. 2025</text>
        <text x="532" y="194" text-anchor="end" fill="#355448" font-size="12">окт. 2026</text>
      </svg>`;
      renderLayer();
    }
    select.addEventListener('change', render);
    render();
  };
})();
