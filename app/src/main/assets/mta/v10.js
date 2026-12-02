/* ===== الإصدار ١٠: الشكل الجديد، الامتحانات الشهرية، نتائج الإرسال، مقدمة واتساب لكل طالب، استيراد الجوالات، كلمات المرور، الحفظ كل ٣ ساعات، شاشتا الواجب والاختبار ===== */
var EXAM_RE = /امتحان|اختبارات الشهر|اختبار الشهر|الامتحانات/;
var H3 = 3 * 3600000;

/* ---------- الشكل الجديد ---------- */
(function(){
  var css = [
    ":root{--bg:#f5f4fb;--line:#e7e5f3;--rad:16px}",
    "body{--pri:#3f3d9e;--pri2:#5b58c9;--soft:#ecebfb;--tint:#f3f2fd}",
    "body[data-area=students]{--pri:#0F6E56;--pri2:#1D9E75;--soft:#E1F5EE;--tint:#f0faf6}",
    "body[data-area=registry]{--pri:#854F0B;--pri2:#BA7517;--soft:#FAEEDA;--tint:#fdf7ec}",
    "body[data-area=reports]{--pri:#185FA5;--pri2:#378ADD;--soft:#E6F1FB;--tint:#f1f7fd}",
    "body[data-area=library]{--pri:#993556;--pri2:#D4537E;--soft:#FBEAF0;--tint:#fdf3f7}",
    "body[data-area=ops]{--pri:#5F5E5A;--pri2:#888780;--soft:#F1EFE8;--tint:#f7f6f2}",
    ".top{background:var(--pri);transition:background .25s;box-shadow:0 2px 10px rgba(30,28,80,.15)}",
    ".card{border:1px solid var(--line);box-shadow:0 1px 2px rgba(40,36,110,.04),0 4px 14px rgba(40,36,110,.05);border-radius:var(--rad)}",
    ".card h2{color:var(--pri)}",
    ".btn{border-radius:12px;transition:transform .08s,background .15s,box-shadow .15s;box-shadow:0 1px 2px rgba(0,0,0,.04)}",
    ".btn:active{transform:scale(.97)}",
    ".btn.pri{background:var(--pri);border-color:var(--pri);box-shadow:0 2px 6px rgba(40,36,110,.18)}",
    ".btn.sm:not(.pri){background:var(--tint);border-color:var(--line);color:var(--pri)}",
    ".chip{background:var(--soft);color:var(--pri)}.chip.on{background:var(--pri);color:#fff}",
    ".det{border-radius:14px;box-shadow:0 1px 3px rgba(40,36,110,.05)}",
    ".det>.hd::before{content:'◂';font-size:15px;opacity:.7;transition:transform .2s}",
    ".det.open>.hd::before{content:'▾'}",
    ".list-item{border-radius:14px}",
    ".alert{border-radius:14px}",
    ".tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}",
    ".tile{border:0;border-radius:16px;padding:12px;text-align:start;display:flex;flex-direction:column;gap:2px;min-height:92px;box-shadow:0 1px 3px rgba(0,0,0,.06);transition:transform .08s}",
    ".tile:active{transform:scale(.97)}.tile svg{width:26px;height:26px;margin-bottom:4px}",
    ".tile b{font-size:15px}.tile small{font-size:12.5px;opacity:.85}",
    ".tile.last{outline:2.5px solid #f2b84b;outline-offset:-2.5px}",
    ".strip{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;padding:6px 10px;border-radius:12px;margin:0 0 10px;background:var(--tint);color:var(--pri)}",
    ".strip.new{background:#fff3cd;color:#633806;font-weight:600}",
    ".stat{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}",
    ".stat div{background:var(--tint);border-radius:12px;padding:8px 10px}.stat b{display:block;font-size:20px;color:var(--pri)}.stat span{font-size:12.5px;color:var(--mut);background:none;padding:0;display:block}",
    "details>summary{cursor:pointer;font-weight:600;padding:6px 0}",
    ".pwchk{font-size:11.5px;color:#b3261e}.pwchk.ok{color:#1d6b3a}"
  ].join("\n");
  document.head.appendChild(h("style", null, css));
})();
var AREA = { home: "", moodle: "", mcourse: "", mgrade: "", atrack: "", mforums: "", mdisc: "", mbin: "", mexams: "", massign: "", mquiz: "", students: "students", classv: "students", msgs: "students", sendlog: "students", sendrep: "students", registry: "registry", stu: "registry", mreports: "reports", rview: "reports", mreport: "reports", library: "library", pdfv: "library", ops: "ops" };
(function(){
  var _go = go;
  go = function(screen, arg, noPush){ document.body.setAttribute("data-area", AREA[screen] || ""); if (AREA[screen] !== undefined && screen !== "home") PREF.set("lastArea", AREA[screen] || "moodle"); return _go(screen, arg, noPush); };
})();
var ICON = {
  msg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20l1.3-3.9A9 8 0 1 1 7.7 19L3 20"/><path d="M8 10h8M8 14h5"/></svg>',
  school: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 9L12 5 2 9l10 4 10-4v6"/><path d="M6 10.6V16a6 3 0 0 0 12 0v-5.4"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/><path d="M10 16h6M13 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 8h3M4 12h3M4 16h3"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13h4v7H3zM10 9h4v11h-4zM17 4h4v16h-4zM3 20h18"/></svg>',
  books: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4v16H5zM9 4h4v16H9zM5 8h4M9 16h4M13.8 6.2l3.9-1 3.8 14.7-3.9 1z"/></svg>',
  hist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v4l2 2"/><path d="M3.05 11a9 9 0 1 1 .5 4M3 4v5h5"/></svg>'
};
SCREENS.home = (function(_h){ return function(){
  _h();
  var m = $("main");
  var old = Array.prototype.filter.call(m.querySelectorAll(".card"), function(x){ return /الطلاب والموديل/.test(x.querySelector("h2") ? x.querySelector("h2").textContent : ""); })[0];
  var c = h("div", { class: "card" }, '<h2>الطلاب والموديل</h2>'), g = h("div", { class: "tiles" });
  var last = PREF.get("lastArea", "");
  var sends = DB.get("sends", []), fails = sends.length ? sends[sends.length - 1].items.filter(function(x){ return x.st === "fail"; }).length : 0;
  var unseen = (typeof NEWS !== "undefined" ? NEWS.items.filter(function(x){ return !x.seen; }).length : 0);
  function tile(area, ic, t, sub, bg, fg, fn){ var b = h("button", { class: "tile" + (last === area ? " last" : ""), style: "background:" + bg + ";color:" + fg }, ICON[ic] + '<b>' + t + '</b>' + (sub ? '<small>' + sub + '</small>' : '')); b.onclick = fn; g.appendChild(b); }
  tile("students", "msg", "الطلاب والرسائل", fails ? arNum(fails) + " رسالة فشلت" : arNum(CLASSES.length) + " كشوف", "#E1F5EE", "#085041", function(){ go("students"); });
  tile("moodle", "school", "الموديل", MD.logged() ? (unseen ? arNum(unseen) + " جديد" : "متصل") : "سجّل الدخول", "#3f3d9e", "#fff", function(){ go("moodle"); });
  tile("registry", "book", "سجل الطلاب", arNum(Object.keys(REG.data).length) + " طالباً", "#FAEEDA", "#633806", function(){ go("registry"); });
  if (MD.logged()) tile("reports", "chart", "التقارير", arNum(DB.get("savedReps", []).length) + " محفوظة", "#E6F1FB", "#0C447C", function(){ go("mreports"); });
  tile("library", "books", "مكتبتي", arNum(LIB.meta().length) + " ملفاً", "#FBEAF0", "#72243E", function(){ go("library"); });
  tile("ops", "hist", "سجل العمليات", "", "#F1EFE8", "#444441", function(){ go("ops"); });
  c.appendChild(g);
  if (old) old.replaceWith(c); else m.insertBefore(c, m.children[1] || null);
  /* إزالة صف أزرار سجل الطلاب المكرر من الإصدار السابق */
}; })(SCREENS.home);

