/* 2028 广东省考备考工作台 · 逻辑与视图 */
function packOf(w) {
  const c = CONTENT[w];
  if (c && c.pack) return c.pack;
  const ids = WEEK_PACK[w];
  if (!ids) return null;
  const secs = ids.map(function (id) { return CARDS[id]; }).filter(Boolean);
  return secs.length ? { sections: secs } : null;
}

/* ============================================================
   1. 工具函数
   ============================================================ */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const pad2 = n => String(n).padStart(2, "0");
const iso = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const todayISO = () => iso(new Date());
function parseISO(s) { const a = s.split("-").map(Number); return new Date(a[0], a[1] - 1, a[2]); }
function addDays(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
function fmtShort(s) { const d = parseISO(s); return (d.getMonth() + 1) + "/" + d.getDate(); }
function md(s) { const d = parseISO(s); return pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
function fmtCN(s) { const d = parseISO(s); return (d.getMonth() + 1) + " 月 " + d.getDate() + " 日 周" + "日一二三四五六"[d.getDay()]; }
function weekStart(n) { return addDays(parseISO(START), 7 * (n - 1)); }
function weekEnd(n) { return addDays(weekStart(n), 6); }
function weekISO(n) { return [iso(weekStart(n)), iso(weekEnd(n))]; }
function phaseOf(n) { for (const p of PHASES) if (n >= p.s && n <= p.e) return p; return PHASES[0]; }
function currentWeek() {
  const t = todayISO();
  if (t <= START) return 1;
  const diff = Math.floor((parseISO(t) - parseISO(START)) / 86400000);
  return Math.max(1, Math.min(TOTAL_WEEKS, Math.floor(diff / 7) + 1));
}
function daysToExam() { return Math.round((parseISO(EXAM) - parseISO(todayISO())) / 86400000); }
function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

const SUBJ = {
  xc: { name: "行测", cls: "xc" },
  zf: { name: "执法卷", cls: "zf" },
  sl: { name: "申论二", cls: "sl" },
  fp: { name: "复盘", cls: "fp" }
};
function subjTag(s) {
  const x = SUBJ[s] || SUBJ.fp;
  return '<span class="subj ' + x.cls + '">' + x.name + "</span>";
}

/* ============================================================
   2. 状态
   ============================================================ */
const DEFAULT_STATE = { v: 1, tasks: {}, time: {}, wrong: [], mocks: [], reviews: {}, prac: {}, daily: {}, ui: {} };
let S = loadState();
let storageOK = true;

function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
    const o = JSON.parse(raw);
    return Object.assign(JSON.parse(JSON.stringify(DEFAULT_STATE)), o);
  } catch (e) { return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); storageOK = true; }
  catch (e) { storageOK = false; }
}

function toast(msg, isErr) {
  const el = $("#toast");
  el.textContent = msg;
  el.className = "toast on" + (isErr ? " err" : "");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.className = "toast"; }, 1900);
}

/* ============================================================
   3. 任务单元
   ============================================================ */
function unitsOf(w) {
  const row = WEEKS[w - 1];
  return [
    { id: "w" + w + "-xc", s: "xc", t: row[0], day: null },
    { id: "w" + w + "-zf", s: "zf", t: row[1], day: null },
    { id: "w" + w + "-sl", s: "sl", t: row[2], day: null }
  ];
}
function isDone(id) { return !!(S.tasks[id] && S.tasks[id].done); }
function weekStats(w) {
  const u = unitsOf(w);
  const d = u.filter(x => isDone(x.id)).length;
  return { done: d, total: u.length, pct: u.length ? d / u.length : 0 };
}
function overallStats() {
  let done = 0, total = 0;
  for (let w = 1; w <= TOTAL_WEEKS; w++) { const s = weekStats(w); done += s.done; total += s.total; }
  return { done, total, pct: total ? done / total : 0 };
}
function streak() {
  const days = new Set(Object.values(S.tasks).filter(t => t.done && t.at).map(t => t.at));
  let n = 0, d = parseISO(todayISO());
  if (!days.has(iso(d))) d = addDays(d, -1);
  while (days.has(iso(d))) { n++; d = addDays(d, -1); }
  return n;
}
function totalMinutes() {
  return Object.values(S.time || {}).reduce((a, b) => a + (b || 0), 0);
}

/* ============================================================
   4. 渲染：通用
   ============================================================ */
const main = $("#main");

function blockHTML(b) {
  switch (b.t) {
    case "p": return "<p>" + b.x + "</p>";
    case "h": return "<h3>" + b.x + "</h3>";
    case "ul": return "<ul>" + b.x.map(i => "<li>" + i + "</li>").join("") + "</ul>";
    case "ol": return "<ol>" + b.x.map(i => "<li>" + i + "</li>").join("") + "</ol>";
    case "tip": return '<div class="tip"><span class="k">' + (b.k || "提示") + "</span><div>" + b.x + "</div></div>";
    case "warn": return '<div class="warnbox">' + b.x + "</div>";
    case "good": return '<div class="good">' + b.x + "</div>";
    case "quote": return '<div class="quote"><div class="lab">' + (b.lab || "材料") + "</div>" + b.x + "</div>";
    case "table":
      return '<table class="tb"><thead><tr>' + b.head.map(h => "<th>" + h + "</th>").join("") +
        "</tr></thead><tbody>" + b.rows.map(r => "<tr>" + r.map(c => "<td>" + c + "</td>").join("") + "</tr>").join("") +
        "</tbody></table>";
    case "ex":
      return b.items.map((e, i) =>
        '<div class="ex"><div class="q"><b>例 ' + (i + 1) + "</b>　" + e.q + "</div>" +
        "<details><summary>看解析</summary><div class=\"sol\">" + e.sol + "</div></details></div>").join("");
    case "quiz":
      return b.items.map((q, i) => {
        const qid = b.qid + "-" + (i + 1);
        return '<div class="quiz" id="' + qid + '"><div class="q"><b>' + (i + 1) + ".</b>　" + q.q + "</div>" +
          '<div class="opts">' + q.opts.map(o => '<div class="opt">' + o + "</div>").join("") + "</div>" +
          '<div class="bar"><button class="btn sm" data-act="rev" data-target="' + qid + '">看答案</button>' +
          '<button class="link" data-act="q2w" data-subj="' + (b.subj || "zf") + '" data-mod="' + esc(b.mod || "") +
          '" data-q="' + esc(q.q + " 【" + q.opts.join(" ") + "】") + '">记入错题</button></div>' +
          '<div class="ans"><b>答案：' + q.a + "</b><br>" + q.sol + "</div></div>";
      }).join("");
    default: return "";
  }
}

/* 阶段验收（只在这几周出现） */
const GATES = {
  11: { title: "阶段一验收", desc: "资料分析 ≥80%、判断 ≥70%、言语 ≥70%；能默画行政法体系图。达标再往下走，不达标补 1—2 周。" },
  28: { title: "阶段二验收", desc: "行测整卷 ≥62；执法卷客观题 ≥70%；申论二 ≥60。" },
  42: { title: "阶段三验收", desc: "行测连续三次 ≥70；执法整卷 ≥70；申论二 ≥65。" },
  48: { title: "报名完成", desc: "报名成功、缴费确认、卷种锁定；接下来只剩调状态。" },
  51: { title: "笔试周", desc: "2027-12-05（预计）。这一周只做三件事：看错题本、默写必背清单、把作息调到考试时间。" }
};

/* 有余力再做：按阶段给几条，不追踪、不做也不影响进度 */
const EXTRAS = {
  p1: ["数字推理 10 题找手感", "素材 2 条（基层治理 / 数字赋能）", "时政 3 条", "读 1 篇申论范文"],
  p2: ["错题回看 20 道", "读 1 篇申论范文", "时政 3 条", "数字推理 25 题"],
  p3: ["错题三刷 1 次", "弱项加练 1 套", "素材 2 条"],
  p4: ["翻一遍错题本", "默写必背清单 1 遍"],
  p5: ["只看错题本与必背清单", "把作息调到考试时间"]
};

/* 每个里程碑的「达标」标准：按关键词给一句可验证的话 */
const CRIT = {
  xc: [
    [/摸底/, "摸底卷有分数，知道自己的起点"],
    [/全真模考/, "按考试时段全真做两次，分数稳定"],
    [/整卷/, "限时 90 分钟，达到阶段目标分（含涂卡）"],
    [/真题回顾/, "近 5 年真题过一遍，重点看错题"],
    [/错题/, "错题三刷，同类不再错"],
    [/资料/, "单篇 5 题 6 分钟内，正确率 ≥80%"],
    [/图形/, "图形题 30 秒内决断，正确率 ≥70%"],
    [/判断/, "正确率 ≥70%"],
    [/言语/, "正确率 ≥75%"],
    [/数量|数字推理/, "数字推理 5 题对 4；数学运算只做会做的"],
    [/政治/, "多选题不丢分"],
    [/常识/, "不专门投入，凭积累"],
    [/混合|套题/, "限时完成，正确率不低于 70%"],
    [/./, "按计划完成，正确率不低于阶段目标"]
  ],
  zf: [
    [/整套/, "限时 150 分钟，客观题 ≥78%"],
    [/真题/, "按模块做完，能说出每题考哪一条"],
    [/必背|默写/, "默写全对，考前只看这一页"],
    [/新法/, "记录 3 部新规的要点与考法"],
    [/案例/, "四步法能独立走完：定性—找法—说理—结论"],
    [/错题/, "回查错题，同类不再错"],
    [/法治理论|习近平/, "核心要义能默写，50 题 ≥70%"],
    [/客观题|混合/, "正确率 ≥75%"],
    [/法/, "单部法 80 题，正确率 ≥75%"],
    [/./, "按计划完成，正确率不低于阶段目标"]
  ],
  sl: [
    [/复盘/, "四问写完，下周计划定下来"],
    [/拆题/, "材料能拆出问题/原因/对策；概括每道踩中 4 点以上"],
    [/整套|套/, "限时 150 分钟写完，字数达标"],
    [/大作文/, "40 分钟 900 字，结构完整、扣题"],
    [/概括/, "每道踩中 4 个以上要点"],
    [/对策/, "3 条可操作实招，与问题一一对应"],
    [/贯彻/, "格式正确、语体匹配"],
    [/素材/, "2 条能直接写进作文的素材"],
    [/./, "按计划完成"]
  ]
};

function criterion(subj, text) {
  const rules = CRIT[subj] || CRIT.xc;
  for (const r of rules) if (r[0].test(text)) return r[1];
  return "按计划完成";
}

/* ============================================================
   5. 视图：本周
   ============================================================ */
