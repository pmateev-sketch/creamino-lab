"""Surface Map end-to-end checks: league filter, histories, pitch passport, match panel, golf/ski.
Run: python3 -m http.server 8765 &  then  python3 test/map_e2e.py [base-url] [mobile]"""
import os, sys, json
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('DEMO_URL', 'http://localhost:8765/') + 'map/'
MOBILE = len(sys.argv) > 2 and sys.argv[2] == 'mobile'
import os, tempfile
SHOTS = tempfile.gettempdir() + '/'
res = {}


def check(name, cond, info=''):
    res[name] = ('OK' if cond else 'FAIL') + (' · ' + str(info) if info else '')


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844} if MOBILE else {'width': 1400, 'height': 900},
                        device_scale_factor=1, permissions=['clipboard-read', 'clipboard-write'])
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and '429' not in m.text and errs.append('console:' + m.text))
    pg.goto(BASE, wait_until='networkidle', timeout=60000)
    pg.wait_for_timeout(1500)
    tabs = pg.eval_on_selector_all('header .tab', 'e=>e.map(x=>x.textContent)')
    check('menu', tabs == ['Стадиони по лиги', 'Спортни терени', 'Ски писти', 'Голф терени'], tabs)

    # League filter: markers only for that league
    for lv, label in [('1', 'Първа'), ('6', 'ЮИ')]:
        pg.select_option('[name=league]', lv); pg.wait_for_timeout(500)
        n = pg.evaluate("document.querySelectorAll('.league-stadium-marker').length")
        opts = pg.evaluate("[...document.querySelector('[name=stadium]').options].filter(o=>o.value).length")
        check('league ' + label + ' markers<=venues', 0 < n <= opts, f'{n} markers / {opts} venues')

    # First league stadium consistency: list -> marker -> goto
    pg.select_option('[name=league]', '1'); pg.wait_for_timeout(400)
    key = pg.evaluate("[...document.querySelector('[name=stadium]').options].find(o=>o.textContent.includes('Хювефарма')).value")
    pg.select_option('[name=stadium]', key); pg.wait_for_timeout(800)
    c1 = pg.evaluate("[CMAP.getCenter().lat.toFixed(4),CMAP.getCenter().lng.toFixed(4)]")
    pg.click('.league-goto'); pg.wait_for_timeout(800)
    c2 = pg.evaluate("[CMAP.getCenter().lat.toFixed(4),CMAP.getCenter().lng.toFixed(4)]")
    popup = pg.evaluate("document.querySelector('.leaflet-popup-content')?.innerText.slice(0,60)")
    check('list and goto same pitch', abs(float(c1[0])-float(c2[0]))<0.002 and c1[1]==c2[1] and key.startswith(c1[0][:5]), f'{key} {c1} {c2} popup={popup!r}')
    pg.evaluate("document.querySelector('.league-ratings').open=true")
    trend = pg.inner_text('.league-ratings div')
    check('summer change shows years', '→20' in trend.replace(' ', '') or '2025→2026' in trend, trend[:200].replace('\n', ' | '))
    hist = pg.inner_text('.lazur-history')
    check('monthly history visible', 'Sentinel' in hist and 'NDVI' in hist, hist[:120].replace('\n', ' | '))
    pg.select_option('.lazur-history select', 'EVI'); pg.wait_for_timeout(200)
    check('monthly EVI chart', pg.evaluate("document.querySelector('.lazur-chart svg').getAttribute('aria-label')").startswith('Графика на EVI'))

    # Checklist
    cl = pg.inner_text('.league-checklist div') if pg.is_visible('.league-checklist') or True else ''
    pg.evaluate("document.querySelector('.league-checklist').open=true")
    cl = pg.inner_text('.league-checklist div')
    check('checklist rendered', 'Последна проверка' in cl and 'Няма записана проверка' in cl, cl[:300].replace('\n', ' | '))

    # Local inspection save/reopen
    pg.evaluate("document.querySelector('.pitch-inspection-box').open=true")
    pg.select_option('.pitch-inspection [name=zone]', 'Южна врата')
    pg.select_option('.pitch-inspection [name=condition]', 'Нужна е намеса')
    pg.select_option('.pitch-inspection [name=action]', 'Аерация')
    pg.fill('.pitch-inspection [name=followup]', '2026-12-10')
    pg.fill('.pitch-inspection [name=note]', 'Протрита трева')
    pg.click('.pitch-inspection button[type=submit]'); pg.wait_for_timeout(300)
    st = pg.inner_text('.pitch-status')
    check('inspection saved', 'запазена' in st, st)
    pg.reload(wait_until='networkidle'); pg.wait_for_timeout(1500)
    pg.select_option('[name=league]', '1'); pg.wait_for_timeout(300)
    pg.select_option('[name=stadium]', key); pg.wait_for_timeout(600)
    insp = pg.inner_text('.pitch-inspections')
    check('inspection persists after reload', 'Южна врата' in insp and 'Нужна е намеса' in insp, insp[:120].replace('\n', ' | '))
    pg.evaluate("document.querySelector('.league-checklist').open=true")
    cl = pg.inner_text('.league-checklist div')
    check('checklist picks up inspection', 'нужна е намеса' in cl, '')
    # follow-up closes it
    pg.click('.pitch-inspections button'); pg.wait_for_timeout(200)
    pg.select_option('.pitch-inspection [name=condition]', 'Без забележки')
    pg.click('.pitch-inspection button[type=submit]'); pg.wait_for_timeout(300)
    insp = pg.inner_text('.pitch-inspections')
    check('follow-up closes record', 'Затворено с повторна проверка' in insp, insp[:200].replace('\n', ' | '))
    # match plan + report copy
    match_opt = pg.evaluate("document.querySelector('[name=match]').selectedOptions[0]?.textContent")
    pg.evaluate("document.querySelectorAll('.pitch-operations details').forEach(d=>d.open=true)")
    label = pg.inner_text('.pitch-match-label')
    check('match plan linked to fixture', bool(match_opt) and match_opt in label, f'{match_opt!r} / {label!r}')
    pg.locator('.pitch-match-tasks input').first.check(); pg.wait_for_timeout(200)
    pg.click('.pitch-copy'); pg.wait_for_timeout(300)
    clip = pg.evaluate("navigator.clipboard.readText()")
    check('report copied', 'Последни проверки' in clip and '✓ ' in clip and 'Сателитен сигнал' in clip, clip[:400].replace('\n', ' | '))

    # Opponent panel with moved match: Neftohimik 1962 (SE group) plays in Balgarovo
    pg.select_option('[name=league]', '6'); pg.wait_for_timeout(400)
    k2 = pg.evaluate("[...document.querySelector('[name=stadium]').options].find(o=>o.textContent.includes('Нефтохимик')).value")
    pg.select_option('[name=stadium]', k2); pg.wait_for_timeout(800)
    note = pg.inner_text('.match-note')
    check('moved match: host and actual pitch', 'Домакин: Нефтохимик 1962' in note and 'Българово' in note and 'преместен' in note, note.replace('\n', ' | '))
    head = pg.eval_on_selector_all('.match-metrics thead th', 'e=>e.map(x=>x.textContent)')
    check('comparison header names match pitch', any('Игрище на мача' in h for h in head), head)

    # Third league artificial pitch
    pg.select_option('[name=league]', '4'); pg.wait_for_timeout(400)
    k3 = pg.evaluate("[...document.querySelector('[name=stadium]').options].find(o=>o.textContent.includes('Дружба')).value")
    pg.select_option('[name=stadium]', k3); pg.wait_for_timeout(600)
    det = pg.inner_text('.league-detail')
    check('artificial label', 'Изкуствена настилка' in det, '')
    check('artificial passport fields', pg.is_visible('.pitch-artificial') or pg.query_selector('.pitch-artificial') is not None)
    opts = pg.evaluate("[...document.querySelector('[name=stadium]').options].map(o=>o.textContent).filter(t=>/Марин|Корабостроител/.test(t))")
    check('3rd league venue names fixed', len(opts) == 2, opts)

    # Lazur profile link
    pg.goto(BASE + '?pilot=lazur', wait_until='networkidle'); pg.wait_for_timeout(1800)
    h3 = pg.inner_text('.league-detail h3')
    check('?pilot=lazur opens Lazur', 'Лазур' in h3, h3)
    pg.screenshot(path=SHOTS + ('m_' if MOBILE else '') + 'lazur.png', full_page=False)

    # Legacy hash
    pg.goto(BASE + '#active', wait_until='networkidle'); pg.wait_for_timeout(1500)
    sub = pg.inner_text('#sub')
    check('legacy #active handled', 'вече не е част' in sub and pg.evaluate('location.hash') == '#turf', sub[:80])

    # Golf and ski
    pg.goto(BASE + '#golf', wait_until='networkidle'); pg.wait_for_timeout(1500)
    check('golf view', 'голф' in pg.inner_text('#h1').lower(), pg.inner_text('#h1'))
    pg.screenshot(path=SHOTS + ('m_' if MOBILE else '') + 'golf.png')
    pg.goto(BASE + '#piste', wait_until='networkidle'); pg.wait_for_timeout(2500)
    check('ski view', 'ски писти' in pg.inner_text('#h1'), pg.inner_text('#h1'))
    pg.screenshot(path=SHOTS + ('m_' if MOBILE else '') + 'ski.png')
    check('no JS errors', not errs, errs[:5])
    b.close()

print(json.dumps(res, ensure_ascii=False, indent=1))
