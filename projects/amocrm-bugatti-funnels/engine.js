/* Расчётный движок дашборда воронки «Магазин» (Bugatti).
 * Реализует правила DASHBOARD_LOGIC.md. Работает в браузере и в Node (регресс-тест).
 * Все границы дат — Алматы (UTC+5); совместимый режим tzOffsetSec=0 — для сверки с макетом. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FunnelEngine = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ST = {
    UNSORTED: 82087150, NEW: 82087154, RET_IGNORE: 82087166, RET_REAL: 83878718,
    RET_CLOSED: 83878722, BLOG_MARK: 83932038, OFFLINE: 82098450, INVOICE: 82098454,
    ONWAY: 82316442, WAITING: 82586270, TO_OFFLINE: 83931798, BLOG: 83931862,
    WON: 142, LOST: 143
  };
  var STAGE_NAMES = {
    82087150: 'Неразобранное', 82087154: 'Новая заявка', 82087166: 'Вернулся с Игнора',
    83878718: 'Вернулся с реализовано', 83878722: 'Вернулся с закрытых',
    83932038: 'Отметки блогеров/стилистов', 82098450: 'Оффлайн/резерв',
    82098454: 'Счёт выставлен/оплачен', 82316442: 'В пути', 82586270: 'Ожидание ответа',
    83931798: 'Передали в оффлайн', 83931862: 'Блогеры/стилисты',
    142: '✅ Успешно реализовано', 143: '❌ Закрыто и не реализовано'
  };
  var DYN_STAGES = [ST.NEW, ST.RET_IGNORE, ST.RET_REAL, ST.RET_CLOSED, ST.OFFLINE,
    ST.INVOICE, ST.ONWAY, ST.WAITING, ST.TO_OFFLINE, ST.WON, ST.LOST];
  var ENTRY_STAGES = [ST.UNSORTED, ST.NEW, ST.RET_IGNORE, ST.RET_REAL, ST.RET_CLOSED];

  // Каналы: приоритет правил из FUNNEL_LOGIC §3; теги блогер/таргет/каспи игнорируются
  var CHAN_RULES = [
    ['Bgt Alm', /bgt alm/i], ['Bgt Ast', /bgt ast/i], ['Bgt Disc', /bgt disc|buggati disc/i],
    ['Entiere', /entiere/i], ['Above', /above/i], ['WZ', /^wz\b|^wz\s|wz \(/i]
  ];
  var IGNORE_TAG = /блогер|таргет|каспи/i;
  var CHANNELS = ['Above', 'Bgt Disc', 'WZ', 'Bgt Alm', 'Bgt Ast', 'Entiere', 'Другое'];
  var CHAN_DISP = {
    'Above': 'Above & Beyond', 'Bgt Disc': 'Восход', 'WZ': 'WhatsApp/Telegram',
    'Bgt Alm': 'Bugatti Алматы', 'Bgt Ast': 'Bugatti Астана', 'Entiere': 'Entiere',
    'Другое': 'Без канала'
  };

  var RE_RET = /вернулся/i, RE_RC = /вернулся с закрыт/i, RE_RR = /вернулся с реализ/i,
    RE_RO = /вернулся с оффлайн/i, RE_IGN7 = /игнор 7/i;

  // Источник → [группа, лист]; решения заказчика 2026-07-03 (DASHBOARD_LOGIC §7)
  function mapSource(v) {
    if (!v) return null;
    if (/^wa /i.test(v)) return ['Платный', 'WhatsApp-таргет'];
    if (/^tlg /i.test(v)) return ['Платный', 'Telegram-таргет'];
    if (/каталог premiata/i.test(v)) return ['Платный', 'Каталог PREMIATA'];
    if (/таргет/i.test(v)) return ['Платный', 'Таргет прочий'];
    if (/каспи/i.test(v)) return ['Платный', 'Каспи'];
    if (/instagram/i.test(v)) return ['Органика', 'Instagram'];
    if (/2гис/i.test(v)) return ['Органика', '2гис'];
    if (/акция среда/i.test(v)) return ['Органика', 'Акция Среда'];
    if (/блогер/i.test(v)) return ['Партнёры', v];
    return ['Прочее', v];
  }
  var SRC_GROUPS = ['Платный', 'Органика', 'Партнёры', 'Прочее'];

  function createEngine(DATA, opts) {
    opts = opts || {};
    var TZ = (opts.tzOffsetSec !== undefined) ? opts.tzOffsetSec : 5 * 3600;
    // старт аналитики: 01.03.2026 00:00 в выбранной зоне периодов
    var DATA_START = Date.UTC(2026, 2, 1) / 1000 - TZ;
    // окно «заморозки» предыстории (в макете — полночь Алматы независимо от зоны периодов)
    var FROZEN_WIN = (opts.frozenWindowStartSec !== undefined)
      ? opts.frozenWindowStartSec : Date.UTC(2026, 2, 1) / 1000 - 5 * 3600;
    var GEN = DATA.generated;
    var DAY = 86400;

    // ---------- подготовка ----------
    var leads = [], leadById = {};
    for (var i = 0; i < DATA.leads.length; i++) {
      var raw = DATA.leads[i];
      var tags = raw.tags || [];
      var l = {
        id: raw.id, created: raw.created, status: raw.status, price: raw.price || 0,
        tags: tags, closeR: raw.closeR || null, realR: raw.realR || null,
        source: raw.source || null, waitR: raw.waitR || null,
        isTest: raw.closeR === 'Тест',
        events: [], visited: {},
        chan: 'Другое', retC: false, retR: false, retAny: false, retOff: false, ign7: false
      };
      for (var t = 0; t < tags.length; t++) {
        var tag = tags[t];
        if (RE_RC.test(tag)) l.retC = true;
        if (RE_RR.test(tag)) l.retR = true;
        if (RE_RET.test(tag)) l.retAny = true;
        if (RE_RO.test(tag)) l.retOff = true;
        if (RE_IGN7.test(tag)) l.ign7 = true;
      }
      outer: for (var c = 0; c < CHAN_RULES.length; c++) {
        for (var t2 = 0; t2 < tags.length; t2++) {
          if (IGNORE_TAG.test(tags[t2])) continue;
          if (CHAN_RULES[c][1].test(tags[t2])) { l.chan = CHAN_RULES[c][0]; break outer; }
        }
      }
      l.rep = l.retC || l.retR; // происхождение: повторная ⇔ теги закрытых/реализовано
      l.src = mapSource(l.source);
      leads.push(l); leadById[l.id] = l;
    }
    for (var e = 0; e < DATA.events.length; e++) {
      var ev = DATA.events[e];
      var ld = leadById[ev.lead];
      if (ld) ld.events.push(ev);
    }
    var events = [];
    for (var li = 0; li < leads.length; li++) {
      var L = leads[li];
      L.events.sort(function (a, b) { return a.at - b.at; });
      for (var k = 0; k < L.events.length; k++) {
        L.visited[L.events[k].to] = true;
        events.push(L.events[k]);
      }
    }
    events.sort(function (a, b) { return a.at - b.at; });

    var inP = function (t, A, B) { return t >= A && t <= B; };

    // ---------- реконструкция этапа на момент T ----------
    // Предыстория (created < DATA_START): реплей событий с FROZEN_WIN, без событий — текущий статус.
    // Сделки периода: честный реплей (фолбэк — from первого события).
    function stageAt(l, T) {
      if (l.created > T) return null;
      var evs = l.events, st = null, first = null, pre = null;
      for (var i2 = 0; i2 < evs.length; i2++) {
        var ev2 = evs[i2];
        if (l.created < DATA_START && ev2.at < FROZEN_WIN) {
          if (ev2.at <= T) pre = ev2.to; // реплей предыстории — фолбэк для живших дальше
          continue;
        }
        if (first === null) first = ev2;
        if (ev2.at <= T) st = ev2.to; else break;
      }
      if (st !== null) return st;
      if (l.created < DATA_START) {
        // T до старта аналитики — проба «замороженной предыстории»: текущий статус (§8),
        // чистка 01.03 растворяется в стартовом остатке (правило стартового долга, §5)
        if (T < DATA_START || first === null) return l.status;
        // T в живом диапазоне, события окна позже T: статус слепка «протёк» бы из
        // будущего — берём последний этап предыстории (как движок A макета)
        if (pre !== null) return pre;
        return first.from != null ? first.from : ST.UNSORTED;
      }
      if (first) return first.from != null ? first.from : ST.UNSORTED;
      return l.status;
    }

    // «на старте периода уже в Закрыто» (правило стартового долга, DASHBOARD_LOGIC §5)
    function frozenLostAt(l, A) {
      if (l.created >= DATA_START) return false;
      return stageAt(l, A - 1) === ST.LOST;
    }

    // ---------- периоды ----------
    function dayStart(t) { return Math.floor((t + TZ) / DAY) * DAY - TZ; }
    function fmtDM(t) {
      var d = new Date((t + TZ) * 1000);
      return String(d.getUTCDate()).padStart(2, '0') + '.' + String(d.getUTCMonth() + 1).padStart(2, '0');
    }
    var MONTHS_RU = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль',
      'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

    function listPeriods() {
      var res = [];
      var today0 = dayStart(GEN);
      res.push({ key: 'today', label: 'Сегодня (' + fmtDM(GEN) + ')', A: today0, B: GEN, prev: [today0 - DAY, today0 - 1] });
      res.push({ key: 'yest', label: 'Вчера', A: today0 - DAY, B: today0 - 1, prev: [today0 - 2 * DAY, today0 - DAY - 1] });
      res.push({ key: 'w7', label: '7 дней', A: today0 - 6 * DAY, B: GEN, prev: [today0 - 13 * DAY, today0 - 6 * DAY - 1] });
      // месяцы: с марта 2026 по текущий
      var d = new Date((DATA_START + TZ) * 1000);
      var y = d.getUTCFullYear(), m = d.getUTCMonth();
      var gd = new Date((GEN + TZ) * 1000);
      var prevKeyA = null, prevKeyB = null;
      while (y < gd.getUTCFullYear() || (y === gd.getUTCFullYear() && m <= gd.getUTCMonth())) {
        var A = Date.UTC(y, m, 1) / 1000 - TZ;
        var B = Math.min(Date.UTC(y, m + 1, 1) / 1000 - TZ - 1, GEN);
        res.push({
          key: y + '-' + String(m + 1).padStart(2, '0'),
          label: MONTHS_RU[m] + (y !== gd.getUTCFullYear() ? ' ' + y : ''),
          A: A, B: B, prev: prevKeyA !== null ? [prevKeyA, prevKeyB] : null
        });
        prevKeyA = A; prevKeyB = B;
        m++; if (m > 11) { m = 0; y++; }
      }
      res.push({ key: 'all', label: 'Весь период', A: DATA_START, B: GEN, prev: null });
      return res;
    }

    // ---------- KPI: обращения / продажи / офлайн ----------
    function metrics(A, B) {
      var r = {
        newByCh: {}, newTotal: 0,
        ret: { 'с закрытых': 0, 'с реализовано': 0, 'с игнора': 0, 'с оффлайна': 0 },
        retCh: { 'с закрытых': {}, 'с реализовано': {}, 'с игнора': {}, 'с оффлайна': {} },
        retTotal: 0, obr: 0,
        retWho: { silent: 0, refused: 0, buyer: 0 }, // молчун / отказник / повторный покупатель
        won: 0, wonNew: 0, wonRet: 0, wonSum: 0, wonPriceCnt: 0,
        wonChNR: {}, realR: {},
        off: 0, offChNR: {}
      };
      var i, l, ev;
      for (i = 0; i < leads.length; i++) {
        l = leads[i];
        if (l.isTest || !inP(l.created, A, B)) continue;
        if (l.retC) {
          r.ret['с закрытых']++; r.retCh['с закрытых'][l.chan] = (r.retCh['с закрытых'][l.chan] || 0) + 1;
          if (l.ign7) r.retWho.silent++; else r.retWho.refused++;
        } else if (l.retR) {
          r.ret['с реализовано']++; r.retCh['с реализовано'][l.chan] = (r.retCh['с реализовано'][l.chan] || 0) + 1;
          r.retWho.buyer++;
        } else if (!l.retAny) {
          r.newByCh[l.chan] = (r.newByCh[l.chan] || 0) + 1; r.newTotal++;
        }
      }
      var offSeen = {};
      for (i = 0; i < events.length; i++) {
        ev = events[i];
        if (!inP(ev.at, A, B)) continue;
        l = leadById[ev.lead];
        if (!l || l.isTest) continue;
        if (ev.to === ST.RET_IGNORE) {
          var kind = l.retOff ? 'с оффлайна' : 'с игнора';
          r.ret[kind]++; r.retCh[kind][l.chan] = (r.retCh[kind][l.chan] || 0) + 1;
        }
        if (ev.to === ST.WON) {
          r.won++;
          if (l.rep) r.wonRet++; else r.wonNew++;
          if (l.price > 0) { r.wonSum += l.price; r.wonPriceCnt++; }
          if (!r.wonChNR[l.chan]) r.wonChNR[l.chan] = [0, 0];
          r.wonChNR[l.chan][l.rep ? 1 : 0]++;
          var rr = l.realR || '';
          var rk = /50\/50/.test(rr) ? '50/50' : /100\/0/.test(rr) ? '100/0' : 'не указано';
          r.realR[rk] = (r.realR[rk] || 0) + 1;
        }
        if (ev.to === ST.TO_OFFLINE && !offSeen[ev.lead]) {
          offSeen[ev.lead] = true; r.off++;
          if (!r.offChNR[l.chan]) r.offChNR[l.chan] = [0, 0];
          r.offChNR[l.chan][l.rep ? 1 : 0]++;
        }
      }
      r.retTotal = r.ret['с закрытых'] + r.ret['с реализовано'] + r.ret['с игнора'] + r.ret['с оффлайна'];
      r.obr = r.newTotal + r.retTotal;
      return r;
    }

    // ---------- закрытия: отсев на входе vs потери дожима ----------
    function closures(A, B) {
      var r = {
        total: 0, auto: 0,
        wait: { count: 0, reasons: {} },   // из «Ожидания» (молчуны + ручные)
        entry: { count: 0, reasons: {} },  // отсев на входе (из Новой заявки / возвратных)
        other: { count: 0, reasons: {} },  // из рабочих этапов
        frozenSkipped: 0
      };
      for (var i = 0; i < events.length; i++) {
        var ev = events[i];
        if (ev.to !== ST.LOST || !inP(ev.at, A, B)) continue;
        var l = leadById[ev.lead];
        if (!l || l.isTest) continue;
        if (frozenLostAt(l, A)) { r.frozenSkipped++; continue; }
        r.total++;
        var reason = l.closeR || 'без причины';
        var bucket = ev.from === ST.WAITING ? r.wait
          : (ENTRY_STAGES.indexOf(ev.from) >= 0 ? r.entry : r.other);
        bucket.count++;
        bucket.reasons[reason] = (bucket.reasons[reason] || 0) + 1;
        if (ev.from === ST.WAITING) r.auto++;
      }
      return r;
    }

    // ---------- молчуны: судьба ушедших в ожидание ----------
    function silencers(A, B) {
      var r = { entered: 0, revived: 0, closedRobot: 0, closedManager: 0, waiting: 0 };
      for (var i = 0; i < leads.length; i++) {
        var l = leads[i];
        if (l.isTest) continue;
        var entry = null;
        for (var k = 0; k < l.events.length; k++) {
          if (l.events[k].to === ST.WAITING && inP(l.events[k].at, A, B)) { entry = k; break; }
        }
        if (entry === null) continue;
        r.entered++;
        var exit = null;
        for (var k2 = entry + 1; k2 < l.events.length; k2++) {
          if (l.events[k2].from === ST.WAITING) { exit = l.events[k2]; break; }
        }
        if (!exit) r.waiting++;
        else if (exit.to === ST.LOST) { if (exit.by === 0) r.closedRobot++; else r.closedManager++; }
        else r.revived++;
      }
      return r;
    }

    // ---------- конверсия по каналам (когорта созданных в периоде) ----------
    function conversion(A, B) {
      var rows = {};
      for (var c = 0; c < CHANNELS.length; c++) rows[CHANNELS[c]] = { n: 0, off: 0, pay: 0, won: 0 };
      var tot = { n: 0, off: 0, pay: 0, won: 0 };
      for (var i = 0; i < leads.length; i++) {
        var l = leads[i];
        if (l.isTest || !inP(l.created, A, B)) continue;
        var row = rows[l.chan];
        row.n++; tot.n++;
        if (l.visited[ST.TO_OFFLINE] || l.visited[ST.OFFLINE]) { row.off++; tot.off++; }
        if (l.visited[ST.INVOICE] || l.visited[ST.ONWAY]) { row.pay++; tot.pay++; }
        if (l.visited[ST.WON]) { row.won++; tot.won++; }
      }
      return { rows: rows, total: tot };
    }

    // ---------- поток обращений по дням ----------
    function dailyFlow(A, B) {
      var days = [];
      var idx = {};
      for (var t = dayStart(A); t <= B; t += DAY) {
        idx[t] = days.length;
        days.push({ t: t, label: fmtDM(t), byCh: {}, total: 0 });
      }
      function bump(at, ch) {
        var d = days[idx[dayStart(at)]];
        if (!d) return;
        d.byCh[ch] = (d.byCh[ch] || 0) + 1; d.total++;
      }
      for (var i = 0; i < leads.length; i++) {
        var l = leads[i];
        if (l.isTest || !inP(l.created, A, B)) continue;
        if (l.retC || l.retR || !l.retAny) bump(l.created, l.chan);
      }
      for (var e2 = 0; e2 < events.length; e2++) {
        var ev = events[e2];
        if (ev.to !== ST.RET_IGNORE || !inP(ev.at, A, B)) continue;
        var l2 = leadById[ev.lead];
        if (!l2 || l2.isTest) continue;
        bump(ev.at, l2.chan);
      }
      return days;
    }

    // ---------- когортная воронка ----------
    var FUNNEL_STEPS = [
      { key: 'zayavka', title: 'Заявка', stages: null, type: 'start' },
      { key: 'wait', title: 'Ожидание ответа', stages: [ST.WAITING], type: 'stage' },
      { key: 'ret_ign', title: 'Вернулся с Игнора', stages: [ST.RET_IGNORE], type: 'stage' },
      { key: 'off_res', title: 'Оффлайн/резерв', stages: [ST.OFFLINE], type: 'branchA' },
      { key: 'pay', title: 'Оплачено / в пути', stages: [ST.INVOICE, ST.ONWAY], type: 'branchB' },
      { key: 'won', title: 'Успешно реализовано', stages: [ST.WON], type: 'final' }
    ];
    function funnel(A, B) {
      var cohort = [];
      for (var i = 0; i < leads.length; i++) {
        var l = leads[i];
        if (!l.isTest && inP(l.created, A, B)) cohort.push(l);
      }
      var steps = [];
      for (var s = 0; s < FUNNEL_STEPS.length; s++) {
        var def = FUNNEL_STEPS[s];
        var st = { key: def.key, title: def.title, type: def.type, nw: 0, rp: 0, total: 0, chNR: {} };
        for (var j = 0; j < cohort.length; j++) {
          var l2 = cohort[j];
          if (def.stages) {
            var hit = false;
            for (var q = 0; q < def.stages.length; q++) if (l2.visited[def.stages[q]]) { hit = true; break; }
            if (!hit) continue;
          }
          if (!st.chNR[l2.chan]) st.chNR[l2.chan] = [0, 0];
          st.chNR[l2.chan][l2.rep ? 1 : 0]++;
          if (l2.rep) st.rp++; else st.nw++;
        }
        st.total = st.nw + st.rp;
        steps.push(st);
      }
      // побочная ветка: передали в оффлайн (когорта)
      var offC = { total: 0, chNR: {} };
      for (var j2 = 0; j2 < cohort.length; j2++) {
        var l3 = cohort[j2];
        if (!l3.visited[ST.TO_OFFLINE]) continue;
        offC.total++;
        if (!offC.chNR[l3.chan]) offC.chNR[l3.chan] = [0, 0];
        offC.chNR[l3.chan][l3.rep ? 1 : 0]++;
      }
      return { steps: steps, offCohort: offC, cohortSize: cohort.length };
    }
    // воронка по источникам (подвыборка когорты с заполненным источником)
    function funnelSrc(A, B) {
      var steps = [];
      var cohort = 0, empty = 0;
      for (var s = 0; s < FUNNEL_STEPS.length; s++) {
        steps.push({ key: FUNNEL_STEPS[s].key, title: FUNNEL_STEPS[s].title, type: FUNNEL_STEPS[s].type, total: 0, grp: {}, tree: {} });
      }
      for (var i = 0; i < leads.length; i++) {
        var l = leads[i];
        if (l.isTest || !inP(l.created, A, B)) continue;
        if (!l.src) { empty++; continue; }
        cohort++;
        var g = l.src[0], leaf = l.src[1];
        for (var s2 = 0; s2 < FUNNEL_STEPS.length; s2++) {
          var def = FUNNEL_STEPS[s2];
          if (def.stages) {
            var hit = false;
            for (var q = 0; q < def.stages.length; q++) if (l.visited[def.stages[q]]) { hit = true; break; }
            if (!hit) continue;
          }
          var st = steps[s2];
          st.total++;
          st.grp[g] = (st.grp[g] || 0) + 1;
          if (!st.tree[g]) st.tree[g] = {};
          if (!st.tree[g][leaf]) st.tree[g][leaf] = {};
          st.tree[g][leaf][l.chan] = (st.tree[g][leaf][l.chan] || 0) + 1;
        }
      }
      return { steps: steps, cohort: cohort, empty: empty };
    }

    // ---------- источники ----------
    function sources(A, B) {
      var r = { filled: 0, empty: 0, macro: {} };
      for (var i = 0; i < leads.length; i++) {
        var l = leads[i];
        if (l.isTest || !inP(l.created, A, B)) continue;
        if (!l.src) { r.empty++; continue; }
        r.filled++;
        var g = l.src[0], leaf = l.src[1];
        if (!r.macro[g]) r.macro[g] = {};
        if (!r.macro[g][leaf]) r.macro[g][leaf] = {};
        r.macro[g][leaf][l.chan] = (r.macro[g][leaf][l.chan] || 0) + 1;
      }
      return r;
    }

    // ---------- динамика по дням (весь диапазон данных) ----------
    function dynamics() {
      var dates = [], series = {};
      for (var s = 0; s < DYN_STAGES.length; s++) series[DYN_STAGES[s]] = [];
      for (var t = DATA_START; t <= GEN; t += DAY) {
        dates.push(fmtDM(t));
        var T = Math.min(t + DAY - 1, GEN);
        var cnt = {};
        for (var i = 0; i < leads.length; i++) {
          var l = leads[i];
          if (l.isTest) continue;
          var st = stageAt(l, T);
          if (st !== null) cnt[st] = (cnt[st] || 0) + 1;
        }
        for (var s2 = 0; s2 < DYN_STAGES.length; s2++)
          series[DYN_STAGES[s2]].push(cnt[DYN_STAGES[s2]] || 0);
      }
      var snapStart = {}, snapEnd = {};
      for (var i2 = 0; i2 < leads.length; i2++) {
        var l2 = leads[i2];
        if (l2.isTest) continue;
        var a = stageAt(l2, DATA_START - 1);
        snapStart[a === null ? 'None' : a] = (snapStart[a === null ? 'None' : a] || 0) + 1;
        var b = stageAt(l2, GEN);
        snapEnd[b === null ? 'None' : b] = (snapEnd[b === null ? 'None' : b] || 0) + 1;
      }
      return { dates: dates, series: series, snapStart: snapStart, snapEnd: snapEnd };
    }

    // ---------- прямо сейчас ----------
    function nowStats() {
      var r = { unsorted: 0, fresh: 0, waiting: 0, returns: 0, working: 0, offline: 0 };
      for (var i = 0; i < leads.length; i++) {
        var l = leads[i];
        if (l.isTest) continue;
        switch (l.status) {
          case ST.UNSORTED: r.unsorted++; break;
          case ST.NEW: r.fresh++; break;
          case ST.WAITING: r.waiting++; break;
          case ST.RET_IGNORE: case ST.RET_REAL: case ST.RET_CLOSED: r.returns++; break;
          case ST.OFFLINE: case ST.INVOICE: case ST.ONWAY: r.working++; break;
          case ST.TO_OFFLINE: r.offline++; break;
        }
      }
      return r;
    }

    return {
      ST: ST, STAGE_NAMES: STAGE_NAMES, DYN_STAGES: DYN_STAGES,
      CHANNELS: CHANNELS, CHAN_DISP: CHAN_DISP, SRC_GROUPS: SRC_GROUPS,
      generated: GEN, dataStart: DATA_START, tz: TZ,
      leadsCount: leads.length,
      listPeriods: listPeriods, metrics: metrics, closures: closures,
      silencers: silencers, conversion: conversion, dailyFlow: dailyFlow,
      funnel: funnel, funnelSrc: funnelSrc, sources: sources,
      dynamics: dynamics, nowStats: nowStats, stageAt: stageAt, fmtDM: fmtDM
    };
  }

  return { createEngine: createEngine };
}));
