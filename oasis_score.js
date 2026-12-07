window.__oasisRun = async () => {
  'use strict';
  const API = 'https://api.oasis.red';
  const q = new URLSearchParams(location.search);
  const g = q.get('guild'), r = q.get('race');
  if (!g || !r) { alert('guild と race が付いたレースページ（buy.html / race.html）で実行してください'); return; }

  let d;
  try { d = await fetch(API + '/api/race/by-id/' + g + '/' + r).then(x => x.json()); }
  catch (e) { alert('レースデータ取得に失敗: ' + e); return; }
  if (!d || !d.pets) { alert('レースデータがありません'); return; }

  const DIST = d.distance, SURF = d.surface;
  const WTAB = { '短距離': [1.4, 0.8, 1], 'マイル': [1.2, 1.2, 1], '中距離': [0.9, 1.3, 1], '長距離': [0.6, 1.0, 1] };
  const METERS = { '短距離': 1000, 'マイル': 1500, '中距離': 2000, '長距離': 2500 };
  const W = WTAB[DIST] || [1, 1, 1];
  const DSKILL = { '短距離': 'short_special', 'マイル': 'mile_special', '中距離': 'middle_special', '長距離': 'long_special' }[DIST];

  const kind = {};
  d.pets.forEach(p => { kind[p.adult_key] = (kind[p.adult_key] || 0) + 1; });

  const PASSIVE = {
    speed_s: [1.15, 1, 1], power_s: [1, 1.15, 1], stamina_s: [1, 1, 1.15],
    speed_l: [1.25, 1, 1], power_l: [1, 1.25, 1], stamina_l: [1, 1, 1.25],
    jack_of_all: [1.05, 1.05, 1.05],
    muscle_head: [0.9, 1.35, 1], speed_star: [1.35, 1, 0.9], steady_runner: [1, 0.9, 1.35]
  };
  const PNAME = {
    speed_s: 'スピード小', power_s: 'パワー小', stamina_s: 'スタミナ小',
    speed_l: 'スピード大', power_l: 'パワー大', stamina_l: 'スタミナ大',
    jack_of_all: '器用貧乏', muscle_head: '脳筋', speed_star: 'スピードスター', steady_runner: 'マイペース',
    gambler: '勝負師', turf_specialist: '芝得意', dirt_specialist: 'ダート得意',
    same_kind_boost: '同族嫌悪', short_special: '短距離得意', mile_special: 'マイル得意',
    middle_special: '中距離得意', long_special: '長距離得意',
    rocket_start: 'ロケットスタート', mid_acceleration: '中盤加速', final_kick: '末脚',
    energy_saver: '省エネ走法', pace_control: 'ペース配分', tenacious: '粘り腰',
    second_wind: 'セカンドウインド', consistency: '安定感', second_gear: '二の脚',
    long_spurt: 'ロングスパート', closer_stance: '差しの構え', deep_closer: '追い込み',
    front_runner: '逃げの心得', duel_spirit: '競り合い', solo_lead: '独走態勢',
    indomitable: '不屈', emergency_recovery: '緊急回復'
  };
  // 区間限定パッシブ（条件スキル扱い）。勝負師は5%抽選のため計算に含めない
  const PSEG = {
    rocket_start: { seg: 'early', mul: [1.12, 1, 1] },
    mid_acceleration: { seg: 'mid', mul: [1, 1.10, 1] },
    final_kick: { seg: 'late', mul: [1, 1.12, 1] },
    front_runner: { seg: 'early', mul: [1.08, 1.08, 1.08] },
    long_spurt: { seg: 'late', mul: [1, 1.07, 1] },
    closer_stance: { seg: 'mid', mul: [1, 1.08, 1] },
    deep_closer: { seg: 'late', mul: [1, 1.12, 1] },
    duel_spirit: { seg: null, mul: [1, 1.06, 1] },
    indomitable: { seg: null, mul: [1, 1.08, 1] }
  };

  const mul3 = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
  const STATW = [['スピード', 0], ['パワー', 1], ['スタミナ', 2]];

  function passives(p) {
    let m = [1, 1, 1];
    const always = [], cond = [];
    for (const k of [p.passive_skill, p.passive_skill_2]) {
      if (!k) continue;
      const nm = PNAME[k] || k;
      if (PASSIVE[k]) { m = mul3(m, PASSIVE[k]); always.push(nm); continue; }
      if (k === 'turf_specialist' && SURF === '芝') { m = mul3(m, [1.1, 1.1, 1.1]); always.push(nm); continue; }
      if (k === 'dirt_specialist' && SURF === 'ダート') { m = mul3(m, [1.1, 1.1, 1.1]); always.push(nm); continue; }
      if (k === 'same_kind_boost') {
        if (kind[p.adult_key] > 1) { m = mul3(m, [1.2, 1.2, 1.2]); always.push(nm + '(該当)'); }
        else always.push(nm + '(不発)');
        continue;
      }
      if (k === 'gambler') { always.push(nm + '(不発動として計算)'); continue; }
      if (k === DSKILL) { m = mul3(m, [1.15, 1.15, 1.15]); always.push(nm); continue; }
      if (PSEG[k]) { cond.push({ label: nm, text: '(パッシブ)', seg: PSEG[k].seg, mul: PSEG[k].mul }); continue; }
      if (/_special$|_specialist$/.test(k)) { always.push(nm + '(不一致)'); continue; }
      always.push(nm + '(倍率対象外)');
    }
    return { m, always, cond };
  }

  function parseEff(e) {
    const t = e.effect_description || '';
    const o = { label: e.effect_label || '', text: t, mul: [1, 1, 1], seg: null, always: false, none: false };
    const cl = (t.split(/[、で]/).filter(s => /上昇/.test(s)).pop()) || t;
    const up = cl.match(/([\d.]+)\s*[%％]\s*上昇/);
    if (up && !/消費量|回復/.test(cl)) {
      const v = 1 + parseFloat(up[1]) / 100;
      if (/全ステータス|全ステ/.test(cl)) { o.mul = [v, v, v]; }
      else STATW.forEach(([w, i]) => { if (cl.indexOf(w) >= 0) o.mul[i] *= v; });
    }
    if (o.mul[0] === 1 && o.mul[1] === 1 && o.mul[2] === 1) o.none = true;
    if (/常時|全ステータス|全ステ/.test(t)) o.always = true;
    else if (/序盤/.test(t)) o.seg = 'early';
    else if (/中盤/.test(t)) o.seg = 'mid';
    else if (/終盤/.test(t)) o.seg = 'late';
    return o;
  }

  const SEGS = ['early', 'mid', 'late'];
  const rows = d.pets.map(p => {
    const raw = [p.speed, p.power, p.stamina];
    const pv = passives(p);
    let base = pv.m;
    const alwaysGear = [], condList = pv.cond.slice();
    for (const it of [].concat(p.equipment || [], p.charm || [])) {
      const e = parseEff(it);
      if (e.none) { condList.push({ label: e.label, text: e.text, seg: e.seg, mul: [1, 1, 1], info: true }); continue; }
      if (e.always) { base = mul3(base, e.mul); alwaysGear.push(e.label + '(' + e.text + ')'); }
      else condList.push(e);
    }
    const eff = mul3(raw, base);
    const segEff = {};
    SEGS.forEach(k => {
      let m = base;
      condList.forEach(c => { if (!c.info && (c.seg === k || c.seg === null)) m = mul3(m, c.mul); });
      segEff[k] = mul3(raw, m);
    });
    return {
      name: p.display_name || p.name, odds: p.odds, raw, base, eff, segEff,
      passives: pv.always.join('\n'), always: alwaysGear.join('\n'),
      conds: condList.map(c => (c.seg ? { early: '[序盤]', mid: '[中盤]', late: '[終盤]' }[c.seg] : '[状況]') + c.label + '：' + c.text).join('\n')
    };
  });

  // ── スケール基準：このレースの補正後ステータスの平均。正規化モードで使用 ──
  const MEAN = [0, 1, 2].map(i => rows.reduce((s, r) => s + r.eff[i], 0) / rows.length);

  let MODE = 'raw'; // 'raw' = 実数値そのまま（既定・手計算と一致） / 'norm' = 正規化（平均100基準）
  const unit = i => MODE === 'norm' ? 100 / MEAN[i] : 1;
  const parts = e => [0, 1, 2].map(i => e[i] * unit(i) * W[i]);   // 重み後の3成分
  const score = e => { const p = parts(e); return p[0] + p[1]; };   // スタミナはスコアに含めない

  // 並び順: 'def' = 素スコア順（既定）/ 重み後の 's' スピード・'st' スタミナ・'p' パワー が高い順。オッズ更新でも保つ
  const SORTS = [['def', 'デフォルト'], ['s', 'スピード順'], ['st', 'スタミナ順'], ['p', 'パワー順']];
  const SIDX = { s: 0, p: 1, st: 2 };
  let SORT = SIDX[window.__oasisSortKey] != null ? window.__oasisSortKey : 'def';

  const f = (n, k) => n.toFixed(k);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const tri = (a, k) => a.map(v => f(v, k)).join(' / ');
  // 重み後の3成分。並べ替えに使っている成分だけ強調する
  const triHi = (a, k) => a.map((v, i) => SIDX[SORT] === i ? '<b class="hi">' + f(v, k) + '</b>' : f(v, k)).join(' / ');

  const HEAD = ['#', '馬名', 'オッズ', '実数値 S/P/St', '補正後 S/P/St', '重み後 S / P / (St)',
    '素スコア', '序盤', '中盤', '終盤', 'パッシブ(反映済)', '常時スキル(反映済)', '条件スキル(未反映)'];

  function build() {
    const sorted = rows.slice().sort((a, b) => SORT === 'def'
      ? score(b.eff) - score(a.eff)
      : (parts(b.eff)[SIDX[SORT]] - parts(a.eff)[SIDX[SORT]]) || (score(b.eff) - score(a.eff)));   // 同じ値なら素スコア順
    const dec = MODE === 'norm' ? 1 : 3;
    const LBL = { early: '序盤', mid: '中盤', late: '終盤' };
    const body = sorted.map((r, i) => {
      const b = score(r.eff), bp = parts(r.eff);
      // 条件発動時の重み後S/P/Stを、区間ごとに下段へ
      const sub = SEGS.filter(k => score(r.segEff[k]) > b + 0.005)
        .map(k => '<div class="sub">' + LBL[k] + ' ' + tri(parts(r.segEff[k]), dec) + '</div>').join('');
      return '<tr><td class="n">' + (i + 1) + '</td><td class="nm">' + esc(r.name) + '</td>' +
        '<td class="n">' + r.odds + '</td>' +
        '<td class="n dim">' + tri(r.raw, 0) + '</td>' +
        '<td class="n dim">' + tri(r.eff, 1) + '</td>' +
        '<td class="n">' + triHi(bp, dec) + sub + '</td>' +
        '<td class="n bs">' + f(b, 1) + '</td>' +
        SEGS.map(k => { const s = score(r.segEff[k]);
          return '<td class="n' + (s > b + 0.005 ? ' up' : '') + '">' + f(s, 1) + '</td>'; }).join('') +
        ['passives', 'always', 'conds'].map(k => '<td class="sk">' + esc(r[k] || '-') + '</td>').join('') +
        '</tr>';
    }).join('');
    document.getElementById('oscBody').innerHTML = body;
    document.getElementById('oscMode').textContent = MODE === 'norm' ? '正規化（平均=100）' : '実数値そのまま';
    document.querySelectorAll('#oasisScoreBox .sb').forEach(b => b.classList.toggle('on', b.dataset.k === SORT));
    const share = (() => { const t = rows.map(r => parts(r.eff)); const sum = t.reduce((a, p) => a + p[0] + p[1], 0);
      return [0, 1].map(i => Math.round(t.reduce((a, p) => a + p[i], 0) / sum * 100)); })();
    document.getElementById('oscHint').textContent = (MODE === 'norm'
      ? '各ステータスをこのレースの平均で割ってから重み付け（レース内比較専用）'
      : '実数値 × 重み。手計算と同じ値')
      + '　／　スコア＝S＋P（スタミナは参考表示のみ）　割合 S ' + share[0] + '% ・ P ' + share[1] + '%'
      + '　／　並び: ' + (SORT === 'def' ? '素スコアの高い順' : '重み後の' + { s: 'スピード', st: 'スタミナ', p: 'パワー' }[SORT] + 'が高い順');
    // TSV
    const th = ['#', '馬名', 'オッズ', 'S実数', 'P実数', 'St実数', 'S補正後', 'P補正後', 'St補正後',
      'S重み後', 'P重み後', 'St重み後', '素スコア', '序盤(発動)', '中盤(発動)', '終盤(発動)',
      'パッシブ(反映済)', '常時スキル(反映済)', '条件スキル(未反映)'];
    window.__oasisScore.tsv = [th.join('\t')].concat(sorted.map((r, i) => {
      const b = score(r.eff);
      return [i + 1, r.name, r.odds].concat(r.raw)
        .concat(r.eff.map(v => f(v, 3)))
        .concat(parts(r.eff).map(v => f(v, 3)))
        .concat([f(b, 3)])
        .concat(SEGS.map(k => f(score(r.segEff[k]), 3)))
        .concat([r.passives, r.always || '-', r.conds || '-']).join('\t');
    })).join('\n');
    window.__oasisScore.rows = sorted;
  }

  const old = document.getElementById('oasisScoreBox'); if (old) old.remove();
  const box = document.createElement('div');
  box.id = 'oasisScoreBox';
  box.innerHTML =
    '<style>#oasisScoreBox{position:fixed;inset:12px;z-index:999999;background:#12151c;color:#e8ecf3;' +
    'font:12px/1.5 system-ui,"Segoe UI",sans-serif;border:1px solid #3a4152;border-radius:10px;display:flex;' +
    'flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.6)}' +
    '#oasisScoreBox header{display:flex;gap:10px;align-items:center;padding:10px 14px;border-bottom:1px solid #2a3040;flex-wrap:wrap}' +
    '#oasisScoreBox h2{margin:0;font-size:14px;font-weight:700}' +
    '#oasisScoreBox .meta{color:#9aa4b8}' +
    '#oasisScoreBox .hint{color:#6f7a90;font-size:11px;width:100%;margin:-4px 0 0}' +
    '#oasisScoreBox button{background:#2b6cb0;color:#fff;border:0;border-radius:6px;padding:5px 12px;cursor:pointer;font-size:12px}' +
    '#oasisScoreBox button.x{background:#4a5568}#oasisScoreBox button.t{background:#2f6b52}' +
    '#oasisScoreBox .wrap{overflow:auto;flex:1;padding:0 8px 10px}' +
    '#oasisScoreBox table{border-collapse:collapse;width:100%}' +
    '#oasisScoreBox th,#oasisScoreBox td{border:1px solid #2a3040;padding:4px 7px;white-space:nowrap}' +
    '#oasisScoreBox th{position:sticky;top:0;background:#1b2130;font-weight:600}' +
    '#oasisScoreBox td.n{text-align:right;font-variant-numeric:tabular-nums;line-height:1.35}' +
    '#oasisScoreBox td.dim{color:#8d97ab}' +
    '#oasisScoreBox td.nm{font-weight:600}' +
    '#oasisScoreBox td.bs{font-weight:700;color:#e3b04b}' +
    '#oasisScoreBox .sub{font-size:10px;color:#79c39b;letter-spacing:-.02em}' +
    '#oasisScoreBox td.up{color:#79c39b;font-weight:600}' +
    '#oasisScoreBox td.sk{white-space:pre-line;min-width:170px;max-width:320px;font-size:11px;color:#b9c2d4;text-align:left}' +
    '#oasisScoreBox tbody tr:nth-child(odd){background:#161a24}' +
    '#oasisScoreBox .sorts{display:inline-flex;border:1px solid #3a4152;border-radius:7px;overflow:hidden}' +
    '#oasisScoreBox .sorts button.sb{background:#1b2130;color:#b9c2d4;border-radius:0;border-right:1px solid #3a4152;padding:5px 10px}' +
    '#oasisScoreBox .sorts button.sb:last-child{border-right:0}' +
    '#oasisScoreBox .sorts button.sb.on{background:#e3b04b;color:#12151c;font-weight:700}' +
    '#oasisScoreBox b.hi{color:#e3b04b}</style>' +
    '<header><h2>🏇 走行評価スコア</h2><span class="meta">' +
    esc(d.race_date + ' ' + d.race_time + '｜' + DIST + '(' + (METERS[DIST] || '?') + 'm)｜' + SURF +
      '｜重み S' + W[0] + ' / P' + W[1] + ' / St' + W[2]) +
    '</span><span class="sorts">' + SORTS.map(([k, t]) => '<button class="sb" data-k="' + k + '">' + t + '</button>').join('') + '</span>' +
    '<span style="flex:1"></span><span class="meta">方式: <b id="oscMode"></b></span>' +
    '<button id="oscReload">オッズ更新</button>' +
    '<button class="t" id="oscToggle">方式を切替</button>' +
    '<button id="oscCopy">TSVコピー</button><button class="x" id="oscClose">閉じる</button>' +
    '<p class="hint" id="oscHint"></p></header><div class="wrap"><table><thead><tr>' +
    HEAD.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody id="oscBody"></tbody></table></div>';
  document.body.appendChild(box);
  window.__oasisScore = { race: d, rows: rows, weights: W, mean: MEAN, tsv: '' };
  build();

  box.querySelector('#oscClose').onclick = () => box.remove();
  box.querySelector('#oscReload').onclick = e => { e.target.textContent = '更新中…'; window.__oasisRun(); };
  box.querySelector('#oscToggle').onclick = () => { MODE = MODE === 'norm' ? 'raw' : 'norm'; build(); };
  box.querySelectorAll('.sb').forEach(b => b.onclick = () => { SORT = b.dataset.k; window.__oasisSortKey = SORT; build(); });
  box.querySelector('#oscCopy').onclick = e => {
    navigator.clipboard.writeText(window.__oasisScore.tsv).then(() => {
      e.target.textContent = 'コピー済'; setTimeout(() => e.target.textContent = 'TSVコピー', 1500);
    });
  };
};
window.__oasisRun();