function renderWeek(w) {
  w = Math.max(1, Math.min(TOTAL_WEEKS, w || currentWeek()));
  const p = phaseOf(w);
  const [ws, we] = weekISO(w);
  const st = weekStats(w);
  const R = 52, C = 2 * Math.PI * R;
  const t = todayISO();
  const preStart = t < START;
  const afterExam = daysToExam() < 0;
  const isCur = w === currentWeek();
  const row = WEEKS[w - 1];
  const r5 = n => Math.max(5, Math.round(n / 5) * 5);
  const lo = r5(row[3] - 5), hi = r5(row[3] + 2);

  let html = '<div class="hero"><div class="eyebrow">' + p.name + " · " + p.desc + "</div>" +
    "<h1>第 " + w + " 周" + (isCur ? "　·　本周" : "") + "</h1>" +
    '<div class="dates">' + fmtCN(ws) + " — " + fmtCN(we) +
      (preStart && w === 1 ? "　·　距开营 " + Math.round((parseISO(START) - parseISO(t)) / 86400000) + " 天" : "") + "</div>" +
    '<div class="row">' +
      '<div class="stat"><b>' + st.done + " / " + st.total + "</b> 里程碑</div>" +
      '<div class="stat"><b>' + lo + "—" + hi + ' h</b> 参考投入</div>' +
      '<div class="stat"><b>' + (afterExam ? "已考完" : daysToExam() + " 天") + "</b>距笔试</div>" +
      '<div class="ring-wrap"><div class="ring-txt"><b id="pctTxt">' + Math.round(st.pct * 100) + '%</b>完成度</div>' +
        '<svg class="ring" viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="' + R + '"></circle>' +
        '<circle class="fg" id="ringFg" cx="60" cy="60" r="' + R + '" style="stroke-dasharray:' +
        (C * st.pct).toFixed(1) + " " + C.toFixed(1) + '"></circle></svg></div>' +
    "</div></div>";

  const g = GATES[w];
  if (g) {
    html += '<div class="card gate"><div class="card-h"><h2>' + g.title + "</h2>" +
      '<span class="tag">第 ' + w + ' 周</span></div><p class="small" style="margin:0">' + g.desc + "</p></div>";
  }

  html += '<div class="card"><div class="card-h"><h2>本周三个里程碑</h2><span class="tag">做完打勾</span>' +
    '<span class="right">顺序、时间自定</span></div>' +
    '<p class="muted small" style="margin:-2px 0 8px">不排到天：一周内完成这三件事就算达标，哪天做、分几次都随你。</p>' +
    unitsOf(w).map(goalHTML).join("");
  if (row[4]) {
    html += '<div class="tip" style="margin-top:12px"><span class="k">本周备注</span><div>' + row[4] + "</div></div>";
  }
  html += '<div class="tip" style="margin-top:8px"><span class="k">投入</span><div>参考 ' + lo + "—" + hi +
    " 小时，可拆成 3—6 次；每周至少留一次 3 小时以上的整块时间，用来做限时训练。</div></div></div>";

  const ex = EXTRAS[p.color] || [];
  if (ex.length) {
    html += '<div class="card"><div class="card-h"><h2>有余力再做</h2><span class="tag">不做也不影响进度</span></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
      ex.map(x => '<span class="chip">' + x + "</span>").join("") + "</div></div>";
  }

  const wkPack = packOf(w);
  const hasPack = !!wkPack;
  html += '<div class="card"><div class="card-h"><h2>学习包</h2>' +
    '<span class="tag">' + (hasPack ? "知识点＋例题＋自测" : "要点版") + "</span>" +
    '<span class="right"><a href="#/pack/' + w + '">打开完整学习包 →</a></span></div>';
  if (hasPack) {
    html += '<div class="grid g3">' + wkPack.sections.slice(0, 4).map(s =>
      '<a class="kpi" href="#/pack/' + w + '" style="display:block"><div class="lab">' + s.nav +
      '</div><div style="font-size:14px;font-weight:600;color:#1f3864;margin-top:4px">' + s.title.replace(/^[一二三四五]、/, "") +
      "</div></a>").join("") + "</div>";
  } else if (CONTENT[w] && CONTENT[w].points) {
    html += '<ul style="margin:0;padding-left:20px">' + CONTENT[w].points.map(x => "<li>" + x + "</li>").join("") + "</ul>";
  } else {
    html += '<p class="muted small" style="margin:0">这一周按上面三个里程碑执行即可；详细学习包目前开放到第 4 周，后续按进度补充。</p>';
  }
  html += "</div>";

  const rv = S.reviews[w] || {};
  html += '<div class="card"><div class="card-h"><h2>周复盘</h2><span class="tag">周日 10—30 分钟</span>' +
    '<span class="right">自动保存</span></div>' +
    '<form data-form="review" data-week="' + w + '">' +
    '<div class="row2"><div class="field"><label>① 三个里程碑完成了几个</label><input name="rate" value="' + esc(rv.rate || "") + '" placeholder="如 2/3"></div>' +
    '<div class="field"><label>② 最大的进步（具体到题型）</label><input name="good" value="' + esc(rv.good || "") + '" placeholder="一句话"></div></div>' +
    '<div class="field"><label>③ 最大的问题（只写一个）</label><input name="bad" value="' + esc(rv.bad || "") + '" placeholder="一句话"></div>' +
    '<div class="field"><label>④ 下周只改一件事</label><input name="next" value="' + esc(rv.next || "") + '" placeholder="一句话"></div>' +
    '<div class="row2"><div class="field"><label>状态</label><select name="status">' +
    ["正常推进", "落后", "补课", "停滞"].map(s => '<option' + (rv.status === s ? " selected" : "") + ">" + s + "</option>").join("") +
    '</select></div><div class="field" style="justify-content:flex-end"><button class="btn p" type="submit">保存复盘</button></div></div>' +
    "</form></div>";

  html += '<div class="card" style="display:flex;align-items:center;gap:10px">' +
    (w > 1 ? '<a class="btn" href="#/week/' + (w - 1) + '">← 第 ' + (w - 1) + " 周</a>" : "") +
    '<a class="btn ghost" href="#/plan">全部 51 周</a>' +
    (w < TOTAL_WEEKS ? '<a class="btn" href="#/week/' + (w + 1) + '">第 ' + (w + 1) + " 周 →</a>" : "") +
    '<span class="spacer"></span><span class="muted small">阶段：' + p.name + "（第 " + p.s + "—" + p.e + " 周）</span>" +
    '<button class="btn ghost" data-act="print">打印本周</button></div>';

  main.innerHTML = html;
  updateNav("week", w);
}

function goalHTML(u) {
  const done = isDone(u.id);
  const title = esc(u.t).replace(/^(行测|执法卷|申论二|申论)\s*[：:·]?\s*/, "");
  return '<label class="task goal ' + (done ? "done" : "") + '"><input type="checkbox" data-task="' + u.id + '"' +
    (done ? " checked" : "") + '><div class="body"><div class="t">' + subjTag(u.s) + title + "</div>" +
    '<div class="m">达标：' + criterion(u.s, u.t) + "</div></div></label>";
}

/* ============================================================
   6. 视图：51 周计划
   ============================================================ */
function renderPlan() {
  const cur = currentWeek();
  let rows = "";
  for (let w = 1; w <= TOTAL_WEEKS; w++) {
    const p = phaseOf(w);
    const st = weekStats(w);
    const [ws, we] = weekISO(w);
    const row = WEEKS[w - 1];
    rows += '<tr class="' + (w === cur ? "cur" : "") + '" data-act="go" data-w="' + w + '" style="cursor:pointer">' +
      '<td class="wk">' + w + (w === cur ? " ●" : "") + "</td>" +
      "<td class=\"nowrap muted\">" + fmtShort(ws) + "—" + fmtShort(we) + "</td>" +
      '<td><span class="pill ' + p.color + '">' + p.name + "</span></td>" +
      '<td class="hx">' + esc(row[0]) + "</td>" +
      '<td class="zf">' + esc(row[1]) + "</td>" +
      '<td class="sl">' + esc(row[2]) + "</td>" +
      '<td style="min-width:90px"><div class="mini"><i style="width:' + Math.round(st.pct * 100) + '%"></i></div>' +
      '<span class="small muted">' + st.done + "/" + st.total + "</span></td></tr>";
  }
  main.innerHTML = '<div class="page-head"><div><h1>51 周计划</h1>' +
    '<div class="sub">一周只做三个里程碑，点任意一行查看；蓝点是你现在所在的周。</div></div>' +
    '<div class="spacer"></div><a class="btn p" href="#/week/' + cur + '">回到本周</a></div>' +
    '<div class="card flat" style="max-height:calc(100vh - 210px);overflow:auto">' +
    '<table class="ptable"><thead><tr><th>周</th><th>日期</th><th>阶段</th><th>行测</th><th>执法卷</th><th>申论二</th><th>里程碑</th></tr></thead>' +
    "<tbody>" + rows + "</tbody></table></div>";
  updateNav("plan");
}

/* ============================================================
   7. 视图：学习包
   ============================================================ */
function renderPack(w) {
  w = Math.max(1, Math.min(TOTAL_WEEKS, w || currentWeek()));
  const c = CONTENT[w];
  const pack = packOf(w);
  if (!pack) {
    let body = "";
    if (c && c.points) body = "<ul>" + c.points.map(x => "<li>" + x + "</li>").join("") + "</ul>";
    main.innerHTML = '<div class="page-head"><div><h1>第 ' + w + " 周 · 学习包</h1>" +
      '<div class="sub">详细学习包正在逐周补齐，这一周按三个里程碑执行即可。</div></div>' +
      '<div class="spacer"></div><a class="btn" href="#/week/' + w + '">← 返回本周任务</a></div>' +
      '<div class="card prose"><h3>本周要点</h3>' + (body || "<p class=\"muted\">这一周没有专属知识卡：执行上面的三个里程碑，方法类问题回看第 1 周学习包。</p>") + "</div>";
    updateNav("pack", w);
    return;
  }

  const secs = pack.sections;
  const pts = (typeof WEEK_POINTS !== "undefined" && WEEK_POINTS[w]) || null;
  const quiz = [];
  secs.forEach(function (s) {
    s.blocks.forEach(function (b) {
      if (b.t === "quiz") {
        (b.items || []).forEach(function (it) {
          quiz.push({ it: it, subj: b.subj || s.subj || "xc", mod: b.mod || s.title, card: s.id, kp: s.title });
        });
      }
    });
  });

  let html = '<div class="page-head"><div><h1>第 ' + w + " 周 · 学习包</h1>" +
    '<div class="sub">' + fmtCN(weekISO(w)[0]) + " — " + fmtCN(weekISO(w)[1]) + "　·　" + phaseOf(w).name + "</div></div>" +
    '<div class="spacer"></div><a class="btn" href="#/week/' + w + '">← 返回本周任务</a></div>';

  html += '<div class="section-nav">' +
    (pts ? '<a href="#/pack/' + w + '/points">学习点</a>' : "") +
    secs.map(function (s) { return '<a href="#/pack/' + w + "/" + s.id + '">' + s.nav + "</a>"; }).join("") +
    (quiz.length ? '<a href="#/pack/' + w + '/practice">练习 ' + quiz.length + " 题</a>" : "") +
    "</div>";

  if (pts) {
    html += '<div class="card" id="points"><div class="card-h"><h2>本周学习点</h2>' +
      '<span class="tag">先过这一页，再看讲解</span><span class="right">' + pts.length + " 条</span></div>" +
      '<ol class="pts">' + pts.map(function (p) { return "<li>" + p + "</li>"; }).join("") + "</ol></div>";
  }

  secs.forEach(function (s) {
    const cm = masteryOf(s.id);
    html += '<div class="card prose" id="' + s.id + '"><div class="card-h"><h2>' + s.title + "</h2>" +
      '<span class="tag"><span class="dot ' + cm.level + '"></span>' + cm.label + "</span></div>";
    s.blocks.forEach(function (b) {
      if (b.t === "quiz") return;
      html += blockHTML(b);
    });
    html += "</div>";
  });

  if (quiz.length) {
    html += '<div class="card" id="practice"><div class="card-h"><h2>本周练习</h2>' +
      '<span class="tag">' + quiz.length + " 题</span><span class=\"right\">做完再看答案</span></div>" +
      '<p class="muted small" style="margin:-2px 0 10px">按顺序做，做完一题点一次「看答案」；错题直接点「记入错题」。</p>' +
      quiz.map(function (q, i) { return quizItemHTML(q, i + 1); }).join("") + "</div>";
  }

  html += '<div class="card center muted small">学完这一包，回到 <a href="#/week/' + w + '">本周任务</a> 打勾；错题会自动进错题本。</div>';
  main.innerHTML = html;
  updateNav("pack", w);
}

function quizItemHTML(q, n, prefix) {
  prefix = prefix || "prac";
  const id = prefix + "-" + n;
  const it = q.it;
  return '<div class="quiz" id="' + id + '" data-card="' + esc(q.card || "") + '" data-wrong="' + esc(q.wrongId || "") +
    '" data-q="' + esc(it.q) + '">' +
    '<div class="q"><b>' + n + ".</b>　" + it.q + "</div>" +
    '<div class="opts">' + it.opts.map(function (o) { return '<div class="opt">' + o + "</div>"; }).join("") + "</div>" +
    '<div class="bar"><button class="btn sm" data-act="rev" data-target="' + id + '">看答案</button>' +
    '<button class="link" data-act="q2w" data-subj="' + q.subj + '" data-mod="' + esc(q.mod) +
    '" data-card="' + esc(q.card || "") + '" data-kp="' + esc(q.kp || "") +
    '" data-q="' + esc(it.q + " 【" + it.opts.join(" ") + "】") + '">记入错题</button></div>' +
    '<div class="ans"><b>答案：' + it.a + "</b><br>" + it.sol +
    '<div class="markbar"><button class="btn sm ok" data-act="mark" data-ok="1">✓ 做对了</button>' +
    '<button class="btn sm bad" data-act="mark" data-ok="0">✗ 做错了</button>' +
    '<span class="marked small muted"></span></div></div></div>';
}

/* ============================================================
   8. 视图：错题本
   ============================================================ */
let wFilter = { subj: "all", reason: "all", q: "", kp: "all" };
let editingId = null;