/* ---------- عرض محفوظ + تحديث كل ٣ ساعات + «يوجد جديد» ---------- */
function cview(key, loader, render, o){
  o = o || {};
  var token = CUR, m = $("main");
  function strip(t, note){
    var s = h("div", { class: "strip" }, (note ? '<b>' + note + '</b> • ' : '') + 'آخر تحديث ' + ago(t));
    s.appendChild(btn("حدّث", "", function(){ refresh(false); }));
    m.insertBefore(s, m.firstChild); return s;
  }
  function refresh(silent){
    if (!silent) m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
    return loader().then(function(d){
      var t = Date.now(); BIG.set("cv_" + key, { t: t, data: d });
      if (CUR !== token) return;
      render(d, t); strip(t, silent ? "حُدّث تلقائياً" : "");
    }, function(e){ if (CUR === token && !silent) m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
  }
  BIG.get("cv_" + key).catch(function(){ return null; }).then(function(c){
    if (!c || o.force){ refresh(false); return; }
    render(c.data, c.t); var s = strip(c.t);
    if (Date.now() - c.t > H3){ s.insertBefore(document.createTextNode("يحدّث… "), s.firstChild); refresh(true); return; }
    if (o.cids && o.cids.length) Promise.all(o.cids.map(function(cid){ return MD.updatesSince(cid, c.t).catch(function(){ return []; }); })).then(function(l){
      var n = l.reduce(function(a, b){ return a + b.length; }, 0); if (!n || CUR !== token) return;
      s.className = "strip new"; s.firstChild.textContent ? s.insertBefore(document.createTextNode("يوجد جديد (" + arNum(n) + ") • "), s.firstChild) : 0;
    });
  });
}
/* شاشة الشعبة: تحديث صامت إذا مضت ٣ ساعات */
(function(){
  var _cs = cacheStrip;
  cacheStrip = function(hd, cid){
    _cs(hd, cid);
    var t = MD.cacheTime(cid), token = CUR;
    if (t && Date.now() - t > H3) MD.contents(cid, true).then(function(){ if (CUR === token) { SCREENS.mcourse(cid); toast("حُدّثت الشعبة تلقائياً"); } }, function(){});
    var tools = hd.querySelector(".tools:last-of-type");
    var ex = h("div", { class: "tools" });
    ex.appendChild(btn("الامتحانات الشهرية", "pri", function(){ go("mexams", cid); }));
    ex.appendChild(btn("وسّع الكل", "", function(){ document.querySelectorAll("#main .det").forEach(function(x){ x.classList.add("open"); }); }));
    ex.appendChild(btn("اطوِ الكل", "", function(){ var O = (window.OPEN_SECS = window.OPEN_SECS || {})[cid] = {}; document.querySelectorAll("#main .det").forEach(function(x){ x.classList.remove("open"); }); MD.contents(cid).then(function(secs){ secs.forEach(function(s){ O[s.id] = 0; }); }); }));
    hd.appendChild(ex);
  };
})();

/* ---------- متابعة الواجبات والمنتديات بالحفظ ---------- */
SCREENS.atrack = function(cid){
  $("ttl").textContent = "متابعة الواجبات";
  logView("core_course_view_course", { courseid: cid });
  cview("at" + cid, function(){ return atrackLoad(cid); }, function(D){ atrackRender(cid, D); }, { cids: [cid] });
};
SCREENS.mforums = function(cid){
  $("ttl").textContent = "المنتديات";
  logView("core_course_view_course", { courseid: cid });
  cview("fo" + cid, function(){ return forumsLoad(cid); }, function(D){ forumsRender(cid, D); }, { cids: [cid] });
};
/* ---------- الامتحانات الشهرية ---------- */
function examData(cids){
  return MD.courses().then(function(cs){
    cs = cs.filter(function(c){ return !cids || cids.indexOf(c.id) > -1; });
    return Promise.all(cs.map(function(c){
      return MD.contents(c.id).then(function(secs){
        var qz = [];
        secs.forEach(function(s){ if (!EXAM_RE.test(s.name || "")) return; (s.modules || []).forEach(function(m){ if (m.modname === "quiz") qz.push({ cmid: m.id, inst: m.instance, name: m.name, sec: s.name, visible: m.visible }); }); });
        if (!qz.length) return { c: c, qz: [], users: [] };
        return Promise.all([students(c.id), MD.ws("gradereport_user_get_grade_items", { courseid: c.id })]).then(function(r){
          var done = {};
          (r[1].usergrades || []).forEach(function(u){ (u.gradeitems || []).forEach(function(it){ if (it.itemmodule === "quiz" && it.graderaw != null) done[it.iteminstance + ":" + u.userid] = it.graderaw; }); });
          return { c: { id: c.id, name: c.name }, qz: qz, users: r[0].map(function(u){ return { id: u.id, fullname: u.fullname, idnumber: u.idnumber, username: u.username }; }), done: done };
        });
      });
    }));
  });
}
SCREENS.mexams = function(cid){
  $("ttl").textContent = "الامتحانات الشهرية";
  if (cid) logView("core_course_view_course", { courseid: cid });
  var all = !cid || PREF.get("exAll", true);
  cview("ex" + (all ? "all" : cid), function(){ return examData(all ? null : [cid]); }, function(D){
    var m = $("main"); m.innerHTML = "";
    var hd = h("div", { class: "card" }, '<h2>الامتحانات الشهرية</h2><p class="mut">اختبارات أقسام «امتحانات/اختبارات الشهر» في ' + (all ? "كل شعبك" : "هذه الشعبة") + '. «حلّ» تعني أنه أنهى الاختبار وظهرت درجته.</p>');
    var tg = h("label", { class: "check-row" }, '<input type="checkbox"' + (all ? " checked" : "") + '><span>اعرض كل الشعب</span>'); tg.querySelector("input").onchange = function(){ PREF.set("exAll", this.checked); SCREENS.mexams(cid); }; if (cid) hd.appendChild(tg);
    var t = h("div", { class: "tools" }); hd.appendChild(t); m.appendChild(hd);
    var groups = {};
    D.forEach(function(x){ x.qz.forEach(function(q){ var k = normAr(q.name); (groups[k] = groups[k] || { name: q.name, sec: q.sec, items: [] }).items.push({ c: x.c, q: q, users: x.users, done: x.done }); }); });
    var keys = Object.keys(groups);
    if (!keys.length){ m.appendChild(h("div", { class: "card" }, "لا توجد اختبارات في أقسام الامتحانات الشهرية.")); }
    function missList(g){ var out = []; g.items.forEach(function(it){ it.users.forEach(function(u){ if (it.done[it.q.inst + ":" + u.id] == null) out.push({ u: u, c: it.c }); }); }); return out; }
    t.appendChild(btn("راسل من لم يحلّ (كل الامتحانات)", "pri", function(){
      var seen = {}, l = [];
      keys.forEach(function(k){ missList(groups[k]).forEach(function(x){ var e = seen[x.u.id] || (seen[x.u.id] = Object.assign(stuContact(x.u), { missing: [] })); e.missing.push(groups[k].name); if (l.indexOf(e) < 0) l.push(e); }); });
      l.forEach(function(e){ e.missing = e.missing.join("، "); });
      openMessages(l, "لم يحلّوا الامتحانات");
    }));
    t.appendChild(btn("متابعة الامتحانات في الموقع", "", function(){ siteExamReport(cid || (D[0] && D[0].c.id)); }));
    keys.forEach(function(k){
      var g = groups[k], miss = missList(g), tot = g.items.reduce(function(a, it){ return a + it.users.length; }, 0);
      var c = h("details", { class: "card", style: "padding:10px 14px" });
      c.innerHTML = '<summary><span style="color:var(--pri)">' + esc(g.name) + '</span> <span class="mut">• ' + esc(g.sec) + '</span><div class="mut" style="font-weight:400">حلّ ' + arNum(tot - miss.length) + ' من ' + arNum(tot) + ' • لم يحلّ ' + arNum(miss.length) + '</div></summary>';
      g.items.forEach(function(it){
        var ms = it.users.filter(function(u){ return it.done[it.q.inst + ":" + u.id] == null; });
        var sec = h("div", { style: "border-top:1px dashed var(--line);padding:6px 0" }, '<b>' + esc(it.c.name) + '</b> <span class="mut">حلّ ' + arNum(it.users.length - ms.length) + '/' + arNum(it.users.length) + '</span>' + (it.q.visible ? "" : ' <span class="tag">مخفي</span>') +
          (ms.length ? '<div style="font-size:13.5px;color:#b3261e;line-height:1.9">' + ms.map(function(u){ return esc(u.fullname); }).join("، ") + '</div>' : '<div style="color:#1d6b3a;font-size:13.5px">الكل حلّ ✓</div>'));
        var r = h("div", { class: "tools" });
        if (ms.length) r.appendChild(btn("راسلهم", "pri", function(){ openMessages(ms.map(function(u){ var e = stuContact(u); e.missing = g.name; return e; }), "لم يحلّوا: " + g.name); }));
        r.appendChild(btn("النتائج", "", function(){ go("mquiz", { cid: it.c.id, cmid: it.q.cmid }); }));
        sec.appendChild(r); c.appendChild(sec);
      });
      m.appendChild(c);
    });
  }, { cids: cid ? [cid] : null });
};
function siteExamReport(cid){
  busy(true, "يبحث عن صفحة المتابعة في الموقع…");
  MD.page("/course/view.php?id=" + cid).then(function(r){
    busy(false);
    var d = new DOMParser().parseFromString(r.text, "text/html"), a = Array.prototype.filter.call(d.querySelectorAll("a"), function(x){ return /متابعة الامتحانات/.test(x.textContent); })[0];
    if (!a){ toast("لم أجد صفحة المتابعة، تُفتح الشعبة"); openInApp(MD.base() + "/course/view.php?id=" + cid); return; }
    openInApp(new URL(a.getAttribute("href"), MD.base() + "/course/").href);
  }, function(e){ busy(false); alert(e.message); });
}

/* ---------- شاشة الواجب داخل التطبيق ---------- */
function dts(t){ return t ? new Date(t * 1000).toLocaleString("ar", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : "—"; }
function left(t){ if (!t) return ""; var d = t * 1000 - Date.now(); if (d < 0) return ' <span class="tag" style="background:#fde2e1;color:#b3261e">انتهى</span>'; var hh = Math.round(d / 3600000); return ' <span class="tag">' + (hh < 48 ? "بقي " + arNum(hh) + " ساعة" : "بقي " + arNum(Math.round(hh / 24)) + " يوم") + '</span>'; }
function findMod(cid, cmid){ return MD.contents(cid).then(function(secs){ var r = null; secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.id === cmid) r = { md: m, s: s }; }); }); return r; }); }
SCREENS.massign = function(a){
  $("ttl").textContent = "الواجب";
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  Promise.all([MD.ws("mod_assign_get_assignments", { courseids: [a.cid] }), students(a.cid), findMod(a.cid, a.cmid)]).then(function(r){
    var as = (((r[0].courses || [])[0] || {}).assignments || []).filter(function(x){ return x.cmid === a.cmid; })[0];
    if (!as) throw new Error("لم أجد الواجب");
    logView("mod_assign_view_assign", { assignid: as.id });
    return Promise.all([MD.ws("mod_assign_get_submissions", { assignmentids: [as.id] }), MD.ws("mod_assign_get_grades", { assignmentids: [as.id] }).catch(function(){ return { assignments: [] }; })]).then(function(x){ return { as: as, us: r[1], mod: r[2], subs: ((x[0].assignments || [])[0] || {}).submissions || [], grades: ((x[1].assignments || [])[0] || {}).grades || [] }; });
  }).then(function(D){
    m.innerHTML = "";
    var as = D.as, cfg = {}; (as.configs || []).forEach(function(c){ cfg[c.plugin + "." + c.name] = c.value; });
    var sub = {}, gr = {}; D.subs.forEach(function(s){ if (s.status === "submitted") sub[s.userid] = 1; }); D.grades.forEach(function(g){ if (+g.grade >= 0) gr[g.userid] = +g.grade; });
    var nS = D.us.filter(function(u){ return sub[u.id]; }).length, nG = D.us.filter(function(u){ return gr[u.id] != null; }).length, nW = D.us.filter(function(u){ return sub[u.id] && gr[u.id] == null; }).length;
    var types = []; if (cfg["onlinetext.enabled"] === "1") types.push("نص مباشر"); if (cfg["file.enabled"] === "1") types.push("ملفات (حتى " + arNum(cfg["file.maxfilesubmissions"] || 1) + ")");
    var c = h("div", { class: "card" }, '<h2>' + esc(as.name) + '</h2>' + (D.mod ? '<div class="mut">' + esc(D.mod.s.name || "") + (D.mod.md.visible ? "" : " • مخفي عن الطلاب") + '</div>' : '') +
      '<div class="stat"><div><b>' + arNum(nS) + '/' + arNum(D.us.length) + '</b><span>سلّم</span></div><div><b>' + arNum(nW) + '</b><span>بانتظار التصحيح</span></div><div><b>' + arNum(nG) + '</b><span>مصحَّح</span></div><div><b>' + arNum(D.us.length - nS) + '</b><span>لم يسلّم</span></div></div>' +
      '<table class="tbl" style="width:100%;font-size:14px"><tr><th style="text-align:start">يُفتح</th><td>' + dts(as.allowsubmissionsfromdate) + '</td></tr><tr><th style="text-align:start">آخر موعد</th><td>' + dts(as.duedate) + left(as.duedate) + '</td></tr><tr><th style="text-align:start">يُغلق</th><td>' + dts(as.cutoffdate) + '</td></tr><tr><th style="text-align:start">التسليم</th><td>' + esc(types.join(" + ") || "—") + '</td></tr><tr><th style="text-align:start">الدرجة القصوى</th><td>' + arNum(as.grade > 0 ? as.grade : "—") + '</td></tr></table>');
    var t = h("div", { class: "tools" });
    t.appendChild(btn("التسليمات والتصحيح", "pri", function(){ go("mgrade", { courseid: a.cid, cmid: a.cmid, instance: as.id, name: as.name }); }));
    t.appendChild(btn("راسل من لم يسلّم", "", function(){ openMessages(D.us.filter(function(u){ return !sub[u.id]; }).map(function(u){ var e = stuContact(u); e.missing = as.name; return e; }), "لم يسلّموا: " + as.name); }));
    if (D.mod) t.appendChild(btn("عدّل الإعدادات والمواعيد", "", function(){ editModule(a.cid, D.mod.md); }));
    t.appendChild(btn("تمديد الموعد لطالب", "", function(){ extendDialog(as, D.us); }));
    if (D.mod) t.appendChild(btn(D.mod.md.visible ? "أخفِ" : "أظهِر", "", function(){ runBulk(a.cid, [{ id: D.mod.md.id, name: D.mod.md.name, modname: "assign", sec: D.mod.s }], D.mod.md.visible ? "hide" : "show"); }));
    t.appendChild(btn("افتح في الموقع", "", function(){ openInApp(MD.base() + "/mod/assign/view.php?id=" + a.cmid); }));
    c.appendChild(t); m.appendChild(c);
    var ib = h("div", { class: "card" }, '<h3 style="margin-top:0">نص الواجب كما يراه الطالب</h3><div style="line-height:1.9">' + htmlSafe(as.intro || "") + '</div>');
    (as.introattachments || []).forEach(function(f){ var b = h("button", { class: "cp", style: "margin:4px" }, "📎 " + esc(f.filename)); b.onclick = function(){ LIB.fromMoodle(Object.assign({}, f, { mimetype: mimeOf(f.filename, f.mimetype) }), { course: "واجبات", section: as.name, view: true }); }; ib.appendChild(b); });
    m.appendChild(ib);
  }).catch(function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
function extendDialog(as, us){
  var b = h("div"), sel = h("select", { style: "width:100%" }), dt = h("input", { type: "datetime-local", style: "width:100%;margin-top:8px" });
  us.slice().sort(function(x, y){ return x.fullname.localeCompare(y.fullname, "ar"); }).forEach(function(u){ sel.appendChild(h("option", { value: u.id }, esc(u.fullname))); });
  var d0 = new Date(Math.max(Date.now(), (as.duedate || 0) * 1000) + 2 * 86400000); d0.setMinutes(d0.getMinutes() - d0.getTimezoneOffset()); dt.value = d0.toISOString().slice(0, 16);
  b.appendChild(h("p", { class: "mut" }, "يُعطى الطالب موعداً جديداً له وحده، ويبقى موعد البقية كما هو.")); b.appendChild(sel); b.appendChild(dt);
  modal("تمديد الموعد", b, [{ t: "مدّد", pri: true, fn: function(){
    var ts = Math.floor(new Date(dt.value).getTime() / 1000);
    busy(true, "يمدّد…");
    MD.ws("mod_assign_save_user_extensions", { assignmentid: as.id, userids: [+sel.value], dates: [ts] }, true).then(function(r){ busy(false); var bad = (r || []).filter(function(x){ return x && x.success === false; })[0]; if (bad) alert("رفض الموديل: " + ((bad.warnings || [])[0] || {}).message); else toast("مُدّد الموعد حتى " + dts(ts)); }, function(e){ busy(false); alert(e.message); });
  } }, { t: "إلغاء" }]);
}

/* ---------- شاشة الاختبار داخل التطبيق ---------- */
SCREENS.mquiz = function(a){
  $("ttl").textContent = "الاختبار";
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  Promise.all([MD.ws("mod_quiz_get_quizzes_by_courses", { courseids: [a.cid] }), students(a.cid), MD.ws("gradereport_user_get_grade_items", { courseid: a.cid }), findMod(a.cid, a.cmid)]).then(function(r){
    var q = (r[0].quizzes || []).filter(function(x){ return x.coursemodule === a.cmid; })[0];
    if (!q) throw new Error("لم أجد الاختبار");
    logView("mod_quiz_view_quiz", { quizid: q.id });
    var g = {}; (r[2].usergrades || []).forEach(function(u){ (u.gradeitems || []).forEach(function(it){ if (it.itemmodule === "quiz" && it.iteminstance === q.id && it.graderaw != null) g[u.userid] = it.graderaw; }); });
    var us = r[1], m2 = $("main"); m2.innerHTML = "";
    var done = us.filter(function(u){ return g[u.id] != null; }), avg = done.length ? done.reduce(function(s, u){ return s + g[u.id]; }, 0) / done.length : 0;
    var GM = { 1: "أعلى درجة", 2: "متوسط الدرجات", 3: "المحاولة الأولى", 4: "المحاولة الأخيرة" };
    var c = h("div", { class: "card" }, '<h2>' + esc(q.name) + '</h2>' + (r[3] ? '<div class="mut">' + esc(r[3].s.name || "") + (r[3].md.visible ? "" : " • مخفي عن الطلاب") + '</div>' : '') +
      '<div class="stat"><div><b>' + arNum(done.length) + '/' + arNum(us.length) + '</b><span>حلّ</span></div><div><b>' + arNum(Math.round(avg * 10) / 10) + '</b><span>المتوسط من ' + arNum(Math.round(q.grade)) + '</span></div></div>' +
      '<table class="tbl" style="width:100%;font-size:14px"><tr><th style="text-align:start">يُفتح</th><td>' + dts(q.timeopen) + '</td></tr><tr><th style="text-align:start">يُغلق</th><td>' + dts(q.timeclose) + left(q.timeclose) + '</td></tr><tr><th style="text-align:start">المدة</th><td>' + (q.timelimit ? arNum(Math.round(q.timelimit / 60)) + " دقيقة" : "مفتوحة") + '</td></tr><tr><th style="text-align:start">المحاولات</th><td>' + (q.attempts ? arNum(q.attempts) : "بلا حدود") + '</td></tr><tr><th style="text-align:start">الاحتساب</th><td>' + (GM[q.grademethod] || "—") + '</td></tr></table>');
    var t = h("div", { class: "tools" });
    t.appendChild(btn("راسل من لم يحلّ", "pri", function(){ openMessages(us.filter(function(u){ return g[u.id] == null; }).map(function(u){ var e = stuContact(u); e.missing = q.name; return e; }), "لم يحلّوا: " + q.name); }));
    if (r[3]) t.appendChild(btn("عدّل", "", function(){ editModule(a.cid, r[3].md); }));
    if (r[3]) t.appendChild(btn(r[3].md.visible ? "أخفِ" : "أظهِر", "", function(){ runBulk(a.cid, [{ id: r[3].md.id, name: r[3].md.name, modname: "quiz", sec: r[3].s }], r[3].md.visible ? "hide" : "show"); }));
    t.appendChild(btn("افتح في الموقع", "", function(){ openInApp(MD.base() + "/mod/quiz/view.php?id=" + a.cmid); }));
    c.appendChild(t); m2.appendChild(c);
    var f = PREF.get("qF", "all"), chips = h("div", { class: "row" }), list = h("div", { class: "card" });
    [["all","الكل"],["done","حلّوا"],["none","لم يحلّوا"]].forEach(function(x){ var b = h("button", { class: "chip" + (f === x[0] ? " on" : "") }, x[1]); b.onclick = function(){ f = x[0]; PREF.set("qF", f); chips.querySelectorAll(".chip").forEach(function(y){ y.classList.remove("on"); }); b.classList.add("on"); draw(); }; chips.appendChild(b); });
    list.appendChild(chips); var inner = h("div"); list.appendChild(inner); m2.appendChild(list);
    function draw(){ inner.innerHTML = ""; us.filter(function(u){ return f === "all" || (f === "done") === (g[u.id] != null); }).sort(function(x, y){ return (g[y.id] || -1) - (g[x.id] || -1); }).forEach(function(u){ inner.appendChild(h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(u.fullname) + '</b></div><b style="color:' + (g[u.id] != null ? "var(--pri)" : "#b3261e") + '">' + (g[u.id] != null ? arNum(Math.round(g[u.id] * 10) / 10) : "لم يحلّ") + '</b>')); }); }
    draw();
  }).catch(function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
/* أزرار «افتح» للواجب والاختبار داخل التطبيق */
(function(){
  var _mx = modExtras;
  modExtras = function(md, c, s, bd){
    _mx(md, c, s, bd);
    var tools = bd.lastChild; if (!tools || !tools.classList || !tools.classList.contains("row")) return;
    Array.prototype.forEach.call(tools.querySelectorAll("button"), function(b){ if (b.textContent === "عرض النشاط") b.textContent = "في الموقع"; if (b.textContent === "التسليمات" && md.modname === "assign") b.remove(); });
    if (md.modname === "assign") tools.insertBefore(btn("افتح الواجب", "pri", function(){ go("massign", { cid: c.id, cmid: md.id }); }), tools.firstChild);
    if (md.modname === "quiz") tools.insertBefore(btn("افتح الاختبار", "pri", function(){ go("mquiz", { cid: c.id, cmid: md.id }); }), tools.firstChild);
  };
})();

/* ---------- الإرسال: نتيجة كل طالب، إعادة للفاشلين، مقدمة واتساب لكل رقم ---------- */
var WACC = DB.get("waCC", {});
function waNum(phone, v){
  var raw = digits(phone); if (!raw) return "";
  if (raw.indexOf("00") === 0) raw = raw.slice(2);
  if (v === "none") return raw;
  var m = /^(970|972)(\d+)$/.exec(raw), local = m ? m[2].replace(/^0+/, "") : raw.replace(/^0+/, "");
  var cc = v || WACC[waKey(phone)] || (m ? m[1] : PREF.get("cc", "970"));
  if (cc === "none") return raw;
  return cc + local;
}
function expandPhones(sel){ var out = []; sel.forEach(function(s){ var ps = splitPhones(s.phone); if (!ps.length) ps = [s.phone || ""]; ps.forEach(function(p, i){ out.push(Object.assign({}, s, { phone: p, pn: ps.length > 1 ? i + 1 : 0 })); }); }); return out; }
function emptyFields(sel){
  var ta = document.querySelector("#main textarea"), tpl = ta ? ta.value : "", n = 0, which = {};
  PH.forEach(function(p){ if (tpl.indexOf(p[0]) < 0) return; sel.forEach(function(s){ if (!s[p[1]]){ n++; which[p[0]] = 1; } }); });
  return n ? Object.keys(which).join("، ") : "";
}
var SENDS = {
  all: function(){ return DB.get("sends", []); },
  save: function(l){ DB.set("sends", l.slice(-30)); },
  create: function(title, kind, sel, msgOf){
    var id = uid(), secret = sel.some(function(s){ return s.pass; });
    var items = sel.map(function(s, i){ return { i: i, name: (s.name || s.first || "") + (s.pn ? " (رقم " + arNum(s.pn) + ")" : ""), phone: s.phone, uid: s.uid || null, idn: s.id || "", st: s.phone ? "wait" : "fail", err: s.phone ? "" : "بلا رقم" }; });
    var texts = sel.map(function(s){ return msgOf(s); });
    var b = { id: id, at: Date.now(), title: title || "رسائل", kind: kind, secret: secret, items: items };
    if (secret) SECRET.put("send_" + id, JSON.stringify(texts)); else b.texts = texts;
    var l = SENDS.all(); l.push(b); SENDS.save(l);
    SENDS.mem[id] = texts;
    return b;
  },
  mem: {},
  texts: function(b){ if (SENDS.mem[b.id]) return Promise.resolve(SENDS.mem[b.id]); if (b.texts) return Promise.resolve(b.texts); return SECRET.get("send_" + b.id, true, "فتح رسائل فيها كلمات مرور").then(function(v){ var t = JSON.parse(v || "[]"); SENDS.mem[b.id] = t; return t; }); },
  set: function(b, i, st, err){ var l = SENDS.all(), x = l.filter(function(y){ return y.id === b.id; })[0]; if (!x) return; x.items[i].st = st; x.items[i].err = err || ""; SENDS.save(l); b.items[i].st = st; b.items[i].err = err || ""; }
};
function runSms(b, idxs, texts, done){
  NET.call("smsPermission", []).then(function(ok){
    if (!ok || !ok.granted){
      var bx = h("div", null, '<p>أندرويد يمنع إذن الرسائل عن التطبيقات المثبّتة من خارج المتجر. لفكّه مرة واحدة:</p><ol><li>اضغط «افتح إعدادات التطبيق» (صفحة «مساعد معلم موديل»).</li><li>اضغط ⋮ أعلى الشاشة ← «السماح بالإعدادات المقيّدة».</li><li>الأذونات ← SMS ← سماح، ثم ارجع وأعد الإرسال.</li></ol>');
      modal("إذن الرسائل", bx, [{ t: "افتح إعدادات التطبيق", pri: true, fn: function(){ if (MTA.openAppSettings) MTA.openAppSettings(); } }, { t: "أرسل واحدة واحدة", fn: function(){ runStep(b, idxs, texts, "sms"); } }, { t: "إغلاق" }]);
      return;
    }
    var i = 0, stop = false, body = h("div"), bar = h("div", { class: "mut" }); body.appendChild(bar);
    modal("إرسال SMS", body, [{ t: "إيقاف", fn: function(){ stop = true; } }, { t: "عرض النتيجة", pri: true, fn: function(){ go("sendrep", b.id); } }]);
    (function next(){
      var okN = b.items.filter(function(x){ return x.st === "ok"; }).length, fN = b.items.filter(function(x){ return x.st === "fail"; }).length;
      bar.innerHTML = 'أُرسلت <b style="color:#1d6b3a">' + arNum(okN) + '</b> • فشلت <b style="color:#b3261e">' + arNum(fN) + '</b> • المتبقي ' + arNum(idxs.length - i);
      if (stop || i >= idxs.length){ if (done) done(); return; }
      var k = idxs[i++], it = b.items[k];
      if (!it.phone){ SENDS.set(b, k, "fail", "بلا رقم"); return next(); }
      NET.call("sendSms", [localPhone(it.phone), texts[k]]).then(function(r){
        if (r && r.ok){ SENDS.set(b, k, "ok"); msgLog({ uid: it.uid, name: it.name, id: it.idn, phone: it.phone }, texts[k], "sms"); }
        else SENDS.set(b, k, "fail", (r && r.err) || "لم يُرسل");
        setTimeout(next, 3500);
      }, function(e){ SENDS.set(b, k, "fail", e.message); setTimeout(next, 1500); });
    })();
  });
}
function runStep(b, idxs, texts, kind){
  var i = 0, body = h("div");
  modal(kind === "wa" ? "إرسال عبر واتساب" : "إرسال SMS", body, [{ t: "عرض النتيجة", pri: true, fn: function(){ go("sendrep", b.id); } }, { t: "إغلاق" }]);
  function draw(){
    if (i >= idxs.length){ body.innerHTML = '<p>انتهت القائمة ✓</p>'; return; }
    var k = idxs[i], it = b.items[k], used = null;
    body.innerHTML = '<div class="mut">' + arNum(i + 1) + ' من ' + arNum(idxs.length) + '</div><b>' + esc(it.name) + '</b> <span dir="ltr" class="mut">' + esc(it.phone || "بلا رقم") + '</span>' + (kind === "wa" && WACC[waKey(it.phone)] ? ' <span class="tag">المقدمة المحفوظة: ' + (WACC[waKey(it.phone)] === "none" ? "بلا" : WACC[waKey(it.phone)]) + '</span>' : '') + '<div class="out" style="font-size:14px;margin:8px 0;white-space:pre-wrap">' + esc(texts[k]) + '</div>';
    function open(v){ used = v || null; var url = kind === "wa" ? "https://wa.me/" + waNum(it.phone, v) + "?text=" + encodeURIComponent(texts[k]) : "smsto:" + localPhone(it.phone) + "?body=" + encodeURIComponent(texts[k]); if (window.MTA && MTA.openUrl) MTA.openUrl(url); else window.open(url, "_blank"); if (it.st === "wait") SENDS.set(b, k, "opened"); }
    var t = h("div", { class: "tools" });
    if (it.phone){
      t.appendChild(btn(kind === "wa" ? "افتح واتساب" : "افتح الرسائل", "pri", function(){ open(null); }));
      if (kind === "wa"){ t.appendChild(btn("جرّب 970", "", function(){ open("970"); })); t.appendChild(btn("جرّب 972", "", function(){ open("972"); })); t.appendChild(btn("بلا مقدمة", "", function(){ open("none"); })); }
    }
    body.appendChild(t);
    var t2 = h("div", { class: "tools" });
    t2.appendChild(btn("✓ أُرسلت", "pri", function(){ SENDS.set(b, k, "ok"); msgLog({ uid: it.uid, name: it.name, id: it.idn, phone: it.phone }, texts[k], kind); if (kind === "wa" && it.phone){ WACC[waKey(it.phone)] = used || WACC[waKey(it.phone)] || PREF.get("cc", "970"); DB.set("waCC", WACC); } i++; draw(); }));
    t2.appendChild(btn("✗ لم تُرسل", "", function(){ SENDS.set(b, k, "fail", kind === "wa" ? "لم يفتح واتساب" : "لم تُرسل"); i++; draw(); }));
    t2.appendChild(btn("تخطَّ", "", function(){ i++; draw(); }));
    if (i) t2.appendChild(btn("السابق", "", function(){ i--; draw(); }));
    body.appendChild(t2);
  }
  draw();
}
function startSend(sel, msgOf, kind){
  var ex = expandPhones(sel), emp = emptyFields(sel);
  if (emp && !confirm("تنبيه: في بعض الرسائل خانات فارغة (" + emp + ")، فستصل ناقصة. متابعة؟")) return;
  var title = (CUR && CUR.a && CUR.a.title) || "رسائل";
  var b = SENDS.create(title, kind, ex, msgOf), texts = SENDS.mem[b.id], idxs = b.items.map(function(x, i){ return i; }).filter(function(i){ return b.items[i].phone; });
  if (kind === "auto"){ if (!(window.MTA && MTA.sendSms)){ alert("الإرسال التلقائي يعمل داخل التطبيق على الهاتف"); return; } if (!confirm("سيُرسَل " + arNum(idxs.length) + " رسالة SMS من شريحتك مباشرة، وتُخصم من رصيدك. متابعة؟")) return; runSms(b, idxs, texts); }
  else runStep(b, idxs, texts, kind);
}
autoSms = function(sel, msgOf){ startSend(sel, msgOf, "auto"); };
stepSend = function(sel, msgOf, kind){ startSend(sel, msgOf, kind); };
var ST_TXT = { ok: ["✓ أُرسلت", "#1d6b3a"], fail: ["✗ فشلت", "#b3261e"], wait: ["○ لم تُرسل", "#6b6987"], opened: ["◐ فُتحت ولم تُؤكَّد", "#9a5b00"] };
SCREENS.sendlog = function(){
  $("ttl").textContent = "سجل الإرسال";
  var m = $("main"); m.innerHTML = "";
  var l = SENDS.all().slice().reverse();
  if (!l.length){ m.appendChild(h("div", { class: "card" }, "لم تُرسل رسائل بعد.")); return; }
  l.forEach(function(b){
    var c = function(st){ return b.items.filter(function(x){ return x.st === st; }).length; };
    var it = h("button", { class: "list-item", style: "width:100%;text-align:start" }, '<div class="grow"><b>' + esc(b.title) + '</b><span class="mut">' + esc(new Date(b.at).toLocaleString("ar")) + ' • ' + ({ auto: "SMS تلقائي", sms: "SMS خطوة بخطوة", wa: "واتساب" }[b.kind] || b.kind) + '</span><span style="font-size:13px"><span style="color:#1d6b3a">✓ ' + arNum(c("ok")) + '</span> • <span style="color:#b3261e">✗ ' + arNum(c("fail")) + '</span> • ○ ' + arNum(c("wait") + c("opened")) + '</span></div>');
    it.onclick = function(){ go("sendrep", b.id); }; m.appendChild(it);
  });
};
SCREENS.sendrep = function(id){
  var b = SENDS.all().filter(function(x){ return x.id === id; })[0]; if (!b){ back(); return; }
  $("ttl").textContent = "نتيجة الإرسال";
  var m = $("main"); m.innerHTML = "";
  var f = "fail", cnt = function(st){ return b.items.filter(function(x){ return st === "all" || x.st === st || (st === "wait" && x.st === "opened"); }).length; };
  var hd = h("div", { class: "card" }, '<h2>' + esc(b.title) + '</h2><div class="mut">' + esc(new Date(b.at).toLocaleString("ar")) + '</div>');
  var chips = h("div", { class: "row" }); hd.appendChild(chips);
  var t = h("div", { class: "tools" }); hd.appendChild(t); m.appendChild(hd);
  var list = h("div", { class: "card" }); m.appendChild(list);
  function idxsOf(st){ return b.items.map(function(x, i){ return i; }).filter(function(i){ var s = b.items[i].st; return s === st || (st === "wait" && s === "opened") || (st === "notok" && s !== "ok"); }); }
  function draw(){
    chips.innerHTML = ""; [["fail","فشلت"],["wait","لم تُرسل"],["ok","أُرسلت"],["all","الكل"]].forEach(function(x){ var c = h("button", { class: "chip" + (f === x[0] ? " on" : "") }, x[1] + " " + arNum(cnt(x[0]))); c.onclick = function(){ f = x[0]; draw(); }; chips.appendChild(c); });
    list.innerHTML = "";
    b.items.forEach(function(x){ if (!(f === "all" || x.st === f || (f === "wait" && x.st === "opened"))) return; var s = ST_TXT[x.st] || ST_TXT.wait; list.appendChild(h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(x.name) + '</b><span class="mut" dir="ltr">' + esc(x.phone || "") + '</span>' + (x.err ? '<span style="color:#b3261e;font-size:12.5px">' + esc(x.err) + '</span>' : '') + '</div><span style="color:' + s[1] + ';font-size:13px;font-weight:600">' + s[0] + '</span>')); });
    if (!list.children.length) list.appendChild(h("p", { class: "mut" }, "لا أحد هنا."));
  }
  function resend(kind){ var ids = idxsOf("notok").filter(function(i){ return b.items[i].phone; }); if (!ids.length){ toast("لا يوجد من يُعاد إليه"); return; } SENDS.texts(b).then(function(tx){ if (kind === "auto") runSms(b, ids, tx, function(){ if (CUR && CUR.s === "sendrep") SCREENS.sendrep(id); }); else runStep(b, ids, tx, kind); }, function(e){ alert(e.message); }); }
  t.appendChild(btn("أعد لمن لم تصله: SMS تلقائي", "pri", function(){ resend("auto"); }));
  t.appendChild(btn("SMS خطوة بخطوة", "", function(){ resend("sms"); }));
  t.appendChild(btn("واتساب", "", function(){ resend("wa"); }));
  draw();
};
(function(){
  var _ms = SCREENS.msgs;
  SCREENS.msgs = function(arg){ _ms(arg); var c = $("main").querySelector(".card"); if (c) c.appendChild(btn("سجل الإرسال ونتائجه", "", function(){ go("sendlog"); })); };
  var _st = SCREENS.students;
  SCREENS.students = function(){ _st(); $("main").appendChild(h("div", { class: "card" })).appendChild(btn("سجل الإرسال ونتائجه", "pri", function(){ go("sendlog"); })); };
})();

/* ---------- الجوالات من كل الكشوف، واستيراد كشف جوالات ---------- */
function excelPhones(e){
  var idd = [digits(e.idn || ""), digits(e.idnX || ""), digits(e.user || "")].filter(function(x){ return x.length >= 5; }), nm = normAr(e.name || "").split(" "), out = [];
  CLASSES.forEach(function(cls){ cls.rows.forEach(function(r){
    var s = stuInfo(cls, r), hit = idd.length && digits(s.id) && idd.indexOf(digits(s.id)) > -1;
    if (!hit && !digits(s.id || "")){ var t = normAr(s.full || "").split(" "), common = nm.filter(function(x){ return t.indexOf(x) > -1; }).length; hit = t[0] === nm[0] && t[t.length - 1] === nm[nm.length - 1] && common >= Math.min(3, nm.length); }
    if (hit) splitPhones(s.phone).forEach(function(p){ if (out.map(localPhone).indexOf(localPhone(p)) < 0) out.push(p); });
  }); });
  return out;
}
function refreshPhones(){
  var n = 0;
  Object.keys(REG.data).forEach(function(k){ var e = REG.data[k], ex = excelPhones(e), l = ex.slice(); [e.mphone, e.mphone2].forEach(function(p){ splitPhones(p).forEach(function(x){ if (l.map(localPhone).indexOf(localPhone(x)) < 0) l.push(x); }); }); e.phones = l; e.phone = l.join(" / "); if (l.length) n++; });
  REG.save(); return n;
}
function importPhones(){
  var inp = h("input", { type: "file", accept: ".xlsx,.csv,.txt" });
  inp.onchange = function(){
    var f = inp.files[0]; if (!f) return;
    busy(true, "يقرأ الكشف…");
    readSheetFile(f).then(function(sheets){
      var best = sheets.slice().sort(function(a, b){ return b.rows.length - a.rows.length; })[0];
      if (!best || best.rows.length < 2) throw new Error("لم أجد بيانات في الملف.");
      var t = tableFromRows(best.rows), map = guessMap(t.cols);
      return aiMap(t.cols, t.rows).then(function(am){ Object.keys(am).forEach(function(k){ if (am[k]) map[k] = am[k]; }); return { t: t, map: map }; }, function(){ return { t: t, map: map }; });
    }).then(function(x){
      busy(false);
      if (!x.map.phone){ alert("لم أتعرّف على عمود الهاتف في الكشف."); return; }
      var cls = { id: uid(), name: "جوالات: " + f.name.replace(/\.[^.]+$/, ""), cols: x.t.cols, rows: x.t.rows, map: x.map, created: Date.now() };
      CLASSES.push(cls); saveClasses();
      var n = refreshPhones(), tot = Object.keys(REG.data).length;
      alert("أُضيف الكشف. صار لـ " + n + " من " + tot + " طالباً رقم جوال.\nالعمود: «" + x.map.phone + "»" + (x.map.phone2 ? " و«" + x.map.phone2 + "»" : ""));
      if (CUR && CUR.s === "registry") SCREENS.registry();
    }).catch(function(e){ busy(false); alert(e.message); });
  };
  inp.click();
}
(function(){
  var _r = SCREENS.registry;
  SCREENS.registry = function(){
    _r();
    setTimeout(function(){
      var t = $("main").querySelector(".card .tools"); if (!t) return;
      t.insertBefore(btn("استورد كشف جوالات", "pri", importPhones), t.children[2] || null);
      /* تحديث تلقائي كل ٣ ساعات (يكمل ما تبقى) */
      if (MD.logged() && REG.at && Date.now() - REG.at > H3 && !(TASK.cur && TASK.cur.state === "run")){
        var s = h("div", { class: "strip new" }, "مضى أكثر من ٣ ساعات على آخر تحديث • يحدّث السجل في الخلفية…"); $("main").insertBefore(s, $("main").firstChild);
        MD.courses().then(function(cs){ var c = Promise.resolve(); cs.forEach(function(x){ c = c.then(function(){ return STEPX.regsync({ cid: x.id, cname: x.name }).catch(function(){}); }); }); return c; }).then(function(){ refreshPhones(); s.className = "strip"; s.textContent = "حُدّث السجل تلقائياً ✓"; });
      }
    }, 350);
  };
  /* «حدّث من الموديل» يكمل العملية غير المكتملة بدل البدء من الصفر */
  var _sr = syncRegistry;
  syncRegistry = function(cids, then){
    var lu = TASK.lastUnfinished && TASK.lastUnfinished();
    if (lu && lu.steps[0] && lu.steps[0].type === "regsync"){ toast("يكمل التحديث السابق من حيث توقف"); TASK.resume(lu); return; }
    _sr(cids, function(){ refreshPhones(); if (then) then(); });
  };
  var _fu = fetchUserInfo;
  fetchUserInfo = function(list, then){
    var lu = TASK.lastUnfinished && TASK.lastUnfinished();
    if (lu && lu.steps[0] && lu.steps[0].type === "uinfo"){ toast("يكمل الجلب السابق من حيث توقف"); TASK.resume(lu); return; }
    _fu(list, then);
  };
})();
stuContact = (function(_sc){ return function(u){ var c = _sc(u), e = REG.data[u.id]; if (e){ if (!e.phones) e.phones = excelPhones(e); if (e.phones.length) c.phone = e.phones.join(" / "); } return c; }; })(stuContact);

/* ---------- كلمات المرور ---------- */
var AR2EN = { "ا": "A", "أ": "A", "إ": "E", "آ": "A", "ب": "B", "ت": "T", "ث": "T", "ج": "J", "ح": "H", "خ": "K", "د": "D", "ذ": "D", "ر": "R", "ز": "Z", "س": "S", "ش": "S", "ص": "S", "ض": "D", "ط": "T", "ظ": "Z", "ع": "A", "غ": "G", "ف": "F", "ق": "Q", "ك": "K", "ل": "L", "م": "M", "ن": "N", "ه": "H", "و": "W", "ي": "Y", "ى": "Y", "ة": "H" };
function nameLetter(r){ var n = String(r.__first || r["الاسم"] || "").trim().replace(/^ال/, ""); var ch = n.charAt(0); var L = AR2EN[ch] || (/[a-z]/i.test(ch) ? ch.toUpperCase() : "S"); return L + L.toLowerCase(); }
function birthYear(r){ var e = REG.data[r.__uid] || {}, b = e.birth; if (!b){ var x = REG.excel(e); b = x && x.s.birth; } var m = /(19|20)\d\d/.exec(String(b || "")); if (m) return m[0]; if (+b > 20000 && +b < 60000){ var d = new Date(Date.UTC(1899, 11, 30) + (+b) * 86400000); return String(d.getUTCFullYear()); } return null; }
function pwCheck(p){ var min = PREF.get("pwMin", 7); var miss = []; if (!/[A-Z]/.test(p)) miss.push("حرف كبير"); if (!/[a-z]/.test(p)) miss.push("حرف صغير"); if (!/[0-9]/.test(p)) miss.push("رقم"); if (!/[^A-Za-z0-9]/.test(p)) miss.push("رمز"); if (p.length < min) miss.push(arNum(min) + " خانات"); return miss; }
var PW_RULES = [["fid","الحرف + @ + آخر ٤ أرقام من الهوية"],["fbirth","الحرف + @ + سنة الميلاد"],["fyear","الحرف + @ + السنة الحالية"],["manual","أكتبها يدوياً لكل طالب"],["fixed","كلمة ثابتة أكتبها للجميع"],["id","رقم الهوية"],["idx","رقم الهوية + نص"],["user","اسم المستخدم"],["userx","اسم المستخدم + نص"],["rand","عشوائية قوية"]];
function genPass2(rule, r, extra){
  var L = nameLetter(r), idn = digits(r["الهوية"] || (REG.data[r.__uid] || {}).idn || "");
  if (rule === "fid") return idn.length >= 4 ? L + "@" + idn.slice(-4) : { fb: L + "@" + new Date().getFullYear(), why: "بلا هوية" };
  if (rule === "fbirth"){ var y = birthYear(r); return y ? L + "@" + y : { fb: idn.length >= 4 ? L + "@" + idn.slice(-4) : L + "@" + new Date().getFullYear(), why: "بلا تاريخ ميلاد" }; }
  if (rule === "fyear") return L + "@" + new Date().getFullYear();
  if (rule === "manual") return "";
  if (rule === "rand"){ var s = L + "@"; for (var i = 0; i < 5; i++) s += Math.floor(Math.random() * 10); return s; }
  return genPass(rule, r, extra);
}
bulkPasswords = function(rows){
  var b = h("div"), rule = h("select"), extra = h("input", { dir: "ltr", placeholder: "النص (للقواعد التي فيها نص)", value: PREF.get("pwExtra", ""), style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" });
  PW_RULES.forEach(function(x){ rule.appendChild(h("option", { value: x[0] }, x[1])); });
  rule.value = PREF.get("pwRule2", "fid");
  b.appendChild(h("p", { class: "mut" }, "شروط موقعكم: حرف كبير وحرف صغير ورمز ورقم، و" + arNum(PREF.get("pwMin", 7)) + " خانات على الأقل. الحرف من أول اسم الطالب (محمد ← Mm). عدّل أي كلمة بالضغط عليها. لا تُرسل كلمات المرور للذكاء الاصطناعي."));
  var w1 = h("label", { class: "field" }, '<span>القاعدة</span>'); w1.appendChild(rule); b.appendChild(w1); b.appendChild(extra);
  var list = h("div"), items = rows.map(function(r){ return { r: r, on: true, pass: "", note: "" }; }); b.appendChild(list);
  function fill(){ items.forEach(function(x){ var p = genPass2(rule.value, x.r, extra.value); x.note = ""; if (p && typeof p === "object"){ x.note = p.why + "، استُعملت قاعدة بديلة"; p = p.fb; } x.defer = p === null; x.pass = p === null ? "" : p; }); extra.style.display = /x$|fixed/.test(rule.value) ? "" : "none"; draw(); }
  function draw(){
    list.innerHTML = "";
    items.forEach(function(x){
      var row = h("div", { class: "list-item", style: "flex-wrap:wrap;padding:8px" }), cb = h("input", { type: "checkbox" }); cb.checked = x.on; cb.onchange = function(){ x.on = cb.checked; };
      var nm = h("span", { style: "flex:1;min-width:120px" }, esc(x.r["الاسم"]) + (x.note ? '<br><span style="font-size:11.5px;color:#9a5b00">' + esc(x.note) + '</span>' : ''));
      var ip = h("input", { dir: "ltr", value: x.pass, placeholder: x.defer ? "اسم المستخدم" + (extra.value || "") : "اكتب الكلمة", style: "width:120px;border:1px solid var(--line);border-radius:8px;padding:5px" });
      var ck = h("div", { class: "pwchk", style: "width:100%" });
      function chk(){ var mi = x.defer ? [] : pwCheck(ip.value); ck.className = "pwchk" + (mi.length ? "" : " ok"); ck.textContent = x.defer ? "يُقرأ اسم المستخدم من الموديل" : mi.length ? "ينقصها: " + mi.join("، ") : "✓ تحقق الشروط"; }
      ip.oninput = function(){ x.pass = ip.value; chk(); }; chk();
      row.appendChild(cb); row.appendChild(nm); row.appendChild(ip); row.appendChild(ck); list.appendChild(row);
    });
  }
  rule.onchange = function(){ PREF.set("pwRule2", rule.value); fill(); }; extra.oninput = function(){ PREF.set("pwExtra", extra.value); fill(); };
  fill();
  modal("تغيير كلمات مرور " + arNum(rows.length) + " طالباً", b, [{ t: "نفّذ التغيير", pri: true, fn: function(){
    var sel = items.filter(function(x){ return x.on; }); if (!sel.length){ toast("لم تحدد طلاباً"); return false; }
    var empty = sel.filter(function(x){ return !x.pass && !x.defer; }); if (empty.length){ toast("بعض الطلاب بلا كلمة مرور"); return false; }
    var weak = sel.filter(function(x){ return !x.defer && pwCheck(x.pass).length; }); if (weak.length && !confirm(arNum(weak.length) + " كلمة لا تحقق الشروط وقد يرفضها الموديل (مثل " + weak[0].r["الاسم"] + "). متابعة؟")) return false;
    if (!confirm("تغيير كلمات مرور " + arNum(sel.length) + " طالباً في الموديل؟")) return false;
    sel.forEach(function(x){ PASS_NAMES[x.r.__uid] = { name: x.r["الاسم"], first: x.r.__first, last: x.r.__last, id: x.r["الهوية"], phone: x.r["الهاتف"] }; });
    TASK.start("تغيير كلمات المرور (" + arNum(sel.length) + ")", sel.map(function(x){ return { type: "pwd", label: x.r["الاسم"], spec: { uid: x.r.__uid, cid: x.r.__cid, pass: x.pass, deferUser: !!x.defer, extra: extra.value } }; }), { secret: true, done: function(){} });
  } }, { t: "إلغاء" }]);
};
/* إن رفض الموديل الكلمة لقصرها: نضيف رقماً ونعيد مرة */
(function(){
  var _p = STEPX.pwd;
  STEPX.pwd = function(s, step){
    return _p(s, step).catch(function(e){
      var m = String(e.message || "");
      if (/(كلمة المرور|password).*(\d|خانات|characters|حرف)/i.test(m) && s.pass && !s._retried){ s._retried = 1; if (s.pass.length < 8) PREF.set("pwMin", 8); s.pass = s.pass + (s.pass.length < 8 ? "1" : ""); if (!/[^A-Za-z0-9]/.test(s.pass)) s.pass += "@"; if (!/[A-Z]/.test(s.pass)) s.pass = "A" + s.pass; return _p(s, step).then(function(r){ return (r || "") + " (عُدّلت إلى " + s.pass + " لتوافق شروط الموقع)"; }); }
      throw new Error(m + (/(كلمة المرور|password)/i.test(m) ? " — الشروط: حرف كبير وصغير ورمز ورقم و٨ خانات" : ""));
    });
  };
})();
/* بعد انتهاء أي تغيير (حتى بعد «أعد المحاولة»): رسالة بيانات الدخول بالكلمات الجديدة */
var PASS_NAMES = {}, PENDING_CREDS = [], PEND_T = null;
(function(){
  var _ss = saveStudent;
  saveStudent = function(uid, cid, ch, pre){
    var running = TASK.cur && TASK.cur.state === "run";
    return _ss(uid, cid, ch, pre).then(function(r){
      if (ch.newpassword && running){
        PENDING_CREDS = PENDING_CREDS.filter(function(x){ return x.uid !== uid; }); PENDING_CREDS.push({ uid: uid, pass: ch.newpassword });
        clearInterval(PEND_T); PEND_T = setInterval(function(){
          if (TASK.cur && TASK.cur.state === "run") return;
          clearInterval(PEND_T); var l = PENDING_CREDS; PENDING_CREDS = []; if (!l.length) return;
          if (!confirm("تغيّرت " + arNum(l.length) + " كلمة مرور. هل ترسل لكل طالب بياناته الجديدة برسالة؟")) return;
          openCreds(l.map(function(x){ var e = REG.data[x.uid] || {}, n = PASS_NAMES[x.uid] || {}; return { uid: x.uid, name: n.name || e.name, first: n.first || e.first, last: n.last || e.last, id: n.id || e.idn || e.idnX, phone: (e.phones && e.phones.join(" / ")) || n.phone || e.phone || "", user: e.user || "", pass: x.pass }; }));
        }, 800);
      }
      return r;
    });
  };
})();

/* ---------- ملف الطالب: مجمّع حسب الشعبة وقابل للطي وبلا تكرار ---------- */
(function(){
  var _s = SCREENS.stu;
  SCREENS.stu = function(uid){
    _s(uid);
    var e = REG.data[uid]; if (!e) return;
    var body = $("stuBody"); if (!body) return;
    var md = body.firstChild; if (!md) return;
    var kids = Array.prototype.slice.call(md.children); kids.slice(2).forEach(function(x){ x.remove(); });
    Object.keys(e.courses).forEach(function(k){
      var g = (e.grades || {})[k] || {}, seen = {}, miss = [];
      ((e.missing || {})[k] || []).concat((e.asgMiss || {})[k] || []).forEach(function(x){ if (!seen[x]){ seen[x] = 1; miss.push(x); } });
      var d = h("details", { style: "border:1px solid var(--line);border-radius:12px;padding:4px 10px;margin-top:8px" });
      d.innerHTML = '<summary>' + esc(e.courses[k] || ("مقرر " + k)) + ' <span class="mut" style="font-weight:400">• ناقص ' + arNum(miss.length) + '</span></summary>';
      var m1 = h("details", { open: "" }, '<summary style="color:#b3261e">المهام الناقصة (' + arNum(miss.length) + ')</summary>' + (miss.length ? '<ul style="margin:4px 0">' + miss.map(function(x){ return '<li style="color:#b3261e">' + esc(x) + '</li>'; }).join("") + '</ul>' : '<p class="mut">لا شيء ناقص ✓</p>'));
      var gk = Object.keys(g);
      var m2 = h("details", null, '<summary>الدرجات (' + arNum(gk.length) + ')</summary>' + (gk.length ? '<table class="tbl" style="width:100%">' + gk.map(function(n){ return '<tr><th style="text-align:start;width:60%">' + esc(n) + '</th><td>' + esc(g[n]) + '</td></tr>'; }).join("") + '</table>' : '<p class="mut">لا درجات بعد.</p>'));
      d.appendChild(m1); d.appendChild(m2); md.appendChild(d);
    });
    Array.prototype.forEach.call(body.querySelectorAll("details"), function(x){ x.addEventListener("toggle", function(){}); });
  };
})();
if (CUR && CUR.s === "home") SCREENS.home();
document.body.setAttribute("data-area", CUR ? (AREA[CUR.s] || "") : "");
function waKey(p){ var d = digits(p); if (d.indexOf("00") === 0) d = d.slice(2); d = d.replace(/^(970|972)/, ""); return "0" + d.replace(/^0+/, ""); }