function renderWrong() {
  const list = S.wrong.slice().reverse().filter(function (x) {
    if (wFilter.subj !== "all" && x.subject !== wFilter.subj) return false;
    if (wFilter.reason !== "all" && x.reason !== wFilter.reason) return false;
    if (wFilter.kp !== "all" && (x.card || "") !== wFilter.kp) return false;
    if (wFilter.q) {
      const t = (x.source + " " + x.note + " " + x.module + " " + (x.kp || "")).toLowerCase();
      if (t.indexOf(wFilter.q.toLowerCase()) < 0) return false;
    }
    return true;
  });
  const total = S.wrong.length;
  const mastered = S.wrong.filter(function (x) { return x.mastered; }).length;
  const kpCount = {};
  S.wrong.forEach(function (x) { if (x.card) kpCount[x.card] = (kpCount[x.card] || 0) + 1; });
  const kpRank = Object.keys(kpCount).sort(function (a, b) { return kpCount[b] - kpCount[a]; });

  let html = '<div class="page-head"><div><h1>错题本</h1>' +
    '<div class="sub">每道题自动归到知识点；同一知识点错得多，就是下一步要补的地方。</div></div>' +
    '<div class="spacer"></div><span class="chip">共 ' + total + ' 道</span>' +
    '<span class="chip ok">已掌握 ' + mastered + " 道</span>" +
    '<a class="btn p sm" href="#/retry" style="margin-left:8px">错题重练 →</a></div>';

  if (kpRank.length) {
    html += '<div class="card"><div class="card-h"><h2>按知识点看</h2><span class="tag">点一下只看这个知识点</span></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      kpRank.slice(0, 10).map(function (id) {
        return '<button class="chip" data-act="fkp" data-kp="' + id + '" style="cursor:pointer;border-color:' +
          (wFilter.kp === id ? "var(--blue)" : "var(--line)") + '">' + esc(kpTitle(id)) + "　" + kpCount[id] + "</button>";
      }).join("") +
      (wFilter.kp !== "all" ? '<button class="chip" data-act="fkp" data-kp="all" style="cursor:pointer">显示全部</button>' : "") +
      "</div></div>";
  }

  html += '<div class="card"><div class="card-h"><h2>手动记一道</h2><span class="right">学习包里的「记入错题」会自动带知识点</span></div>' +
    '<form data-form="wrong"><div class="row3">' +
    '<div class="field"><label>科目</label><select name="subject">' +
    Object.keys(SUBJ).filter(function (k) { return k !== "fp"; }).map(function (k) {
      return '<option value="' + k + '">' + SUBJ[k].name + "</option>";
    }).join("") + "</select></div>" +
    '<div class="field"><label>模块</label><input name="module" placeholder="如 资料分析·比重"></div>' +
    '<div class="field"><label>来源</label><input name="source" placeholder="如 2026 广东行测 43 题"></div></div>' +
    '<div class="row2"><div class="field"><label>知识点（不选则按模块自动归类）</label><select name="kpcard">' +
    '<option value="">自动归类</option>' +
    Object.keys(CARDS).map(function (id) {
      return '<option value="' + id + '">' + esc(CARDS[id].title) + "</option>";
    }).join("") + "</select></div>" +
    '<div class="field"><label>错因</label><select name="reason">' +
    ["知识盲区", "审题偏差", "方法不对", "速度不够", "心态波动"].map(function (x) { return "<option>" + x + "</option>"; }).join("") +
    "</select></div></div>" +
    '<div class="field"><label>正确思路（一句话：下次遇到怎么做）</label>' +
    '<input name="note" placeholder="如 先看选项差距，差距大用截位直除"></div>' +
    '<button class="btn p" type="submit">加入错题本</button></form></div>';

  html += '<div class="card"><div class="card-h"><h2>全部错题</h2><span class="right">' + list.length + " 条</span></div>" +
    '<div class="row3" style="margin-bottom:6px">' +
    '<div class="field" style="margin:0"><label>科目</label><select id="fSubj">' +
    '<option value="all">全部</option>' + Object.keys(SUBJ).filter(function (k) { return k !== "fp"; }).map(function (k) {
      return '<option value="' + k + '"' + (wFilter.subj === k ? " selected" : "") + ">" + SUBJ[k].name + "</option>";
    }).join("") + "</select></div>" +
    '<div class="field" style="margin:0"><label>错因</label><select id="fReason">' +
    '<option value="all">全部</option>' + ["知识盲区", "审题偏差", "方法不对", "速度不够", "心态波动"].map(function (x) {
      return '<option' + (wFilter.reason === x ? " selected" : "") + ">" + x + "</option>";
    }).join("") + "</select></div>" +
    '<div class="field" style="margin:0"><label>搜索</label><input id="fQ" value="' + esc(wFilter.q) + '" placeholder="知识点/模块/来源/思路"></div></div>' +
    (wFilter.kp !== "all" ? '<div class="small" style="margin:-2px 0 8px">当前只看：<b>' + esc(kpTitle(wFilter.kp)) + "</b>　" +
      '<button class="link" data-act="fkp" data-kp="all">清除</button></div>' : "");

  if (!list.length) {
    html += '<div class="empty">还没有错题。做题时点「记入错题」，会自动带上知识点。</div>';
  } else {
    html += '<div class="wlist">' + list.map(function (x) {
      const isEd = editingId === x.id;
      const kp = x.card ? kpTitle(x.card) : (x.kp || "");
      return '<div class="witem"><div class="top">' + subjTag(x.subject) + "<span>" + esc(x.module) + "</span>" +
        "<span>·</span><span>" + esc(x.source) + "</span><span>·</span><span>" + x.date + "</span>" +
        '<span class="pill">' + esc(x.reason) + "</span>" +
        (kp ? '<span class="chip" style="background:#f0f5fb;color:#2f4c8a;border-color:#dbe6f3">' + esc(kp) + "</span>" : '<span class="pill">未归类</span>') +
        (x.mastered ? '<span class="chip ok">已掌握</span>' : (x.streak ? '<span class="chip">连对 ' + x.streak + "/3</span>" : "")) +
        '<span style="margin-left:auto"></span>' +
        '<button class="link" data-act="editW" data-id="' + x.id + '">' + (isEd ? "取消" : "编辑") + "</button>" +
        '<button class="link" data-act="masterW" data-id="' + x.id + '">' + (x.mastered ? "标记未掌握" : "标记已掌握") + "</button>" +
        '<button class="link" data-act="delW" data-id="' + x.id + '">删除</button></div>' +
        (isEd
          ? '<div class="field" style="margin-top:6px"><textarea id="ed-' + x.id + '">' + esc(x.note) + "</textarea>" +
            '<select id="kpsel-' + x.id + '" class="libsearch" style="margin:6px 0 0">' +
            '<option value=""' + (!x.card ? " selected" : "") + ">未归类</option>" +
            Object.keys(CARDS).map(function (id) {
              return '<option value="' + id + '"' + (x.card === id ? " selected" : "") + ">" + esc(CARDS[id].title) + "</option>";
            }).join("") + "</select>" +
            
            '<div style="display:flex;gap:8px;margin-top:6px"><button class="btn p sm" data-act="saveW" data-id="' + x.id + '">保存</button>' +
            '<button class="btn sm" data-act="editW" data-id="' + x.id + '">取消</button></div></div>'
          : '<div class="note">' + (x.note ? esc(x.note) : '<span class="muted">（还没写正确思路）</span>') + "</div>") +
        "</div>";
    }).join("") + "</div>";
  }
  html += "</div>";
  main.innerHTML = html;
  updateNav("wrong");
}

/* ============================================================
   8.5 视图：模考模式（限时整卷）
   ============================================================ */
const EXAM_GROUPS = [
  { key: "资料分析", cards: ["xc-ziliao-pingjun", "xc-ziliao-susuan"], n: 20, field: "p1" },
  { key: "言语理解", cards: ["xc-chengyu", "xc-pianduan"], n: 15, field: "p3" },
  { key: "判断推理", cards: ["xc-dingyi", "xc-luoji", "xc-jiaqiang", "xc-tuxing"], n: 25, field: "p2" },
  { key: "政治理论", cards: ["xc-zhengzhi"], n: 10 },
  { key: "数量关系", cards: ["xc-shuzi", "xc-gongcheng", "xc-paile"], n: 15 },
  { key: "常识应用", cards: ["xc-changshi"], n: 5 }
];

let examState = null;
let examTimer = null;

function shuffleArr(a) {
  const arr = a.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

function examBuild(mode) {
  const all = allQuestions();
  let list = [];
  if (mode === "xc") {
    EXAM_GROUPS.forEach(function (g) {
      const pool = shuffleArr(all.filter(function (x) { return g.cards.indexOf(x.card) >= 0; }));
      pool.slice(0, g.n).forEach(function (x) {
        list.push({ q: x, grp: g.key, field: g.field || "" });
      });
    });
  } else {
    const pool = shuffleArr(all.filter(function (x) { return x.subj === "zf"; }));
    pool.slice(0, 50).forEach(function (x) { list.push({ q: x, grp: "执法卷客观", field: "" }); });
  }
  return list;
}

function examStart(mode) {
  const list = examBuild(mode);
  examState = {
    mode: mode, list: list, ans: list.map(function () { return null; }),
    i: 0, t0: Date.now(), limit: mode === "xc" ? 90 * 60 : 55 * 60,
    done: false
  };
  if (location.hash === "#/examrun") renderExamRun(); else location.hash = "#/examrun";
  if (examTimer) clearInterval(examTimer);
  examTimer = setInterval(examTick, 1000);
}

function examTick() {
  if (!examState || examState.done) return;
  const left = examState.limit - Math.floor((Date.now() - examState.t0) / 1000);
  const el = document.getElementById("exTime");
  if (left <= 0) {
    if (el) el.textContent = "00:00";
    examFinish(true);
    return;
  }
  if (el) {
    el.textContent = pad2(Math.floor(left / 60)) + ":" + pad2(left % 60);
    el.classList.toggle("low", left <= 300);
  }
}

function examFinish(force) {
  if (!examState || examState.done) return;
  if (!force) {
    const un = examState.ans.filter(function (a) { return !a; }).length;
    if (!confirm(un ? "还有 " + un + " 题未答，确定交卷？" : "确定交卷？")) return;
  }
  examState.done = true;
  if (examTimer) { clearInterval(examTimer); examTimer = null; }
  const st = examState;
  st.ans.forEach(function (a, idx) {
    if (a) a.ok = String.fromCharCode(65 + a.chosen) === st.list[idx].q.it.a;
  });
  const total = st.list.length;
  const ok = st.ans.filter(function (a) { return a && a.ok; }).length;
  const pct = Math.round(ok / total * 100);
  const sec = Math.min(st.limit, Math.round((Date.now() - st.t0) / 1000));

  // 按大组统计
  const grp = {};
  st.list.forEach(function (it, idx) {
    const a = st.ans[idx];
    grp[it.grp] = grp[it.grp] || { n: 0, ok: 0 };
    grp[it.grp].n++;
    if (a && a.ok) grp[it.grp].ok++;
  });
  const rates = {};
  Object.keys(grp).forEach(function (k) { rates[k] = Math.round(grp[k].ok / grp[k].n * 100); });

  // 记入错题本（去重）
  const added = [];
  st.list.forEach(function (it, idx) {
    const a = st.ans[idx];
    if (!a || a.ok) return;
    const qt = it.q.it.q;
    const exists = (S.wrong || []).some(function (x) { return (x.q || x.note || "").indexOf(qt.slice(0, 20)) === 0; });
    if (!exists) {
      S.wrong.push({
        id: uid(), date: todayISO(), subject: it.q.subj || "xc", module: it.q.mod || "", source: "模考",
        reason: "知识盲区", note: qt + "\n（待补：正确思路）", mastered: false,
        card: it.q.card, kp: kpTitle(it.q.card), q: qt,
        streak: 0, next: iso(addDays(parseISO(todayISO()), 1))
      });
      added.push(it.q);
    }
  });

  // 记入模考记录
  S.mocks.push({
    id: uid(), date: todayISO(), type: st.mode === "xc" ? "行测" : "执法卷",
    total: pct,
    p1: rates["资料分析"] != null ? rates["资料分析"] : "",
    p2: rates["判断推理"] != null ? rates["判断推理"] : "",
    p3: rates["言语理解"] != null ? rates["言语理解"] : "",
    note: "模考模式：" + ok + "/" + total + "，用时 " + Math.floor(sec / 60) + " 分 " + (sec % 60) + " 秒；错题入本 " + added.length + " 道"
  });
  save();
  updateNav("mock");
  renderExamResult(ok, total, pct, sec);
}

function renderExamResult(ok, total, pct, sec) {
  const st = examState;
  const grp = {};
  st.list.forEach(function (it, idx) {
    const a = st.ans[idx];
    grp[it.grp] = grp[it.grp] || { n: 0, ok: 0 };
    grp[it.grp].n++;
    if (a && a.ok) grp[it.grp].ok++;
  });
  const wrong = [];
  let skipped = 0;
  st.list.forEach(function (it, idx) {
    const a = st.ans[idx];
    if (!a) { skipped++; return; }
    if (!a.ok) wrong.push({ it: it, ans: a });
  });

  let html = '<div class="drill-wrap">' +
    '<div class="card drill-summary"><div class="big">' + pct + ' <small>分</small></div>' +
    '<div class="sub">' + (st.mode === "xc" ? "行测整卷 90 题" : "执法卷客观 50 题") +
    " · 答对 " + ok + " / " + total + " · 用时 " + Math.floor(sec / 60) + " 分 " + (sec % 60) + " 秒" +
    " · 已记入模考记录</div>" +
    '<div class="drill-actions"><button class="btn p" data-act="exam-again" data-mode="' + st.mode + '">再考一次</button>' +
    '<a class="btn" href="#/mock">看模考记录</a></div></div>';

  html += '<div class="card"><div class="card-h"><h2>模块得分</h2></div><table class="tb"><thead><tr><th>模块</th><th>题数</th><th>答对</th><th>正确率</th></tr></thead><tbody>' +
    Object.keys(grp).map(function (k) {
      return "<tr><td>" + k + "</td><td>" + grp[k].n + "</td><td>" + grp[k].ok + "</td><td><b>" +
        Math.round(grp[k].ok / grp[k].n * 100) + "%</b></td></tr>";
    }).join("") + "</tbody></table></div>";

  if (wrong.length) {
    html += '<div class="card"><div class="card-h"><h2>错题（' + wrong.length + "）</h2>" +
      '<span class="right">已自动加入错题本</span></div>' +
      wrong.slice(0, 30).map(function (o) {
        return '<div class="witem" style="padding:8px 0"><div class="top">' + subjTag(o.it.q.subj) +
          "<span>" + esc(o.it.q.mod || kpTitle(o.it.q.card)) + "</span></div>" +
          '<div class="q small">' + esc(o.it.q.it.q.slice(0, 70)) + "…　<b>答案 " + o.it.q.it.a + "</b></div></div>";
      }).join("") +
      (wrong.length > 30 ? '<div class="small muted">仅显示前 30 道，完整错题见错题本。</div>' : "") + "</div>";
  }

  html += '<div class="card" style="display:flex;gap:10px;flex-wrap:wrap">' +
    '<a class="btn" href="#/today">回今日</a><a class="btn" href="#/retry">重练错题</a>' +
    '<a class="btn" href="#/exam">再选一套</a></div></div>';
  main.innerHTML = html;
  updateNav("mock");
}

function renderExamHome() {
  const qs = allQuestions();
  main.innerHTML = '<div class="page-head"><div><h1>模考模式</h1>' +
    '<div class="sub">按真实时间做整套：倒计时、一题一屏、题卡跳转，交卷自动判分并记入模考记录。</div></div></div>' +
    '<div class="grid g2">' +
    '<div class="card"><div class="card-h"><h2>行测整卷</h2><span class="tag">90 题 · 90 分钟</span></div>' +
    '<p class="small muted">配比：资料 20、言语 15、判断 25、政治 10、数量 15、常识 5；按推荐答题顺序出卷。</p>' +
    '<button class="btn p" data-act="exam-start" data-mode="xc">开始行测整卷</button></div>' +
    '<div class="card"><div class="card-h"><h2>执法卷客观</h2><span class="tag">50 题 · 55 分钟</span></div>' +
    '<p class="small muted">从执法卷题库随机抽 50 题（不含申论），练客观题速度与正确率。</p>' +
    '<button class="btn p" data-act="exam-start" data-mode="zf">开始执法卷客观</button></div>' +
    '</div>' +
    '<div class="card"><div class="card-h"><h2>提示</h2></div><ul class="small" style="margin:0;padding-left:20px;line-height:1.9">' +
    "<li>交卷前不显示对错；交卷后给总分、各模块正确率、错题列表。</li>" +
    "<li>错题自动进错题本；成绩自动写入「模考记录」，不用手填。</li>" +
    "<li>时间到会自动交卷。</li>" +
    "<li>题库共 " + qs.length + " 题，行测整卷每次随机抽题，可反复练。</li></ul></div>";
  updateNav("mock");
}

function renderExamRun() {
  const st = examState;
  if (!st) { location.hash = "#/exam"; return; }
  if (st.done) return;

  const total = st.list.length;
  const it = st.list[st.i];
  const q = it.q;
  const cur = st.ans[st.i];
  const picked = cur ? cur.chosen : -1;

  const opts = q.it.opts.map(function (o, idx) {
    const letter = String.fromCharCode(65 + idx);
    let cls = "opt-btn" + (picked === idx ? " sel" : "");
    return '<button class="' + cls + '" data-act="exam-opt" data-i="' + idx + '">' + esc(o) + "</button>";
  }).join("");

  const grid = st.list.map(function (_, idx) {
    const a = st.ans[idx];
    let cls = "qnum" + (a ? " done" : "") + (idx === st.i ? " cur" : "");
    return '<button class="' + cls + '" data-act="exam-goto" data-i="' + idx + '">' + (idx + 1) + "</button>";
  }).join("");

  main.innerHTML = '<div class="exam-head">' +
    '<div><div class="small muted">' + (st.mode === "xc" ? "行测整卷（90 题 / 90 分钟）" : "执法卷客观（50 题 / 55 分钟）") + "</div>" +
    '<div class="exam-time" id="exTime">' + pad2(Math.floor(st.limit / 60)) + ":" + pad2(st.limit % 60) + "</div></div>" +
    '<div class="spacer"></div>' +
    '<div class="small muted" style="margin-right:12px">已答 ' + st.ans.filter(Boolean).length + " / " + total + "</div>" +
    '<button class="btn danger" data-act="exam-submit">交卷</button></div>' +

    '<div class="exam-body"><div class="card exam-q"><div class="drill-head"><span class="step">第 ' + (st.i + 1) + " / " + total + " 题</span>" +
    '<span class="score">' + it.grp + "</span></div>" +
    '<div class="drill-q">' + esc(q.it.q) + "</div>" +
    '<div class="small muted" style="margin-bottom:10px">' + esc(q.mod || kpTitle(q.card)) + "</div>" +
    opts +
    '<div class="drill-actions">' +
    '<button class="btn" data-act="exam-prev"' + (st.i === 0 ? " disabled" : "") + '>← 上一题</button>' +
    '<button class="btn"' + (st.i === total - 1 ? " disabled" : "") + ' data-act="exam-next">下一题 →</button>' +
    "</div>" +
    '<div class="small muted" style="margin-top:10px">键盘：<span class="kbd">1</span>—<span class="kbd">4</span> 选项，' +
    '<span class="kbd">←</span> <span class="kbd">→</span> 切题；交卷后统一判分</div></div>' +

    '<div class="card exam-nav"><div class="card-h"><h2>题卡</h2><span class="tag">点题号跳转</span></div>' +
    '<div class="qgrid">' + grid + "</div></div></div>";
  updateNav("mock");
}

/* ============================================================
   9. 视图：模考
   ============================================================ */
function renderMock() {
  const mocks = S.mocks.slice().sort((a, b) => a.date < b.date ? 1 : -1);
  const xc = mocks.filter(m => m.type === "行测").slice().reverse();
  let spark = "";
  if (xc.length > 1) {
    const W = 560, H = 120, pad = 22;
    const vals = xc.map(m => +m.total || 0);
    const mn = Math.min.apply(null, vals) - 2, mx = Math.max.apply(null, vals) + 2;
    const pts = vals.map((v, i) => {
      const x = pad + i * (W - pad * 2) / (vals.length - 1);
      const y = H - pad - (v - mn) / (mx - mn) * (H - pad * 2);
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    spark = '<div class="card"><div class="card-h"><h2>行测分数曲线</h2><span class="right">' + xc.length + " 次</span></div>" +
      '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:130px">' +
      '<polyline fill="none" stroke="#2e75b6" stroke-width="2.5" points="' + pts + '"></polyline>' +
      vals.map((v, i) => {
        const x = pad + i * (W - pad * 2) / (vals.length - 1);
        const y = H - pad - (v - mn) / (mx - mn) * (H - pad * 2);
        return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.5" fill="#2e75b6"></circle>';
      }).join("") + "</svg>" +
      '<div class="muted small">最低 ' + Math.min.apply(null, vals) + "　最高 " + Math.max.apply(null, vals) + "</div></div>";
  }

  let html = '<div class="page-head"><div><h1>模考记录</h1>' +
    '<div class="sub">只看 5 次均值，不看单次波动。</div></div><div class="spacer"></div>' +
    '<span class="chip">共 ' + mocks.length + " 次</span></div>" +
    '<div class="card"><div class="card-h"><h2>记一次模考</h2></div>' +
    '<form data-form="mock"><div class="row3">' +
    '<div class="field"><label>日期</label><input type="date" name="date" value="' + todayISO() + '"></div>' +
    '<div class="field"><label>类型</label><select name="type"><option>行测</option><option>执法卷</option><option>申论二</option></select></div>' +
    '<div class="field"><label>总分</label><input name="total" type="number" step="0.5" placeholder="如 68"></div></div>' +
    '<div class="row3">' +
    '<div class="field"><label>资料分析正确率 %</label><input name="p1" type="number" placeholder="如 82"></div>' +
    '<div class="field"><label>判断推理正确率 %</label><input name="p2" type="number" placeholder="如 70"></div>' +
    '<div class="field"><label>言语理解正确率 %</label><input name="p3" type="number" placeholder="如 75"></div></div>' +
    '<div class="field"><label>备注（最大失分点 / 下周动作）</label><input name="note" placeholder="一句话"></div>' +
    '<button class="btn p" type="submit">保存</button></form></div>' + spark;

  if (!mocks.length) {
    html += '<div class="card"><div class="empty">还没有模考记录。第一次摸底卷做完就记一条，它会成为你后面所有对比的基准。</div></div>';
  } else {
    html += '<div class="card flat"><table class="ptable"><thead><tr><th>日期</th><th>类型</th><th>总分</th>' +
      "<th>资料</th><th>判断</th><th>言语</th><th>备注</th><th></th></tr></thead><tbody>" +
      mocks.map(m => "<tr><td>" + m.date + "</td><td>" + m.type + '</td><td class="num"><b>' + (m.total || "-") +
        "</b></td><td>" + (m.p1 || "-") + "</td><td>" + (m.p2 || "-") + "</td><td>" + (m.p3 || "-") +
        '</td><td class="small">' + esc(m.note || "") + '</td><td><button class="link" data-act="delM" data-id="' + m.id + '">删除</button></td></tr>').join("") +
      "</tbody></table></div>";
  }
  main.innerHTML = html;
  updateNav("mock");
}

/* ============================================================
   10. 视图：数据
   ============================================================ */
function renderData() {
  const ov = overallStats();
  const st = weekStats(currentWeek());
  const wm = S.wrong.filter(x => !x.mastered).length;
  const mins = totalMinutes();

  let bars = "";
  for (let w = 1; w <= TOTAL_WEEKS; w++) {
    const s = weekStats(w);
    const cur = w === currentWeek();
    bars += '<div title="第 ' + w + " 周 " + Math.round(s.pct * 100) + '%" style="flex:1;display:flex;align-items:flex-end;height:56px">' +
      '<div style="width:100%;height:' + Math.max(3, s.pct * 100) + "%;background:" + (cur ? "#2e75b6" : s.pct >= 0.999 ? "#60a5fa" : "#dbe4f0") +
      ';border-radius:3px 3px 0 0"></div></div>';
  }

  main.innerHTML = '<div class="page-head"><div><h1>数据与备份</h1>' +
    '<div class="sub">所有数据存在这台电脑的浏览器里（localStorage），不上传任何服务器。</div></div></div>' +
    '<div class="grid g4" style="margin-bottom:16px">' +
    '<div class="kpi"><div class="lab">总完成率</div><div class="val">' + Math.round(ov.pct * 100) + '<small>%</small></div></div>' +
    '<div class="kpi"><div class="lab">已勾任务</div><div class="val">' + ov.done + '<small> / ' + ov.total + "</small></div></div>" +
    '<div class="kpi"><div class="lab">连续打卡</div><div class="val">' + streak() + '<small> 天</small></div></div>' +
    '<div class="kpi"><div class="lab">累计学习</div><div class="val">' + Math.round(mins / 60) + '<small> 小时</small></div></div>' +
    "</div>" +
    '<div class="card"><div class="card-h"><h2>每周完成度</h2><span class="right">深蓝＝本周</span></div>' +
    '<div style="display:flex;gap:2px;align-items:flex-end">' + bars + "</div>" +
    '<div class="muted small" style="display:flex;justify-content:space-between;margin-top:6px"><span>第 1 周</span><span>第 51 周</span></div></div>' +
    '<div class="card"><div class="card-h"><h2>本周概况</h2></div>' +
    (function () {
      let ok = 0, bad = 0;
      Object.keys(S.prac || {}).forEach(function (id) { ok += S.prac[id].ok || 0; bad += S.prac[id].bad || 0; });
      const tot = ok + bad;
      return '<p class="small muted" style="margin:0">第 ' + currentWeek() + " 周：" + st.done + " / " + st.total + " 项完成；" +
        "错题 " + S.wrong.length + " 道（未掌握 " + wm + " 道）；模考 " + S.mocks.length + " 次；" +
        "练题 " + tot + " 题次" + (tot ? "（正确率 " + Math.round(ok / tot * 100) + "%）" : "") + "。</p>";
    })() + "</div>" +
    '<div class="card"><div class="card-h"><h2>备份与恢复</h2></div>' +
    '<p class="small muted" style="margin:0 0 10px">换电脑、清缓存、换浏览器之前，先导出一次 JSON；恢复时选择该文件即可覆盖当前数据。</p>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
    '<a class="btn" href="省考题库.xlsx" download>下载题库 Excel</a>' +
    '<a class="btn" href="#/print">题库打印版（PDF）</a>' +
    '<button class="btn p" data-act="exportJSON">导出全部数据（JSON）</button>' +
    '<button class="btn" data-act="exportCSV">导出错题（CSV，Excel 可开）</button>' +
    '<label class="btn" style="cursor:pointer">导入 JSON<input type="file" id="importFile" accept=".json" style="display:none"></label>' +
    '<button class="btn danger" data-act="reset">清空所有数据</button></div></div>' +
    '<div class="card"><div class="card-h"><h2>使用说明</h2></div><ul class="small" style="margin:0;padding-left:20px;line-height:1.9">' +
    "<li>最小单位是「周」：每周三个里程碑，完成就打勾，不排到天。</li>" +
    "<li>里程碑、错题、模考、复盘都会立刻保存，关掉页面再打开还在。</li>" +
    "<li>错题点「记入错题」会自动带上题目，你只需要补一句正确思路。</li>" +
    "<li>建议用 Chrome 打开；如果用 Safari 打开后提示无法保存，请用同目录下的「启动.command」。</li></ul></div>";
  updateNav("data");
}

/* ============================================================
   11. 导航与全局更新
   ============================================================ */
function updateNav(page, arg) {
  $$(".nav a").forEach(a => a.classList.toggle("on", a.dataset.nav === page));
  $("#wrongCount").textContent = S.wrong.filter(x => !x.mastered).length;
  const d = daysToExam();
  $("#countdown").innerHTML = d >= 0
    ? "距笔试<b>" + d + "</b>天<br><span style='color:#7f93b0'>2027-12-05（预计）</span>"
    : "笔试已结束<br><span style='color:#7f93b0'>准备面试</span>";
  if (!timerRunning) $("#timerTxt").textContent = hhmm(S.time[todayISO()] || 0);
}
function hhmm(sec) { const m = Math.floor(sec / 60); return pad2(Math.floor(m / 60)) + ":" + pad2(m % 60); }

function updateWeekStats(w) {
  const st = weekStats(w);
  const R = 52, C = 2 * Math.PI * R;
  const ring = $("#ringFg");
  if (ring) ring.style.strokeDasharray = (C * st.pct).toFixed(1) + " " + C.toFixed(1);
  const pct = $("#pctTxt");
  if (pct) pct.textContent = Math.round(st.pct * 100) + "%";
}

/* ============================================================
   11.4 视图：一题一屏练习
   ============================================================ */
let drillState = { list: [], i: 0, ans: [], pick: -1, t0: 0, done: false };

function drillPool(mode) {
  const all = allQuestions();
  if (mode === "weak") {
    const weak = all.filter(function (x) {
      const l = masteryOf(x.card).level;
      return l === "red" || l === "yellow";
    });
    return weak.length >= 5 ? weak : all;
  }
  if (mode === "due") {
    const cards = {};
    (S.wrong || []).forEach(function (w) { if (!w.mastered) cards[w.card] = 1; });
    const hit = all.filter(function (x) { return cards[x.card]; });
    return hit.length ? hit : all;
  }
  return all;
}

function startDrillList(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  drillState = { list: arr, i: 0, ans: arr.map(function () { return null; }), pick: -1, t0: Date.now(), done: false };
  if (location.hash === "#/drill") renderDrill(); else location.hash = "#/drill";
}

function startDrill(mode) {
  startDrillList(drillPool(mode).slice(0, 10));
}

function drillRecord(q, ok) {
  const card = q.card, t = todayISO();
  S.prac[card] = S.prac[card] || { tries: 0, ok: 0, bad: 0 };
  S.prac[card].ok = (S.prac[card].ok || 0) + (ok ? 1 : 0);
  S.prac[card].bad = (S.prac[card].bad || 0) + (ok ? 0 : 1);
  S.prac[card].tries = (S.prac[card].ok || 0) + (S.prac[card].bad || 0);
  S.prac[card].last = t;
  S.daily = S.daily || {};
  S.daily[t] = S.daily[t] || { ok: 0, bad: 0 };
  S.daily[t].ok += ok ? 1 : 0;
  S.daily[t].bad += ok ? 0 : 1;

  if (!ok) {
    const qt = q.it.q;
    const exists = (S.wrong || []).some(function (x) {
      return (x.q || x.note || "").indexOf(qt.slice(0, 20)) === 0;
    });
    if (!exists) {
      S.wrong.push({
        id: uid(), date: t, subject: q.subj || "xc", module: q.mod || "", source: "练习",
        reason: "知识盲区", note: qt + "\n（待补：正确思路）", mastered: false,
        card: card, kp: kpTitle(card), q: qt,
        streak: 0, next: iso(addDays(parseISO(t), 1))
      });
    }
  }
  save();
  updateNav("drill");
}

function renderDrill() {
  const st = drillState;
  if (!st.list.length) { startDrill("random"); return; }

  const answered = st.ans.filter(Boolean);
  const okN = answered.filter(function (a) { return a.ok; }).length;
  const badN = answered.length - okN;
  const total = st.list.length;

  if (st.done) {
    const sec = Math.max(1, Math.round((Date.now() - st.t0) / 1000));
    const skipped = total - answered.length;
    const wrongThis = [];
    st.list.forEach(function (q, idx) { const a = st.ans[idx]; if (a && !a.ok) wrongThis.push(q); });
    let wl = "";
    if (wrongThis.length) {
      wl = '<div class="card" style="text-align:left"><div class="card-h"><h2>本轮错题（' + wrongThis.length + "）</h2>" +
        '<span class="right"><a href="#/retry">去错题本</a></span></div>' +
        wrongThis.map(function (q, i) {
          return '<div class="witem" style="padding:8px 0"><div class="top">' + subjTag(q.subj) +
            "<span>" + esc(q.mod || kpTitle(q.card)) + "</span></div>" +
            '<div class="q small">' + esc(q.it.q.slice(0, 60)) + "…　<b>答案 " + q.it.a + "</b></div></div>";
        }).join("") + "</div>";
    }
    main.innerHTML = '<div class="drill-wrap"><div class="card drill-summary"><div class="big">' + okN + " / " + total + "</div>" +
      '<div class="sub">答对 ' + okN + " · 答错 " + badN + (skipped ? " · 跳过 " + skipped : "") +
      " · 用时 " + Math.floor(sec / 60) + " 分 " + (sec % 60) + " 秒" +
      (total ? " · 正确率 " + Math.round(okN / total * 100) + "%" : "") + "</div>" +
      '<div class="drill-actions">' +
      (wrongThis.length ? '<button class="btn p" data-act="drill-retry-wrong">重练本轮错题</button>' : "") +
      '<button class="btn" data-act="drill-again">再练 10 题</button>' +
      '<a class="btn" href="#/retry">重练错题</a></div>' +
      '<div style="margin-top:12px"><a class="link" href="#/today">回今日</a></div></div>' +
      wl + "</div>";
    updateNav("drill");
    return;
  }

  const q = st.list[st.i];
  const it = q.it;
  const cur = st.ans[st.i];
  const revealed = !!cur;
  const right = it.a;

  const dots = st.list.map(function (_, idx) {
    const a = st.ans[idx];
    let cls = "dot-step";
    if (a) cls += a.ok ? " ok" : " bad";
    if (idx === st.i) cls += " cur";
    return '<span class="' + cls + '"></span>';
  }).join("");

  const opts = it.opts.map(function (o, idx) {
    const letter = String.fromCharCode(65 + idx);
    let cls = "opt-btn";
    if (revealed) {
      if (letter === right) cls += " right";
      else if (cur.chosen === idx) cls += " wrong";
    } else if (st.pick === idx) cls += " sel";
    return '<button class="' + cls + '" data-act="drill-opt" data-i="' + idx + '"' + (revealed ? " disabled" : "") + ">" + esc(o) + "</button>";
  }).join("");

  let ansHtml = "";
  if (revealed) {
    const mine = cur.chosen >= 0 ? String.fromCharCode(65 + cur.chosen) : "未选";
    ansHtml = '<div class="drill-ans"><div class="verdict ' + (cur.ok ? "ok" : "no") + '">' +
      (cur.ok ? "✓ 答对了" : "✗ 答错了，你的选择 " + mine + "，正确答案 " + right) + "</div>" +
      '<div class="sol">' + it.sol + "</div></div>";
  }

  const isLast = st.i === total - 1;
  const prevBtn = '<button class="btn" data-act="drill-prev"' + (st.i === 0 ? " disabled" : "") + '>← 上一题</button>';
  const nextBtn = revealed
    ? (isLast
      ? '<button class="btn p" data-act="drill-finish">完成 <span class="kbd">Enter</span></button>'
      : '<button class="btn p" data-act="drill-next">下一题 → <span class="kbd">Enter</span></button>')
    : '<button class="btn" data-act="drill-skip">跳过 →</button>';

  main.innerHTML =
    '<div class="drill-wrap">' +
    '<div class="page-head" style="margin-bottom:10px"><div><h1>练习</h1>' +
    '<div class="sub">' + esc(q.mod || kpTitle(q.card)) +
    (q.card ? '　·　<a href="#/card/' + q.card + '">看讲解</a>' : "") + "</div></div>" +
    '<div class="spacer"></div><a class="btn" href="#/today">退出</a></div>' +
    '<div class="card"><div class="drill-head"><span class="step">第 ' + (st.i + 1) + " / " + total + " 题</span>" +
    '<span class="score">✓ ' + okN + "　✗ " + badN + "　已答 " + answered.length + "</span></div>" +
    '<div class="dots-row">' + dots + "</div>" +
    '<div class="drill-bar"><i style="width:' + Math.round(answered.length / total * 100) + '%"></i></div>' +
    '<div class="drill-q">' + esc(it.q) + "</div>" + opts + ansHtml +
    '<div class="drill-actions">' + prevBtn +
    (revealed ? "" : '<button class="btn p" data-act="drill-check"' + (st.pick < 0 ? " disabled" : "") + '>确认答案 <span class="kbd">Enter</span></button>') +
    nextBtn + "</div>" +
    ((S.ui && S.ui.hideKeyHint) ? "" :
      '<div class="small muted" style="margin-top:10px">键盘：<span class="kbd">1</span>—<span class="kbd">4</span> 选项，' +
      '<span class="kbd">Enter</span> 确认，<span class="kbd">←</span> <span class="kbd">→</span> 上一题/下一题' +
      '　<button class="link" data-act="hide-hint">不再提示</button></div>') +
    "</div></div>";
  updateNav("drill");
}

/* ============================================================
   11.4.5 视图：知识卡详情
   ============================================================ */
function renderCard(id) {
  const c = CARDS[id];
  if (!c) { main.innerHTML = '<div class="card"><div class="empty">没有这张知识卡。</div></div>'; return; }
  const weeks = cardWeeks()[id] || [];
  const m = masteryOf(id);
  let html = '<div class="page-head"><div><h1>' + c.title + "</h1>" +
    '<div class="sub"><span class="dot ' + m.level + '"></span>' + m.label +
    (m.tries ? "（练 " + m.tries + (m.acc != null ? " · 正确率 " + Math.round(m.acc * 100) + "%" : "") + "）" : "") +
    (weeks.length ? "　·　用在第 " + weeks.join("、") + " 周" : "") + "</div></div>" +
    '<div class="spacer"></div><a class="btn" href="#/lib">← 知识库</a></div>';

  html += '<div class="card prose">';
  (c.blocks || []).forEach(function (b) {
    if (b.t === "quiz") return;
    html += blockHTML(b);
  });
  html += "</div>";

  html += '<div class="card" style="display:flex;gap:10px;flex-wrap:wrap">' +
    '<a class="btn p" href="#/lib/quiz/' + id + '">练这个知识点的题 →</a>' +
    (weeks.length ? '<a class="btn" href="#/pack/' + weeks[0] + "/" + id + '">回到第 ' + weeks[0] + " 周学习包</a>" : "") +
    "</div>";
  main.innerHTML = html;
  updateNav("lib");
}

/* ============================================================
   11.5 视图：知识库（卡片索引 + 题库）
   ============================================================ */
let libState = { tab: "cards", qsubj: "all", random: null, card: null, q: "", cq: "", clevel: "all", weakOnly: false };

function allQuestions() {
  const out = [];
  Object.keys(CARDS).forEach(function (id) {
    const c = CARDS[id];
    (c.blocks || []).forEach(function (b) {
      if (b.t !== "quiz") return;
      (b.items || []).forEach(function (it) {
        out.push({
          card: id, subj: b.subj || c.subj || "xc", mod: b.mod || c.title,
          it: { q: it.q, opts: it.opts, a: it.a, sol: it.sol }
        });
      });
    });
  });
  return out;
}

function cardWeeks() {
  const map = {};
  Object.keys(WEEK_PACK).forEach(function (w) {
    (WEEK_PACK[w] || []).forEach(function (id) {
      (map[id] = map[id] || []).push(Number(w));
    });
  });
  return map;
}

function renderLib(tab, cardId) {
  if (tab === "quiz" || tab === "cards") libState.tab = tab;
  if (cardId !== undefined) libState.card = cardId || null;
  const qs = allQuestions();
  const weeks = cardWeeks();
  const cards = Object.keys(CARDS);
  const groups = [["xc", "行测"], ["zf", "执法卷"], ["sl", "申论二"]];

  let html = '<div class="page-head"><div><h1>知识库</h1>' +
    '<div class="sub">' + cards.length + " 张知识卡、" + qs.length + " 道题；按知识点找题、按题回知识点，都在这一页。</div></div></div>";

  html += '<div class="section-nav">' +
    '<a href="#/lib" class="' + (libState.tab === "cards" ? "on" : "") + '">知识点 ' + cards.length + "</a>" +
    '<a href="#/lib/quiz" class="' + (libState.tab === "quiz" ? "on" : "") + '">题库 ' + qs.length + "</a></div>";

  if (libState.tab === "cards") {
    const mc = masteryCounts();
    const lv = [["all", "全部", cards.length], ["red", "薄弱", mc.red], ["yellow", "待巩固", mc.yellow], ["green", "已掌握", mc.green], ["gray", "未练", mc.gray]];
    html += '<div class="card"><div class="card-h"><h2>知识点索引</h2><span class="tag">点「打开」看讲解，点「练题」只做这个点</span></div>' +
      '<div class="mchips">' + lv.map(function (x) {
        return '<button class="chip mchip' + (libState.clevel === x[0] ? " on" : "") + '" data-act="clevel" data-lv="' + x[0] + '">' +
          (x[0] !== "all" ? '<span class="dot ' + x[0] + '"></span>' : "") + x[1] + " " + x[2] + "</button>";
      }).join("") + "</div>" +
      '<input id="csearch" class="libsearch" placeholder="搜知识点，如 处罚、片段阅读、大作文" value="' + esc(libState.cq || "") + '">';
    const kw = (libState.cq || "").toLowerCase();
    groups.forEach(function (g) {
      const list = cards.filter(function (id) {
        if ((CARDS[id].subj || "xc") !== g[0]) return false;
        if (libState.clevel !== "all" && masteryOf(id).level !== libState.clevel) return false;
        if (!kw) return true;
        return (CARDS[id].title + " " + (CARDS[id].nav || "")).toLowerCase().indexOf(kw) >= 0;
      });
      if (!list.length) return;
      html += '<h3 style="margin:12px 0 4px;font-size:13px;color:#2f5597">' + g[1] + "（" + list.length + "）</h3>";
      list.forEach(function (id) {
        const c = CARDS[id];
        const ws = weeks[id] || [];
        const first = ws[0];
        const range = ws.length ? (ws.length > 1 ? "第 " + ws[0] + "—" + ws[ws.length - 1] + " 周" : "第 " + ws[0] + " 周") : "";
        const nq = qs.filter(function (x) { return x.card === id; }).length;
        const m = masteryOf(id);
        html += '<div class="librow"><div style="min-width:0"><div class="t"><span class="dot ' + m.level + '"></span>' + c.title + "</div>" +
          '<div class="m">' + m.label + (m.wrong ? "（错 " + m.wrong + "）" : "") +
          (m.tries ? "（练 " + m.tries + (m.acc != null ? " · 正确率 " + Math.round(m.acc * 100) + "%" : " · 未标记对错") + "）" : "") +
          "　·　" + range + (nq ? "　·　" + nq + " 道题" : "") + "</div></div>" +
          '<span class="go">' +
          '<a class="btn sm" href="#/lib/quiz/' + id + '">练题 ' + nq + "</a> " +
          (first ? '<a class="btn sm" href="#/pack/' + first + "/" + id + '">打开</a>' : "") +
          "</span></div>";
      });
    });
    html += "</div>";
  } else {
    let shown = qs;
    if (libState.random) {
      shown = libState.random;
    } else {
      if (libState.card) shown = shown.filter(function (x) { return x.card === libState.card; });
      if (libState.qsubj !== "all") shown = shown.filter(function (x) { return x.subj === libState.qsubj; });
      if (libState.weakOnly) {
        shown = shown.filter(function (x) { const l = masteryOf(x.card).level; return l === "red" || l === "yellow"; });
      }
      if (libState.q) {
        const kw = libState.q.toLowerCase();
        shown = shown.filter(function (x) {
          return (x.it.q + " " + x.mod + " " + kpTitle(x.card)).toLowerCase().indexOf(kw) >= 0;
        });
      }
    }

    html += '<div class="card"><div class="card-h"><h2>题库</h2>' +
      '<span class="tag">' + shown.length + " 题</span>" +
      '<span class="right"><button class="btn sm' + (libState.weakOnly ? " p" : "") + '" data-act="libweak">只练未掌握</button> ' +
      '<button class="btn sm" data-act="librand">随机 10 题</button></span></div>' +
      (libState.card ? '<div class="good" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">当前知识点：<b>' +
        esc(kpTitle(libState.card)) + '</b><button class="link" data-act="libcard" data-card="">清除</button></div>' : "") +
      '<input id="qsearch" class="libsearch" placeholder="搜题目关键词，如 听证、比例、概括" value="' + esc(libState.q) + '">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 8px">' +
      [["all", "全部"], ["xc", "行测"], ["zf", "执法卷"], ["sl", "申论二"]].map(function (f) {
        return '<button class="btn sm' + (libState.qsubj === f[0] && !libState.random ? " p" : "") +
          '" data-act="libsubj" data-subj="' + f[0] + '">' + f[1] + "</button>";
      }).join("") +
      (libState.random ? '<button class="btn sm ghost" data-act="liball">退出随机</button>' : "") +
      "</div>" +
      (shown.length ? shown.map(function (x, i) { return quizItemHTML(x, i + 1, "lib"); }).join("") :
        '<div class="empty">没有匹配的题目，换个关键词试试。</div>') +
      "</div>";
  }
  main.innerHTML = html;
  updateNav("lib");
}

/* ---------- 知识点：自动归类 ---------- */
function kpTitle(id) { return (CARDS[id] && CARDS[id].title) || ""; }

function guessKp(text) {
  const t = String(text || "");
  if (!t) return null;
  const ids = Object.keys(CARDS);
  const prefixOf = function (id) { return String(CARDS[id].title).split(/[：:]/)[0]; };

  // 先看题目文字里有没有出现某个知识点的大类（如“行政处罚法”），有就只在该大类里找
  const hit = ids.map(prefixOf).filter(function (p, i, arr) {
    return p.length >= 3 && t.indexOf(p) >= 0 && arr.indexOf(p) === i;
  }).sort(function (a, b) { return b.length - a.length; });

  let pool = ids;
  if (hit.length) {
    const p = hit[0];
    pool = ids.filter(function (id) { return prefixOf(id) === p; });
  }

  let best = null, bestScore = 0;
  pool.forEach(function (id) {
    const sub = String(CARDS[id].title).split(/[：:]/)[1] || "";
    if (!sub) return;
    const cands = [sub, sub.slice(0, 4)];
    sub.split(/[、，,\s]+/).forEach(function (x) {
      if (x.length >= 2) { cands.push(x); cands.push(x.slice(0, 2)); cands.push(x.slice(-2)); }
    });
    let score = 0;
    cands.forEach(function (c) { if (c && c.length >= 2 && t.indexOf(c) >= 0) score = Math.max(score, c.length); });
    if (score > bestScore) { bestScore = score; best = id; }
  });
  if (best) return best;
  if (pool.length === 1) return pool[0];
  return null;
}

function findQuestionByText(text) {
  if (!text) return null;
  const key = String(text).slice(0, 24);
  let hit = null;
  Object.keys(CARDS).forEach(function (id) {
    if (hit) return;
    (CARDS[id].blocks || []).forEach(function (b) {
      if (hit || b.t !== "quiz") return;
      (b.items || []).forEach(function (it) {
        if (!hit && (it.q === text || String(it.q).indexOf(key) === 0)) {
          hit = { card: id, subj: b.subj || CARDS[id].subj || "xc", mod: b.mod || CARDS[id].title, it: it };
        }
      });
    });
  });
  return hit;
}

function masteryOf(id) {
  const p = (S.prac || {})[id] || {};
  const ok = p.ok || 0, bad = p.bad || 0;
  const marked = ok + bad;
  const tries = marked || p.tries || 0;
  const acc = marked ? ok / marked : null;
  const open = (S.wrong || []).filter(function (x) { return x.card === id && !x.mastered; }).length;

  if (open >= 2 || (marked >= 3 && acc < 0.5)) {
    return { level: "red", label: "薄弱", wrong: open, tries: tries, acc: acc };
  }
  if (open === 1 || (marked > 0 && acc < 0.75) || (marked > 0 && marked < 3) || (marked === 0 && tries > 0)) {
    return { level: "yellow", label: "待巩固", wrong: open, tries: tries, acc: acc };
  }
  if (marked >= 3 && acc >= 0.75) {
    return { level: "green", label: "已掌握", wrong: 0, tries: tries, acc: acc };
  }
  return { level: "gray", label: "未练", wrong: open, tries: tries, acc: acc };
}

function masteryCounts() {
  const out = { red: 0, yellow: 0, green: 0, gray: 0 };
  Object.keys(CARDS).forEach(function (id) { out[masteryOf(id).level]++; });
  return out;
}

function migrateWrong() {
  let changed = false;
  (S.wrong || []).forEach(function (x) {
    if (!x.card) {
      const id = guessKp((x.module || "") + " " + (x.source || "") + " " + (x.note || ""));
      if (id) { x.card = id; x.kp = kpTitle(id); changed = true; }
    }
    if (!x.next) { x.next = todayISO(); changed = true; }
  });
  if (changed) save();
}

function kpOf(text, explicit) {
  if (explicit && CARDS[explicit]) return explicit;
  return guessKp(text);
}

/* ============================================================
   11.6 视图：错题重练
   ============================================================ */
let retryOrder = [];
function shuffleList(a) {
  const arr = a.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

function renderRetry(shuffle) {
  const active = (S.wrong || []).filter(function (x) { return !x.mastered; });
  const items = [];
  active.forEach(function (w) {
    const q = findQuestionByText(w.q || w.note);
    if (q) items.push({ w: w, q: q });
  });
  if (shuffle || !retryOrder.length) retryOrder = shuffleList(items.map(function (o) { return o.w.id; }));
  retryOrder = retryOrder.filter(function (id) { return items.some(function (o) { return o.w.id === id; }); });
  items.forEach(function (o) { if (retryOrder.indexOf(o.w.id) < 0) retryOrder.push(o.w.id); });
  const byId = {};
  items.forEach(function (o) { byId[o.w.id] = o; });
  const show = retryOrder.map(function (id) { return byId[id]; }).filter(Boolean).slice(0, 10);
  const noQ = active.length - items.length;

  let html = '<div class="page-head"><div><h1>错题重练</h1>' +
    '<div class="sub">只做错题本里的题；连续答对 3 次自动移出，答错则重新计数。</div></div>' +
    '<div class="spacer"></div><a class="btn" href="#/wrong">← 错题本</a></div>';

  html += '<div class="grid g3" style="margin-bottom:14px">' +
    '<div class="kpi"><div class="lab">未掌握错题</div><div class="val">' + active.length + '</div></div>' +
    '<div class="kpi"><div class="lab">本轮可练</div><div class="val">' + show.length + '</div></div>' +
    '<div class="kpi"><div class="lab">已连对 3 次</div><div class="val">' + (S.wrong || []).filter(function (x) { return x.mastered; }).length + '</div></div>' +
    "</div>";

  if (noQ > 0) {
    html += '<div class="warnbox">有 ' + noQ + ' 道手动记录的错题找不到原题（只记了文字），这些题不会出现在重练里。</div>';
  }

  if (!show.length) {
    html += '<div class="card"><div class="empty">没有可重练的错题。去题库做题，做错的会自动进来。</div></div>';
  } else {
    html += '<div class="card"><div class="card-h"><h2>本轮题目</h2><span class="tag">' + show.length + ' 题</span>' +
      '<span class="right"><button class="btn sm" data-act="retry-shuffle">换一批</button></span></div>' +
      show.map(function (o, i) {
        return '<div class="small muted" id="streak-' + o.w.id + '" style="margin:10px 0 2px">原错题：' +
          esc(o.w.kp || o.w.module || "未归类") + "　·　已连对 " + (o.w.streak || 0) + "/3</div>" +
          quizItemHTML({ it: o.q.it, subj: o.q.subj, mod: o.q.mod, card: o.q.card, kp: o.q.mod, wrongId: o.w.id }, i + 1, "retry");
      }).join("") + "</div>";
  }
  main.innerHTML = html;
  updateNav("retry");
}

/* ============================================================
   11.6.5 视图：今日
   ============================================================ */
function sprintTasksFor(t) {
  const d = parseISO(t);
  const dow = d.getDay();
  const odd = d.getDate() % 2 === 1;
  const list = [];
  if (dow === 0) {
    list.push({ k: "模考", t: "全真模考：上午 9:00 行测、下午 14:30 执法卷，各按考试时长", m: 240 });
  } else {
    list.push({ k: "整卷", t: odd ? "行测 1 套，90 分钟，严格按考试节奏" : "执法卷 1 套，150 分钟", m: 150 });
  }
  list.push({ k: "必背", t: odd ? "默写：处罚期限、许可期限、强制期限" : "默写：复议/诉讼期限、赔偿、公务员处分", m: 20 });
  list.push({ k: "错题", t: "重练 10 题，再把错题本过一遍", m: 30 });
  if (dow === 2 || dow === 5) {
    list.push({ k: "申论", t: "整套 1 套（150 分钟）或大作文 1 篇（40 分钟）", m: 60 });
  }
  return list;
}

function renderSprint(left, t) {
  const list = sprintTasksFor(t);
  const done = list.filter(function (x, i) { return isDone("sp-" + t + "-" + i); }).length;
  const active = (S.wrong || []).filter(function (x) { return !x.mastered; });
  const due = active.filter(function (x) { return x.next && x.next <= t; });

  let html = '<div class="hero"><div class="eyebrow">冲刺期 · 最后 ' + left + " 天</div>" +
    "<h1>第 " + currentWeek() + " 周 · 冲刺</h1>" +
    '<div class="dates">' + fmtCN(t) + " · 距笔试 " + left + " 天</div>" +
    '<div class="row">' +
      '<div class="stat"><b>' + done + " / " + list.length + "</b> 今日完成</div>" +
      '<div class="stat"><b>' + due.length + "</b> 到期错题</div>" +
      '<div class="stat"><b>' + active.length + "</b> 未掌握</div>" +
    "</div></div>";

  if (left <= 7) {
    html += '<div class="warnbox">最后一周：不学新内容、不做新题。只做三件事——看错题本、默写必背清单、把作息调到考试时间。</div>';
  }

  html += '<div class="card"><div class="card-h"><h2>今日冲刺清单</h2><span class="tag">' + list.length + " 项</span>" +
    '<span class="right">勾选即保存</span></div>' +
    list.map(function (x, i) {
      const id = "sp-" + t + "-" + i;
      const on = isDone(id);
      return '<label class="task ' + (on ? "done" : "") + '"><input type="checkbox" data-task="' + id + '"' +
        (on ? " checked" : "") + '><div class="body"><div class="t">' +
        '<span class="subj fp">' + x.k + "</span>" + esc(x.t) + "</div>" +
        '<div class="m">约 ' + x.m + " 分钟</div></div></label>";
    }).join("") + "</div>";

  html += '<button class="cta" data-act="drill-start" style="width:100%;text-align:left;border:0;cursor:pointer">' +
    '<div><div class="t">开始练 10 题</div><div class="s">碎片时间也能练 · 自动判对错</div></div>' +
    '<span class="go">开始</span></button>';

  html += '<div class="grid g3">' +
    '<a class="kpi" href="#/retry"><div class="lab">错题重练</div><div class="val">' + due.length + ' <small>到期</small></div></a>' +
    '<a class="kpi" href="#/lib/quiz"><div class="lab">题库</div><div class="val">' + allQuestions().length + ' <small>题</small></div></a>' +
    '<a class="kpi" href="#/mock"><div class="lab">模考记录</div><div class="val">' + S.mocks.length + ' <small>次</small></div></a>' +
    "</div>";

  if (due.length) {
    html += '<div class="card"><div class="card-h"><h2>到期错题（' + due.length + '）</h2><span class="right"><a href="#/retry">去重练 →</a></span></div>' +
      due.slice(0, 5).map(function (x) {
        return '<div class="witem" style="padding:8px 0"><div class="top">' + subjTag(x.subject) +
          "<span>" + esc(x.kp || x.module || "未归类") + "</span><span>·</span><span>连对 " + (x.streak || 0) + "/3</span></div>" +
          '<div class="q small">' + esc((x.q || x.note || "").slice(0, 56)) + "…</div></div>";
      }).join("") + "</div>";
  }
  main.innerHTML = html;
  updateNav("today");
}

function renderToday() {
  const t = todayISO();
  const left = daysToExam();
  const pm = (location.search || "").match(/sprint=(\d+)/);
  if (pm) { renderSprint(Math.max(0, parseInt(pm[1], 10)), t); return; }
  if (left <= 30 && left >= 0) { renderSprint(left, t); return; }

  const w = currentWeek();
  const p = phaseOf(w);
  const units = unitsOf(w);
  const todo = units.filter(function (u) { return !isDone(u.id); });
  const active = (S.wrong || []).filter(function (x) { return !x.mastered; });
  const due = active.filter(function (x) { return x.next && x.next <= t; });
  const mc = masteryCounts();
  const weak = mc.red + mc.yellow;
  const day = (S.daily || {})[t] || { ok: 0, bad: 0 };
  const tot = day.ok + day.bad;

  const hero = '<div class="hero"><div class="eyebrow">' + fmtCN(t) + " · " + p.name + "</div>" +
    "<h1>今天</h1>" +
    '<div class="dates">第 ' + w + " 周 · 距笔试 " + Math.abs(daysToExam()) + " 天</div>" +
    '<div class="row">' +
      '<div class="stat"><b>' + todo.length + " / " + units.length + "</b> 本周待完成</div>" +
      '<div class="stat"><b>' + due.length + "</b> 到期错题</div>" +
      '<div class="stat"><b>' + weak + "</b> 薄弱知识点</div>" +
    "</div></div>";

  const cta = '<button class="cta" data-act="drill-start">' +
    '<div><div class="t">开始练 10 题</div><div class="s">约 8 分钟 · 一题一屏 · 自动判对错、错题自动入库</div></div>' +
    '<span class="go">开始</span></button>';

  const milestones = '<div class="card"><div class="card-h"><h2>本周里程碑</h2><span class="tag">还剩 ' + todo.length + " 项</span>" +
    '<span class="right"><a href="#/week/' + w + '">看学习包 →</a></span></div>' +
    units.map(function (u) {
      const done = isDone(u.id);
      return '<label class="task ' + (done ? "done" : "") + '"><input type="checkbox" data-task="' + u.id + '"' +
        (done ? " checked" : "") + '><div class="body"><div class="t">' + subjTag(u.s) + esc(u.t) + "</div>" +
        '<div class="m">达标：' + criterion(u.s, u.t) + "</div></div></label>";
    }).join("") + "</div>";

  let dueCard = "";
  if (due.length) {
    dueCard = '<div class="card"><div class="card-h"><h2>到期错题（' + due.length + '）</h2>' +
      '<span class="right"><a href="#/retry">去重练 →</a></span></div>' +
      due.slice(0, 5).map(function (x) {
        return '<div class="witem" style="padding:8px 0"><div class="top">' + subjTag(x.subject) +
          "<span>" + esc(x.kp || x.module || "未归类") + "</span><span>·</span><span>连对 " + (x.streak || 0) + "/3</span></div>" +
          '<div class="q small">' + esc((x.q || x.note || "").slice(0, 60)) + "…</div></div>";
      }).join("") + "</div>";
  }

  const stats = '<div class="card"><div class="card-h"><h2>今天做了什么</h2><span class="right">' +
    (tot ? "正确率 " + Math.round(day.ok / tot * 100) + "%" : "还没开始") + "</span></div>" +
    '<div class="grid g3">' +
    '<div class="kpi"><div class="lab">练题</div><div class="val">' + tot + ' <small>题次</small></div></div>' +
    '<div class="kpi"><div class="lab">计时</div><div class="val">' + Math.round(((S.time || {})[t] || 0) / 60) + ' <small>分钟</small></div></div>' +
    '<div class="kpi"><div class="lab">未掌握</div><div class="val">' + active.length + ' <small>错题</small></div></div>' +
    "</div></div>";

  const entries = '<div class="grid g2">' +
    '<a class="kpi" href="#/retry"><div class="lab">错题重练</div>' +
      '<div class="val">' + due.length + ' <small>到期</small></div></a>' +
    '<a class="kpi" href="#/lib/quiz"><div class="lab">题库</div>' +
      '<div class="val">' + allQuestions().length + ' <small>题</small></div></a>' +
    '<a class="kpi" href="#/week/' + w + '"><div class="lab">本周学习包</div>' +
      '<div class="val">' + (units.length - todo.length) + " / " + units.length + "</div></a>" +
    '<a class="kpi" href="#/exam"><div class="lab">模考模式</div>' +
      '<div class="val">' + allQuestions().length + ' <small>题可用</small></div></a>' +
    "</div>";

  main.innerHTML = hero +
    '<div class="today-cols"><div class="col">' + cta + milestones + dueCard + "</div>" +
    '<div class="col">' + stats + entries + "</div></div>";
  updateNav("today");
}

/* ============================================================
   11.7 视图：打印题库
   ============================================================ */
function renderPrint() {
  const qs = allQuestions();
  const groups = [["xc", "行测"], ["zf", "执法卷"], ["sl", "申论二"]];
  let n = 0;
  let html = '<div class="page-head"><div><h1>题库打印版</h1>' +
    '<div class="sub">共 ' + qs.length + ' 题；点「打印 / 存为 PDF」用浏览器打印，答案在文末。</div></div>' +
    '<div class="spacer"></div><button class="btn p" onclick="window.print()">打印 / 存为 PDF</button></div>';

  let answers = [];
  groups.forEach(function (g) {
    const list = qs.filter(function (x) { return x.subj === g[0]; });
    if (!list.length) return;
    html += '<div class="card"><div class="card-h"><h2>' + g[1] + "（" + list.length + " 题）</h2></div>";
    list.forEach(function (x) {
      n++;
      const opts = x.it.opts.map(function (o) { return "<span>" + esc(o) + "</span>"; }).join("");
      html += '<div class="pq"><div class="pqt"><b>' + n + ".</b> " + esc(x.it.q) + "</div>" +
        '<div class="popt">' + opts + "</div></div>";
      answers.push({ n: n, a: x.it.a, sol: x.it.sol, kp: kpTitle(x.card) });
    });
    html += "</div>";
  });

  html += '<div class="card"><div class="card-h"><h2>答案与解析</h2><span class="tag">' + answers.length + " 题</span></div>";
  answers.forEach(function (x) {
    html += '<div class="pa"><b>' + x.n + ".</b> " + esc(x.a) + "　" + esc(x.sol) + "</div>";
  });
  html += "</div>";
  main.innerHTML = html;
  updateNav("print");
}

/* ============================================================
   12. 路由
   ============================================================ */
function route() {
  const h = (location.hash || "#/today").replace(/^#\/?/, "");
  const parts = h.split("/").filter(Boolean);
  const page = parts[0] || "week";
  const arg = parts[1] ? parseInt(parts[1], 10) : null;
  if (examTimer && page !== "examrun") { clearInterval(examTimer); examTimer = null; }
  storageWarn();
  if (page === "today" || page === "") renderToday();
  else if (page === "week") renderWeek(arg || currentWeek());
  else if (page === "plan") renderPlan();
  else if (page === "pack") renderPack(arg || currentWeek());
  else if (page === "wrong") renderWrong();
  else if (page === "mock") renderMock();
  else if (page === "exam") renderExamHome();
  else if (page === "examrun") { if (examState && examState.done) location.hash = "#/exam"; else renderExamRun(); }
  else if (page === "data") renderData();
  else if (page === "card") renderCard(parts[1]);
  else if (page === "lib") renderLib(parts[1] || "cards", parts[2] || null);
  else if (page === "drill") { if (!drillState.list.length) startDrill("random"); else renderDrill(); }
  else if (page === "retry") renderRetry();
  else if (page === "print") renderPrint();
  else renderWeek(currentWeek());
  const anchor = parts[2] ? document.getElementById(parts[2]) : null;
  if (anchor) anchor.scrollIntoView({ behavior: "smooth", block: "start" });
  else window.scrollTo(0, 0);
}

function storageWarn() {
  if (storageOK) return;
  if ($("#swn")) return;
  const div = document.createElement("div");
  div.id = "swn";
  div.className = "warnbox";
  div.style.margin = "0 0 14px";
  div.innerHTML = "浏览器不允许本地保存（常见于用 Safari 直接双击打开）。请改用 Chrome，或双击同目录下的「启动.command」用本地服务打开，否则勾选和错题不会被记住。";
  main.insertBefore(div, main.firstChild);
}

/* ============================================================
   13. 事件
   ============================================================ */
document.addEventListener("change", e => {
  const cb = e.target.closest("input[type=checkbox][data-task]");
  if (cb) {
    const id = cb.dataset.task;
    S.tasks[id] = { done: cb.checked, at: todayISO() };
    save();
    const lab = cb.closest(".task");
    if (lab) lab.classList.toggle("done", cb.checked);
    const w = parseInt((id.match(/^w(\d+)-/) || [])[1], 10);
    if (w) updateWeekStats(w);
    updateNav("week");
    return;
  }
  const f = e.target.closest("select, input");
  if (f && f.id === "fSubj") { wFilter.subj = f.value; renderWrong(); }
  if (f && f.id === "fReason") { wFilter.reason = f.value; renderWrong(); }
});

document.addEventListener("input", e => {
  if (e.target.id === "qsearch") {
    libState.q = e.target.value; libState.random = null;
    clearTimeout(window._lq);
    window._lq = setTimeout(function () {
      const pos = e.target.selectionStart;
      renderLib("quiz");
      const el2 = document.getElementById("qsearch");
      if (el2) { el2.focus(); el2.setSelectionRange(pos, pos); }
    }, 260);
    return;
  }
  if (e.target.id === "csearch") {
    libState.cq = e.target.value;
    clearTimeout(window._lc);
    window._lc = setTimeout(function () {
      const pos = e.target.selectionStart;
      renderLib("cards");
      const el2 = document.getElementById("csearch");
      if (el2) { el2.focus(); el2.setSelectionRange(pos, pos); }
    }, 260);
    return;
  }
  if (e.target.id === "fQ") {
    wFilter.q = e.target.value;
    clearTimeout(window._fq);
    window._fq = setTimeout(() => {
      renderWrong();
      const el = $("#fQ"); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }, 260);
  }
});

document.addEventListener("submit", e => {
  const form = e.target.closest("form[data-form]");
  if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form;
  const data = Object.fromEntries(new FormData(form).entries());

  if (kind === "wrong") {
    const cid = kpOf((data.module || "") + " " + (data.source || "") + " " + (data.note || ""), data.kpcard);
    S.wrong.push({
      id: uid(), date: todayISO(), subject: data.subject || "xc", module: data.module || "",
      source: data.source || "", reason: data.reason || "知识盲区",
      note: data.note || "", mastered: false,
      card: cid || "", kp: cid ? kpTitle(cid) : ""
    });
    save(); toast("已加入错题本"); renderWrong(); updateNav("wrong");
  } else if (kind === "mock") {
    if (!data.total) { toast("先填总分", true); return; }
    S.mocks.push({
      id: uid(), date: data.date || todayISO(), type: data.type || "行测",
      total: parseFloat(data.total), p1: data.p1 || "", p2: data.p2 || "", p3: data.p3 || "",
      note: data.note || ""
    });
    save(); toast("模考已记录"); renderMock();
  } else if (kind === "review") {
    const w = form.dataset.week;
    S.reviews[w] = {
      rate: data.rate || "", good: data.good || "", bad: data.bad || "",
      next: data.next || "", status: data.status || "正常推进"
    };
    save(); toast("复盘已保存");
  }
});

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act;

  if (act === "rev") {
    const box = document.getElementById(el.dataset.target);
    if (!box) return;
    const willOpen = !box.classList.contains("open");
    box.classList.toggle("open");
    el.textContent = willOpen ? "收起答案" : "看答案";
    if (willOpen && box.dataset.card) {
      const id = box.dataset.card;
      S.prac[id] = S.prac[id] || { tries: 0 };
      S.prac[id].tries = (S.prac[id].tries || 0) + 1;
      S.prac[id].last = todayISO();
      save();
    }
  } else if (act === "q2w") {
    const q = el.dataset.q;
    const cardId = kpOf(el.dataset.kp || el.dataset.mod || "", el.dataset.card);
    S.wrong.push({
      id: uid(), date: todayISO(), subject: el.dataset.subj || "zf",
      module: el.dataset.mod || "学习包",
      source: "学习包·第 " + ((location.hash.match(/#\/pack\/(\d+)/) || [])[1] || currentWeek()) + " 周",
      reason: "知识盲区", note: q + "\n（待补：正确思路）", mastered: false,
      card: cardId || "", kp: cardId ? kpTitle(cardId) : "",
      streak: 0, next: iso(addDays(parseISO(todayISO()), 1))
    });
    save(); toast("已加入错题本，记得补一句正确思路");
    updateNav("wrong");
  } else if (act === "editW") {
    editingId = editingId === el.dataset.id ? null : el.dataset.id;
    renderWrong();
  } else if (act === "saveW") {
    const id = el.dataset.id;
    const ta = document.getElementById("ed-" + id);
    const item = S.wrong.find(x => x.id === id);
    const sel = document.getElementById("kpsel-" + id);
    if (item) {
      if (ta) item.note = ta.value;
      if (sel) { item.card = sel.value || ""; item.kp = item.card ? kpTitle(item.card) : ""; }
      save();
    }
    editingId = null; renderWrong(); toast("已保存");
  } else if (act === "masterW") {
    const item = S.wrong.find(x => x.id === el.dataset.id);
    if (item) { item.mastered = !item.mastered; save(); renderWrong(); updateNav("wrong"); }
  } else if (act === "delW") {
    if (!confirm("删除这道错题？")) return;
    S.wrong = S.wrong.filter(x => x.id !== el.dataset.id);
    save(); renderWrong(); updateNav("wrong");
  } else if (act === "delM") {
    if (!confirm("删除这条模考记录？")) return;
    S.mocks = S.mocks.filter(x => x.id !== el.dataset.id);
    save(); renderMock();
  } else if (act === "fkp") {
    wFilter.kp = el.dataset.kp; renderWrong();
  } else if (act === "mark") {
    const box = el.closest(".quiz");
    if (!box) return;
    const card = box.dataset.card || "";
    const ok = el.dataset.ok === "1";
    if (card) {
      S.prac[card] = S.prac[card] || { tries: 0, ok: 0, bad: 0 };
      S.prac[card].ok = (S.prac[card].ok || 0) + (ok ? 1 : 0);
      S.prac[card].bad = (S.prac[card].bad || 0) + (ok ? 0 : 1);
      S.prac[card].tries = (S.prac[card].ok || 0) + (S.prac[card].bad || 0);
      S.prac[card].last = todayISO();
    }
    if (!ok) {
      const qt = box.dataset.q || "";
      const exists = (S.wrong || []).some(function (x) {
        return (x.q || x.note || "").indexOf(qt.slice(0, 20)) === 0;
      });
      if (!exists && qt) {
        S.wrong.push({
          id: uid(), date: todayISO(), subject: (CARDS[card] && CARDS[card].subj) || "xc",
          module: "", source: "题库练习", reason: "知识盲区",
          note: qt + "\n（待补：正确思路）", mastered: false,
          card: card, kp: card ? kpTitle(card) : "", q: qt,
          streak: 0, next: iso(addDays(parseISO(todayISO()), 1))
        });
      }
    }
    if (box.dataset.wrong) {
      const w = (S.wrong || []).find(function (x) { return x.id === box.dataset.wrong; });
      if (w) {
        if (ok) {
          w.streak = (w.streak || 0) + 1;
          if (w.streak >= 3) {
            w.mastered = true; w.masteredAt = todayISO();
          } else {
            const gap = w.streak >= 2 ? 7 : (w.streak === 1 ? 3 : 1);
            w.next = iso(addDays(parseISO(todayISO()), gap));
          }
        } else {
          w.streak = 0;
          w.next = iso(addDays(parseISO(todayISO()), 1));
        }
      }
    }
    (function () {
      const d = todayISO();
      S.daily = S.daily || {};
      S.daily[d] = S.daily[d] || { ok: 0, bad: 0 };
      S.daily[d].ok += ok ? 1 : 0;
      S.daily[d].bad += ok ? 0 : 1;
    })();
    save();
    if (box.dataset.wrong) {
      const w2 = (S.wrong || []).find(function (x) { return x.id === box.dataset.wrong; });
      const lab = document.getElementById("streak-" + box.dataset.wrong);
      if (w2 && lab) {
        lab.textContent = w2.mastered
          ? "已连续答对 3 次，已移出错题本"
          : "原错题：" + (w2.kp || w2.module || "未归类") + "　·　已连对 " + (w2.streak || 0) + "/3";
      }
    }
    box.dataset.marked = ok ? "ok" : "bad";
    $$(".markbar button", box).forEach(function (b) { b.disabled = true; });
    const lab = box.querySelector(".marked");
    if (lab) lab.textContent = ok ? "已记为：做对" : "已记为：做错，已入错题本";
    toast(ok ? "记了一次做对" : "已记做错，并加入错题本");
    updateNav("wrong");
  } else if (act === "exam-start") {
    examStart(el.dataset.mode || "xc");
  } else if (act === "exam-opt") {
    if (!examState || examState.done) return;
    examState.ans[examState.i] = { chosen: parseInt(el.dataset.i, 10) };
    renderExamRun();
  } else if (act === "exam-prev") {
    if (examState && examState.i > 0) { examState.i--; renderExamRun(); }
  } else if (act === "exam-next") {
    if (examState && examState.i < examState.list.length - 1) { examState.i++; renderExamRun(); }
  } else if (act === "exam-goto") {
    if (examState) { examState.i = parseInt(el.dataset.i, 10); renderExamRun(); }
  } else if (act === "exam-submit") {
    examFinish(false);
  } else if (act === "exam-again") {
    examStart(el.dataset.mode || "xc");
  } else if (act === "hide-hint") {
    S.ui = S.ui || {}; S.ui.hideKeyHint = true; save(); renderDrill();
  } else if (act === "drill-retry-wrong") {
    const list = [];
    drillState.list.forEach(function (q, idx) { const a = drillState.ans[idx]; if (a && !a.ok) list.push(q); });
    if (list.length) startDrillList(list);
  } else if (act === "drill-start") {
    startDrill("random");
  } else if (act === "drill-opt") {
    if (drillState.ans[drillState.i]) return;
    drillState.pick = parseInt(el.dataset.i, 10);
    renderDrill();
  } else if (act === "drill-check") {
    if (drillState.pick < 0) return;
    const q = drillState.list[drillState.i];
    const ok = String.fromCharCode(65 + drillState.pick) === q.it.a;
    drillState.ans[drillState.i] = { chosen: drillState.pick, ok: ok };
    drillState.pick = -1;
    drillRecord(q, ok);
    renderDrill();
  } else if (act === "drill-prev") {
    if (drillState.i > 0) { drillState.i--; drillState.pick = -1; renderDrill(); }
  } else if (act === "drill-next") {
    if (drillState.i < drillState.list.length - 1) { drillState.i++; drillState.pick = -1; renderDrill(); }
    else { drillState.done = true; renderDrill(); }
  } else if (act === "drill-skip") {
    if (drillState.i < drillState.list.length - 1) { drillState.i++; drillState.pick = -1; renderDrill(); }
    else { drillState.done = true; renderDrill(); }
  } else if (act === "drill-finish") {
    drillState.done = true; renderDrill();
  } else if (act === "drill-again") {
    startDrill("random");
  } else if (act === "retry-shuffle") {
    renderRetry(true);
  } else if (act === "clevel") {
    libState.clevel = el.dataset.lv; renderLib("cards");
  } else if (act === "libweak") {
    libState.weakOnly = !libState.weakOnly; libState.random = null; libState.card = null; renderLib("quiz");
  } else if (act === "libcard") {
    libState.card = el.dataset.card || null;
    if (location.hash.indexOf("#/lib") === 0) renderLib("quiz");
    else renderLib("cards");
  } else if (act === "libsubj") {
    libState.qsubj = el.dataset.subj; libState.random = null; renderLib("quiz");
  } else if (act === "liball") {
    libState.qsubj = "all"; libState.random = null; renderLib("quiz");
  } else if (act === "librand") {
    const pool = allQuestions().slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    libState.random = pool.slice(0, 10); libState.qsubj = "all"; renderLib("quiz");
  } else if (act === "print") {
    window.print();
  } else if (act === "go") {
    location.hash = "#/week/" + el.dataset.w;
  } else if (act === "exportJSON") {
    download("备考数据-" + todayISO() + ".json", JSON.stringify(S, null, 2), "application/json");
    toast("已导出 JSON");
  } else if (act === "exportCSV") {
    const head = ["日期", "科目", "模块", "来源", "错因", "正确思路", "已掌握"];
    const rows = S.wrong.map(x => [x.date, (SUBJ[x.subject] || {}).name || x.subject, x.module, x.source, x.reason, x.note, x.mastered ? "是" : "否"]);
    const csv = "\uFEFF" + [head].concat(rows).map(r => r.map(v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"').join(",")).join("\r\n");
    download("错题本-" + todayISO() + ".csv", csv, "text/csv");
    toast("已导出 CSV");
  } else if (act === "reset") {
    if (!confirm("确定清空所有数据？建议先导出备份。")) return;
    if (!confirm("再确认一次：清空后无法恢复。")) return;
    S = JSON.parse(JSON.stringify(DEFAULT_STATE));
    save(); toast("已清空"); route();
  }
});

document.addEventListener("change", e => {
  if (e.target.id !== "importFile") return;
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const o = JSON.parse(fr.result);
      if (!o || typeof o !== "object" || !("tasks" in o)) throw new Error("bad");
      S = Object.assign(JSON.parse(JSON.stringify(DEFAULT_STATE)), o);
      save(); toast("导入成功"); route();
    } catch (err) { toast("文件格式不对", true); }
  };
  fr.readAsText(f);
});

function download(name, text, mime) {
  const blob = new Blob([text], { type: mime + ";charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1200);
}

/* ============================================================
   14. 计时器
   ============================================================ */
let timerRunning = false, timerSec = 0, timerInt = null;
function timerTick() {
  timerSec++;
  $("#timerTxt").textContent = hhmm(timerSec);
  if (timerSec % 20 === 0) { S.time[todayISO()] = timerSec; save(); }
}
$("#timerBtn").addEventListener("click", () => {
  const btn = $("#timerBtn");
  if (!timerRunning) {
    timerSec = S.time[todayISO()] || 0;
    timerRunning = true;
    timerInt = setInterval(timerTick, 1000);
    btn.textContent = "暂停"; btn.classList.add("pause");
    $("#timerSub").textContent = "计时中…";
  } else {
    timerRunning = false;
    clearInterval(timerInt);
    S.time[todayISO()] = timerSec; save();
    btn.textContent = "继续"; btn.classList.remove("pause");
    $("#timerSub").textContent = "今日累计";
  }
});
window.addEventListener("beforeunload", () => {
  if (timerRunning) { S.time[todayISO()] = timerSec; save(); }
});

/* ============================================================
   15. 启动
   ============================================================ */
function pruneTasks() {
  const valid = new Set();
  for (let w = 1; w <= TOTAL_WEEKS; w++) unitsOf(w).forEach(u => valid.add(u.id));
  let changed = false;
  Object.keys(S.tasks).forEach(function (k) {
    if (valid.has(k)) return;
    if (k.indexOf("sp-") === 0) return;   // 冲刺清单的任务不清理
    delete S.tasks[k]; changed = true;
  });
  if (changed) save();
}

document.addEventListener("keydown", function (e) {
  if (/^#\/examrun/.test(location.hash) && examState && !examState.done) {
    if (e.key >= "1" && e.key <= "4") {
      const idx = parseInt(e.key, 10) - 1;
      if (idx < examState.list[examState.i].q.it.opts.length) {
        examState.ans[examState.i] = { chosen: idx };
        renderExamRun();
      }
      e.preventDefault();
    } else if (e.key === "ArrowLeft") {
      if (examState.i > 0) { examState.i--; renderExamRun(); }
      e.preventDefault();
    } else if (e.key === "ArrowRight") {
      if (examState.i < examState.list.length - 1) { examState.i++; renderExamRun(); }
      e.preventDefault();
    }
    return;
  }
  if (!/^#\/drill/.test(location.hash)) return;
  const st = drillState;
  if (!st.list.length || st.done) return;
  const q = st.list[st.i];
  if (e.key >= "1" && e.key <= "4") {
    const i = parseInt(e.key, 10) - 1;
    if (!st.ans[st.i] && i < q.it.opts.length) { st.pick = i; renderDrill(); }
    e.preventDefault();
  } else if (e.key === "ArrowLeft") {
    if (st.i > 0) { st.i--; st.pick = -1; renderDrill(); }
    e.preventDefault();
  } else if (e.key === "ArrowRight") {
    if (st.i < st.list.length - 1) { st.i++; st.pick = -1; } else { st.done = true; }
    renderDrill(); e.preventDefault();
  } else if (e.key === "Enter") {
    if (!st.ans[st.i] && st.pick >= 0) {
      const ok = String.fromCharCode(65 + st.pick) === q.it.a;
      st.ans[st.i] = { chosen: st.pick, ok: ok };
      st.pick = -1;
      drillRecord(q, ok);
      renderDrill();
    } else if (st.ans[st.i]) {
      if (st.i < st.list.length - 1) { st.i++; st.pick = -1; } else { st.done = true; }
      renderDrill();
    }
    e.preventDefault();
  }
});

window.addEventListener("hashchange", route);
pruneTasks();
migrateWrong();
updateNav("week");
route();