/* ===== الإصدار ٩: إعدادات الرفع، متابعة الواجبات، التصحيح الجماعي، المنتديات، الفتح داخل التطبيق، النقل الذكي، الأقفال، سلة المحذوفات، المشاهدة، الجوالات ===== */

/* ---------- إعدادات الرفع الثابتة ---------- */
function upSet(){ return Object.assign({ nt: 1, ns: 1, gm: 1, att: 0 }, PREF.get("upSet", {})); }
(function(){
  var _mam = mdAddModule;
  mdAddModule = function(cid, sec, mod, o){
    var U = upSet(); o.set = o.set || {};
    if (mod === "assign"){ o.set.sendnotifications = U.nt ? 1 : 0; o.set.sendlatenotifications = U.nt ? 1 : 0; o.set.sendstudentnotifications = U.ns ? 1 : 0; }
    if (mod === "quiz"){ o.set.grademethod = U.gm; if (o.set.attempts == null || o.set.attempts === "") o.set.attempts = U.att; }
    return _mam(cid, sec, mod, o);
  };
})();
function upSetCard(){
  var U = upSet(), c = h("div", { class: "card" }, '<h2>إعدادات الرفع الثابتة</h2><p class="mut">تُطبَّق على كل واجب واختبار ترفعه من التطبيق.</p>');
  function chk(k, t){ var r = h("label", { class: "check-row" }, '<input type="checkbox"' + (U[k] ? " checked" : "") + '><span>' + t + '</span>'); r.querySelector("input").onchange = function(){ U[k] = this.checked ? 1 : 0; PREF.set("upSet", U); }; c.appendChild(r); }
  chk("nt", "الواجب: أرسل لي إشعاراً عند كل تسليم (وعند التسليم المتأخر)");
  chk("ns", "الواجب: أرسل للطالب إشعاراً عند تصحيح واجبه");
  function sel(k, t, opts){ var w = h("label", { class: "field" }, '<span>' + t + '</span>'), s = h("select"); opts.forEach(function(o){ s.appendChild(h("option", { value: o[0] }, o[1])); }); s.value = String(U[k]); s.onchange = function(){ U[k] = +s.value; PREF.set("upSet", U); }; w.appendChild(s); c.appendChild(w); }
  sel("gm", "الاختبار: طريقة احتساب الدرجة", [["1","أعلى درجة"],["2","متوسط الدرجات"],["3","المحاولة الأولى"],["4","المحاولة الأخيرة"]]);
  sel("att", "الاختبار: عدد المحاولات", [["0","بلا حدود"],["1","١"],["2","٢"],["3","٣"],["5","٥"]]);
  return c;
}

/* ---------- تسجيل المشاهدة (يُسجَّل فقط ما تفتحه فعلاً) ---------- */
var VIEWED = {};
function logView(fn, params){
  var k = fn + JSON.stringify(params); if (VIEWED[k] && Date.now() - VIEWED[k] < 120000) return;
  VIEWED[k] = Date.now();
  if (MD.logged()) MD.ws(fn, params).catch(function(){});
}

/* ---------- فتح روابط الموديل داخل التطبيق ---------- */
var AUTOLOGIN_AT = 0;
openInApp = function(url){
  if (!(window.MTA && MTA.openBrowser)){ window.open(url, "_blank"); return; }
  var s = MD.st();
  if (!s.privatetoken || Date.now() - AUTOLOGIN_AT < 6.5 * 60000){ MTA.openBrowser(url); return; }
  MD.ws("tool_mobile_get_autologin_key", { privatetoken: s.privatetoken }).then(function(k){ AUTOLOGIN_AT = Date.now(); MTA.openBrowser(k.autologinurl + "?userid=" + s.userid + "&key=" + encodeURIComponent(k.key) + "&urltogo=" + encodeURIComponent(url)); }, function(){ MTA.openBrowser(url); });
};
function openLink(url){
  if (window.MD && MD.base() && String(url).indexOf(MD.base()) === 0 && !/token=/.test(url)) return openInApp(url);
  if (window.MTA && MTA.openUrl) MTA.openUrl(url); else window.open(url, "_blank");
}

/* ---------- صلاحية التحرير: نجرّب أكثر من قسم ---------- */
MD.canEdit = function(cid){
  if (CANEDIT[cid] != null) return Promise.resolve(CANEDIT[cid]);
  function t(sec){ return MD.page("/course/modedit.php?add=label&type=&course=" + cid + "&section=" + sec + "&return=0&sr=0").then(function(r){ return /_qf__mod_label_mod_form/.test(r.text); }, function(){ return false; }); }
  return t(0).then(function(ok){ return ok ? true : t(1); }).then(function(ok){ CANEDIT[cid] = ok; return ok; });
};

/* ---------- الأنشطة المقفلة من الإدارة 🔒 ---------- */
var LOCKS = DB.get("locks", {});
function setLock(cmid, v){ if (v) LOCKS[cmid] = 1; else delete LOCKS[cmid]; DB.set("locks", LOCKS); }
function checkLock(cmid){
  if (LOCKS[cmid]) return Promise.resolve(true);
  return MD.page("/course/modedit.php?update=" + cmid + "&return=0").then(function(r){ var locked = !/name="coursemodule"/.test(r.text) && !/mform/.test(r.text); if (locked) setLock(cmid, 1); return locked; }, function(){ return false; });
}
(function(){
  var _act = MD.cmAction;
  MD.cmAction = function(cid, cmid, action, sid){
    return _act(cid, cmid, action, sid).catch(function(e){
      var m = String(e.message || "");
      if (/إدارة الأنشطة|manageactivities/.test(m)){ setLock(cmid, 1); throw new Error("🔒 هذا النشاط مقفل من الإدارة، ولا تملك صلاحية " + (ACT_NAME[action] || "تعديله") + " (رفضه الموديل)."); }
      throw e;
    });
  };
})();

/* ---------- النقل والتعميم الذكي ---------- */
function secOrd(secs, sec){ var n = normAr(sec.name || ""), i = -1; secs.some(function(s){ if (normAr(s.name || "") === n) i++; return s.id === sec.id; }); return Math.max(0, i); }
function secNth(secs, name, ord){ var n = normAr(name || ""), l = secs.filter(function(s){ return normAr(s.name || "") === n; }); if (!l.length) return null; return l[Math.min(ord, l.length - 1)]; }
function secLabel(secs, s){ var n = normAr(s.name || ""), l = secs.filter(function(x){ return normAr(x.name || "") === n; }); return (s.name || ("القسم " + s.section)) + (l.length > 1 ? " (" + ["الأول","الثاني","الثالث","الرابع"][secOrd(secs, s)] + " من " + arNum(l.length) + ")" : ""); }
chooseSection = function(secs, cur, cb){
  var b = h("div"), sel = h("select", { style: "width:100%" });
  secs.forEach(function(x){ sel.appendChild(h("option", { value: x.id }, esc(secLabel(secs, x)))); }); if (cur) sel.value = String(cur.id);
  b.appendChild(sel);
  var dup = h("p", { class: "mut" }); b.appendChild(dup);
  sel.onchange = function(){ var t = secs.filter(function(x){ return String(x.id) === sel.value; })[0]; dup.textContent = t && /\(/.test(secLabel(secs, t)) ? "تنبيه: يوجد أكثر من قسم بهذا الاسم في هذه الشعبة." : ""; }; sel.onchange();
  modal("انقل إلى", b, [{ t: "متابعة", pri: true, fn: function(){ var t = secs.filter(function(x){ return String(x.id) === sel.value; })[0]; cb(t); } }, { t: "إلغاء" }]);
};
/* items: [{id,name,modname,sec}] ، opt: {action, dst} */
function smartTargets(cid, items, opt, cb){
  busy(true, "يفحص الشعب والأسابيع والصلاحيات…");
  var action = opt.action, dst = opt.dst;
  MD.courses().then(function(cs){
    return Promise.all(cs.map(function(c){ return Promise.all([MD.contents(c.id, c.id === cid), MD.canEdit(c.id)]).then(function(r){ return { c: c, secs: r[0], can: r[1] }; }, function(){ return { c: c, secs: [], can: false }; }); }));
  }).then(function(all){
    var srcSecs = all.filter(function(x){ return x.c.id === cid; })[0].secs;
    var dOrd = dst ? secOrd(srcSecs, dst) : 0;
    var checks = [];
    all.forEach(function(x){
      x.me = x.c.id === cid; x.plan = [];
      var tgt = dst ? (x.me ? dst : secNth(x.secs, dst.name, dOrd)) : null;
      x.tgt = tgt;
      items.forEach(function(it){
        var sOrd = it.sec ? secOrd(srcSecs, it.sec) : 0, found = null;
        if (x.me) found = { m: { id: it.id, name: it.name }, s: it.sec };
        else {
          var cands = []; x.secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === it.modname && m.name === it.name) cands.push({ m: m, s: s }); }); });
          if (it.sec){ var want = secNth(x.secs, it.sec.name, sOrd); var pref = cands.filter(function(c){ return want && c.s.id === want.id; })[0] || cands.filter(function(c){ return normAr(c.s.name || "") === normAr(it.sec.name || ""); })[0]; found = pref || cands[0] || null; }
          else found = cands[0] || null;
        }
        var p = { it: it, cm: found ? found.m.id : null, from: found ? found.s : null, st: "ok", why: "" };
        if (!found){ p.st = "miss"; p.why = "النشاط غير موجود"; }
        else if (action === "move" && !tgt){ p.st = "miss"; p.why = "لا يوجد قسم «" + dst.name + "»"; }
        else if (action === "move" && found.s && tgt.id === found.s.id){ p.st = "skip"; p.why = "موجود أصلاً في «" + secLabel(x.secs, tgt) + "»"; }
        else if (action === "move" || action === "del" || action === "hide" || action === "show") checks.push(checkLock(p.cm).then(function(l){ if (l){ p.st = "lock"; p.why = "🔒 مقفل من الإدارة"; } }));
        x.plan.push(p);
      });
    });
    return Promise.all(checks).then(function(){ return all; });
  }).then(function(all){
    busy(false);
    var b = h("div", null, '<p class="mut">' + (dst ? "الهدف: «" + esc(dst.name || "") + "». " : "") + 'يُطابَق الأسبوع بالاسم وبترتيبه إن تكرر. الأخضر يُنفَّذ، الرمادي لا يحتاج شيئاً، الأحمر لا يمكن.</p>'), rows = [];
    all.forEach(function(x){
      var okN = x.plan.filter(function(p){ return p.st === "ok"; }).length;
      var en = x.can && okN > 0;
      var r = h("label", { class: "check-row", style: "align-items:flex-start;color:" + (en ? "#1d6b3a" : "#6b6987") }, '<input type="checkbox"' + (en && (x.me || okN === items.length) ? " checked" : "") + (en ? "" : " disabled") + '><span><b>' + esc(x.c.name) + '</b>' + (x.me ? " (هذه الشعبة)" : "") + (x.can ? "" : ' <span style="color:#b3261e">بلا صلاحية تحرير</span>') +
        '<br>' + x.plan.map(function(p){ var col = p.st === "ok" ? "#1d6b3a" : p.st === "skip" ? "#6b6987" : "#b3261e"; return '<span style="color:' + col + ';font-size:13px">' + (p.st === "ok" ? "✓ " : p.st === "skip" ? "• " : "✗ ") + esc(p.it.name) + (p.from && p.st === "ok" && action === "move" ? " (من «" + esc(secLabel(x.secs, p.from)) + "»" + (x.tgt ? " إلى «" + esc(secLabel(x.secs, x.tgt)) + "»" : "") + ")" : "") + (p.why ? " – " + esc(p.why) : "") + '</span>'; }).join("<br>") + '</span>');
      rows.push({ cb: r.querySelector("input"), x: x }); b.appendChild(r);
    });
    modal("التنفيذ في الشعب", b, [{ t: "نفّذ", pri: true, fn: function(){ cb(rows.filter(function(r){ return r.cb.checked; }).map(function(r){ return r.x; })); } }, { t: "إلغاء" }]);
  }, function(e){ busy(false); alert(e.message); });
}
STEPX.cmact2 = function(s){ return MD.cmAction(s.cid, s.cmid, s.action, s.sid); };
runBulk = function(cid, items, action, sectionName, dstSec){
  MD.contents(cid).then(function(secs){
    items = items.map(function(it){ if (it.sec) return it; var sec = null; secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.id === it.id) sec = s; }); }); return Object.assign({}, it, { sec: sec }); });
    var dst = dstSec || (sectionName ? secs.filter(function(s){ return s.name === sectionName; })[0] : null);
    smartTargets(cid, items, { action: action, dst: dst }, function(targets){
      var steps = [];
      targets.forEach(function(x){ x.plan.forEach(function(p){ if (p.st !== "ok") return;
        steps.push({ type: "cmact2", label: x.c.name + ": " + ACT_NAME[action] + " «" + p.it.name + "»" + (x.tgt && action === "move" ? " ← " + secLabel(x.secs, x.tgt) : ""), spec: { cid: x.c.id, cmid: p.cm, action: action, sid: x.tgt ? x.tgt.id : null } }); }); });
      if (!steps.length){ toast("لا يوجد ما يُنفّذ"); return; }
      var go1 = function(){ TASK.start(ACT_NAME[action] + " " + arNum(items.length) + " نشاط", steps, { done: function(o){ MD.clearCache(); if (CUR && CUR.s === "mcourse") SCREENS.mcourse(CUR.a); if (action === "del" && o.steps.some(function(s){ return s.status === "ok"; })) undoToast(o.steps.filter(function(s){ return s.status === "ok"; }).map(function(s){ return s.spec.cid; })); } }); };
      if (action === "del") binStatus(steps[0].spec.cid).then(function(on){ if (confirm("حذف " + arNum(steps.length) + " نشاطاً من الموديل؟\n" + (on ? "يمكن استرجاعها لاحقاً من «سلة المحذوفات»." : "تنبيه: سلة المحذوفات غير متاحة، الحذف نهائي لا رجعة فيه."))) go1(); });
      else go1();
    });
  });
};
modAction = function(cid, s, md, v, secs){
  if (!v) return;
  if (v === "rep"){ go("mreport", { courses: [cid], cmids: [md.id] }); return; }
  if (v === "grade"){ go("mgrade", { courseid: cid, cmid: md.id, instance: md.instance, name: md.name }); return; }
  if (v === "edit"){ editModule(cid, md); return; }
  var it = { id: md.id, name: md.name, modname: md.modname, sec: s };
  if (v === "move"){ chooseSection(secs, s, function(t){ runBulk(cid, [it], "move", t.name, t); }); return; }
  runBulk(cid, [it], v);
};

/* ---------- سلة المحذوفات والتراجع ---------- */
var CTXID = {};
function courseCtx(cid){
  if (CTXID[cid]) return Promise.resolve(CTXID[cid]);
  return MD.page("/course/view.php?id=" + cid).then(function(r){ var m = /context-(\d+)/.exec(r.text); if (!m) throw new Error("تعذّر تحديد سياق المقرر"); CTXID[cid] = m[1]; return m[1]; });
}
function binList(cid){
  return courseCtx(cid).then(function(ctx){ return MD.page("/admin/tool/recyclebin/index.php?contextid=" + ctx); }).then(function(r){
    var d = new DOMParser().parseFromString(r.text, "text/html"), out = [];
    if (!d.querySelector('a[href*="action=restore"]') && /errorbox|nopermissions/.test(r.text)) return null;
    d.querySelectorAll("tr").forEach(function(tr){ var a = tr.querySelector('a[href*="action=restore"]'); if (!a) return; var tds = tr.querySelectorAll("td"); out.push({ name: clean((tds[0] || tr).textContent), when: tds[1] ? clean(tds[1].textContent) : "", url: new URL(a.getAttribute("href"), MD.base() + "/admin/tool/recyclebin/").href }); });
    return out;
  });
}
function binStatus(cid){ return binList(cid).then(function(l){ return l !== null; }, function(){ return false; }); }
function undoToast(cids){
  var t = h("div", { class: "alert", style: "position:fixed;bottom:70px;left:12px;right:12px;z-index:97" }, "حُذف. ");
  t.appendChild(btn("تراجع", "pri", function(){ t.remove(); go("mbin", cids[0]); }));
  t.appendChild(btn("✕", "", function(){ t.remove(); }));
  document.body.appendChild(t); setTimeout(function(){ t.remove(); }, 20000);
}
SCREENS.mbin = function(cid){
  $("ttl").textContent = "سلة المحذوفات";
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  binList(cid).then(function(l){
    m.innerHTML = "";
    var c = h("div", { class: "card" }, '<h2>سلة المحذوفات</h2>');
    if (l === null){ c.appendChild(h("p", null, "سلة المحذوفات غير مفعّلة في هذا الموقع أو لا تملك صلاحيتها، فالحذف نهائي.")); m.appendChild(c); return; }
    c.appendChild(h("p", { class: "mut" }, "الأنشطة المحذوفة تبقى هنا مدة يحددها الموقع، ثم تُحذف نهائياً. حذف القسم نفسه لا يُسترجع، بل أنشطته فقط."));
    if (!l.length) c.appendChild(h("p", null, "السلة فارغة."));
    l.forEach(function(x){
      var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(x.name) + '</b><span class="mut">' + esc(x.when) + '</span></div>');
      it.appendChild(btn("استرجاع", "pri", function(){ busy(true, "يسترجع…"); NET.req({ url: x.url, noRetry: true }).then(function(){ busy(false); toast("استُرجع «" + x.name + "» إلى مكانه"); MD.clearCache(cid); SCREENS.mbin(cid); }, function(e){ busy(false); alert(e.message); }); }));
      c.appendChild(it);
    });
    m.appendChild(c);
  }, function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};

/* ---------- متابعة الواجبات للشعبة ---------- */
function stuContact(u){ var e = REG.data[u.id] || {}; var x = e.phone ? e : (REG.excel({ idn: u.idnumber, user: u.username, name: u.fullname }) || {}).s || {}; return { uid: u.id, name: u.fullname, first: e.first || splitName(u.fullname).first, last: e.last || splitName(u.fullname).last, id: e.idn || u.idnumber || x.id || "", phone: e.phone || x.phone || "" }; }
function atrackLoad(cid){
  return Promise.all([MD.courses(), MD.ws("mod_assign_get_assignments", { courseids: [cid] }), students(cid)]).then(function(r){
    var cname = (r[0].filter(function(c){ return c.id === cid; })[0] || {}).name || "";
    var asg = (((r[1].courses || [])[0] || {}).assignments || []).sort(function(a, b){ return (a.duedate || a.timemodified || 0) - (b.duedate || b.timemodified || 0); }), us = r[2];
    if (!asg.length) throw new Error("لا توجد واجبات في هذه الشعبة");
    var ids = asg.map(function(a){ return a.id; });
    return Promise.all([MD.ws("mod_assign_get_submissions", { assignmentids: ids }), MD.ws("mod_assign_get_grades", { assignmentids: ids }).catch(function(){ return { assignments: [] }; })]).then(function(x){
      var S = {}, G = {};
      (x[0].assignments || []).forEach(function(a){ (a.submissions || []).forEach(function(s){ S[a.assignmentid + ":" + s.userid] = s; }); });
      (x[1].assignments || []).forEach(function(a){ (a.grades || []).forEach(function(g){ if (+g.grade >= 0) G[a.assignmentid + ":" + g.userid] = +g.grade; }); });
      return { cname: cname, asg: asg.map(function(a){ return { id: a.id, cmid: a.cmid, name: a.name, duedate: a.duedate }; }), us: us.map(function(u){ return { id: u.id, fullname: u.fullname, idnumber: u.idnumber, username: u.username }; }), S: S2(S), G: G };
    });
  });
}
function S2(S){ var o = {}; Object.keys(S).forEach(function(k){ o[k] = { status: S[k].status }; }); return o; }
function atrackRender(cid, D){
    var m = $("main");
    m.innerHTML = "";
    function st(a, u){ var s = D.S[a.id + ":" + u.id], g = D.G[a.id + ":" + u.id]; if (g != null) return { k: "g", t: arNum(Math.round(g * 10) / 10) }; if (s && s.status === "submitted") return { k: "s", t: "سلّم" }; return { k: "n", t: "✗" }; }
    var hd = h("div", { class: "card" }, '<h2>' + esc(D.cname) + '</h2><div class="mut">' + arNum(D.asg.length) + ' واجبات • ' + arNum(D.us.length) + ' طالباً</div><div class="row" style="flex-wrap:wrap;font-size:13px;margin-top:6px"><span style="background:#dbeedf;padding:2px 8px;border-radius:8px">رقم = مصحَّح</span><span style="background:#fff3cd;padding:2px 8px;border-radius:8px">سلّم، بانتظار التصحيح</span><span style="background:#fde2e1;padding:2px 8px;border-radius:8px">✗ لم يسلّم</span></div>');
    m.appendChild(hd);
    var f = PREF.get("atF", "all"), chips = h("div", { class: "row", style: "flex-wrap:wrap" });
    [["all","الكل"],["miss","عليه واجبات ناقصة"],["none","لم يسلّم شيئاً"],["wait","له تسليمات بانتظار التصحيح"],["full","سلّم الكل"]].forEach(function(x){ var b = h("button", { class: "chip" + (f === x[0] ? " on" : "") }, x[1]); b.onclick = function(){ f = x[0]; PREF.set("atF", f); draw(); }; chips.appendChild(b); });
    hd.appendChild(chips);
    var tools = h("div", { class: "tools" }); hd.appendChild(tools);
    var wrap = h("div", { class: "card", style: "overflow:auto;padding:6px" }); m.appendChild(wrap);
    function view(){ return D.us.filter(function(u){ var l = D.asg.map(function(a){ return st(a, u).k; }), miss = l.filter(function(k){ return k === "n"; }).length;
      return f === "all" || (f === "miss" && miss) || (f === "none" && miss === l.length) || (f === "wait" && l.indexOf("s") > -1) || (f === "full" && !miss); }); }
    function draw(){
      chips.querySelectorAll(".chip").forEach(function(b, i){ b.classList.toggle("on", ["all","miss","none","wait","full"][i] === f); });
      var v = view(), col = { g: "#dbeedf", s: "#fff3cd", n: "#fde2e1" };
      var html = '<table class="tbl" style="border-collapse:collapse;font-size:13px;min-width:100%"><tr><th style="position:sticky;inset-inline-start:0;background:#fff;min-width:130px">الطالب (' + arNum(v.length) + ')</th>' +
        D.asg.map(function(a, i){ var n = D.us.filter(function(u){ return st(a, u).k !== "n"; }).length; return '<th data-a="' + i + '" style="min-width:80px;cursor:pointer;color:var(--pri)">' + esc(a.name) + '<div class="mut" style="font-weight:400">' + arNum(n) + '/' + arNum(D.us.length) + '</div></th>'; }).join("") + '<th>ناقص</th></tr>';
      v.forEach(function(u){ var miss = 0; html += '<tr><td style="position:sticky;inset-inline-start:0;background:#fff">' + esc(u.fullname) + '</td>' + D.asg.map(function(a){ var x = st(a, u); if (x.k === "n") miss++; return '<td style="text-align:center;background:' + col[x.k] + '">' + x.t + '</td>'; }).join("") + '<td style="text-align:center;font-weight:700;color:' + (miss ? "#b3261e" : "#1d6b3a") + '">' + arNum(miss) + '</td></tr>'; });
      wrap.innerHTML = html + '</table><p class="mut" style="font-size:12.5px">اضغط اسم واجب لفتح تصحيحه.</p>';
      wrap.querySelectorAll("th[data-a]").forEach(function(th){ th.onclick = function(){ var a = D.asg[+th.getAttribute("data-a")]; go("mgrade", { courseid: cid, cmid: a.cmid, instance: a.id, name: a.name }); }; });
    }
    tools.appendChild(btn("راسل من عليه نقص", "pri", function(){ var l = D.us.filter(function(u){ return D.asg.some(function(a){ return st(a, u).k === "n"; }); }); openMessages(l.map(function(u){ var c = stuContact(u); c.missing = D.asg.filter(function(a){ return st(a, u).k === "n"; }).map(function(a){ return a.name; }).join("، "); return c; }), "طلاب عليهم واجبات"); }));
    tools.appendChild(btn("Excel", "", function(){ var cols = ["الطالب"].concat(D.asg.map(function(a){ return a.name; }), ["ناقص"]); exportTable("xlsx", "متابعة الواجبات – " + D.cname, new Date().toLocaleDateString("ar"), cols, view().map(function(u, i){ var o = { __id: "a" + i, "الطالب": u.fullname }, miss = 0; D.asg.forEach(function(a){ var x = st(a, u); if (x.k === "n") miss++; o[a.name] = x.k === "g" ? x.t : x.k === "s" ? "سلّم" : "لم يسلّم"; }); o["ناقص"] = miss; return o; }), function(r){ return r["ناقص"] ? "red" : "green"; }, []); }));
    draw();
}
SCREENS.atrack = function(cid){
  $("ttl").textContent = "متابعة الواجبات";
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ جمع الواجبات والتسليمات…</p></div>';
  logView("core_course_view_course", { courseid: cid });
  atrackLoad(cid).then(function(D){ atrackRender(cid, D); }).catch(function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
PH.push(["{الواجبات الناقصة}", "missing"]);

/* ---------- شاشة التصحيح الجديدة: فرز، اقتراح لكل طالب في مكانه، حفظ الكل ---------- */
STEPX.gsave = function(s){
  return MD.ws("mod_assign_save_grade", { assignmentid: s.aid, userid: s.uid, grade: s.grade, attemptnumber: -1, addattempt: 0, workflowstate: "", applytoall: 1, plugindata: { assignfeedbackcomments_editor: { text: s.fb ? "<p>" + esc(s.fb).replace(/\n/g, "<br>") + "</p>" : "", format: 1 } } }, true).then(function(){ return "الدرجة " + arNum(s.grade); });
};
function subParts(sub){
  var text = "", files = [];
  ((sub && sub.plugins) || []).forEach(function(p){ (p.editorfields || []).forEach(function(e){ text += htmlText(e.text || "") + "\n"; }); (p.fileareas || []).forEach(function(fa){ (fa.files || []).forEach(function(f){ files.push(f); }); }); });
  return { text: clean(text), files: files };
}
function fileForAI(f){
  return Promise.resolve(null); /* خصوصية: لا تُرسل صور وملفات الطلاب للذكاء */
  var mime = mimeOf(f.filename, f.mimetype);
  if (!/^image\/|pdf/.test(mime) || (f.filesize || 0) > 6000000) return Promise.resolve(null);
  return NET.req({ url: tok(f.fileurl), binary: true }).then(function(r){ var b = r.b64 || r.base64 || r.data; if (!b) return null; return { inline_data: { mime_type: /pdf/.test(mime) ? "application/pdf" : mime, data: b } }; }, function(){ return null; });
}
SCREENS.mgrade = function(arg){
  $("ttl").textContent = "تصحيح: " + arg.name;
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  Promise.all([MD.ws("mod_assign_get_assignments", { courseids: [arg.courseid] }), students(arg.courseid)]).then(function(r){
    var a = (((r[0].courses || [])[0] || {}).assignments || []).filter(function(x){ return x.cmid === arg.cmid; })[0];
    if (!a) throw new Error("لم أجد الواجب");
    logView("mod_assign_view_grading_table", { assignid: a.id });
    return Promise.all([MD.ws("mod_assign_get_submissions", { assignmentids: [a.id] }), MD.ws("mod_assign_get_grades", { assignmentids: [a.id] }).catch(function(){ return { assignments: [] }; })]).then(function(s){
      return { a: a, users: r[1], subs: ((s[0].assignments || [])[0] || {}).submissions || [], grades: ((s[1].assignments || [])[0] || {}).grades || [] };
    });
  }).then(function(D){
    m.innerHTML = "";
    var intro = htmlText(D.a.intro || ""), maxg = D.a.grade > 0 ? D.a.grade : 10;
    var rows = D.users.map(function(u){
      var s = D.subs.filter(function(x){ return x.userid === u.id; })[0], g = D.grades.filter(function(x){ return x.userid === u.id; })[0];
      var gv = g && g.grade !== null && +g.grade >= 0 ? +g.grade : null;
      var sp = subParts(s);
      return { u: u, sub: s, done: !!(s && s.status === "submitted"), graded: gv != null, g0: gv, p: sp, el: null };
    });
    var head = h("div", { class: "card" }, '<b>' + esc(D.a.name) + '</b><div class="mut">الدرجة القصوى: ' + arNum(maxg) + ' • سلّم ' + arNum(rows.filter(function(x){ return x.done; }).length) + ' من ' + arNum(rows.length) + ' • مصحَّح ' + arNum(rows.filter(function(x){ return x.graded; }).length) + '</div>');
    m.appendChild(head);
    var f = PREF.get("gF", "done"), chips = h("div", { class: "row", style: "flex-wrap:wrap" });
    var FL = [["all","الكل"],["done","المسلّمون"],["wait","بانتظار التصحيح"],["graded","المصحَّحون"],["none","لم يسلّموا"]];
    FL.forEach(function(x){ var b = h("button", { class: "chip" }, x[1]); b.onclick = function(){ f = x[0]; PREF.set("gF", f); draw(); }; chips.appendChild(b); });
    head.appendChild(chips);
    var prog = h("div", { class: "mut", style: "min-height:1.2em" });
    var tools = h("div", { class: "tools" });
    var running = null;
    function runAll(mode, autoSave){
      if (running){ toast("الاقتراح جارٍ"); return; }
      var l = rows.filter(function(x){ return x.done && x.p.text && (autoSave ? !x.graded : true); });
      if (!l.length){ toast("لا توجد تسليمات مناسبة"); return; }
      if (autoSave && !confirm("سيقترح الذكاء الدرجات والملاحظات لـ " + arNum(l.length) + " تسليماً غير مصحَّح، ثم تُحفظ كلها في الموديل مباشرة دون مراجعة. متابعة؟")) return;
      var i = 0; running = { stop: false };
      var stopB = btn("إيقاف", "", function(){ running.stop = true; }); tools.appendChild(stopB);
      (function nx(){
        if (running.stop || i >= l.length){
          var n = i; running = null; stopB.remove();
          prog.textContent = "انتهى الاقتراح: " + arNum(n) + " من " + arNum(l.length) + "." + (autoSave ? "" : " راجع المظلّل ثم «احفظ الكل».");
          if (autoSave) saveDirty(true);
          return;
        }
        var x = l[i++]; prog.textContent = "يقترح لـ " + x.u.fullname + " (" + arNum(i) + " من " + arNum(l.length) + ")…";
        suggest(x, mode).then(nx, nx);
      })();
    }
    tools.appendChild(btn("اقترح الدرجات", "pri", function(){ runAll("grade"); }));
    tools.appendChild(btn("اقترح الملاحظات", "pri", function(){ runAll("fb"); }));
    tools.appendChild(btn("الاثنين معاً", "pri", function(){ runAll("both"); }));
    tools.appendChild(btn("اقترح واحفظ للكل مباشرة", "", function(){ runAll("both", true); }));
    function saveDirty(noAsk){
      var dirty = rows.filter(function(x){ return x.el && x.el.gi.value !== "" && (+x.el.gi.value !== x.g0 || x.el.fb.value !== (x.fb0 || "")); });
      if (!dirty.length){ toast("لا توجد تغييرات للحفظ"); return; }
      var bad = dirty.filter(function(x){ return +x.el.gi.value > maxg || +x.el.gi.value < 0; }); if (bad.length){ alert("درجة غير صحيحة لـ " + bad[0].u.fullname); return; }
      if (!noAsk && !confirm("حفظ " + arNum(dirty.length) + " درجة في الموديل؟")) return;
      TASK.start("حفظ درجات: " + D.a.name, dirty.map(function(x){ return { type: "gsave", label: x.u.fullname, spec: { aid: D.a.id, uid: x.u.id, grade: +x.el.gi.value, fb: x.el.fb.value } }; }), { done: function(o){ o.steps.forEach(function(s){ if (s.status !== "ok") return; var x = rows.filter(function(r){ return r.u.id === s.spec.uid; })[0]; if (x){ x.g0 = s.spec.grade; x.graded = true; x.fb0 = s.spec.fb; if (x.el){ x.el.gi.style.background = ""; x.el.tag.textContent = "مصحَّح ✓"; } } }); } });
    }
    tools.appendChild(btn("احفظ الكل", "acc", function(){ saveDirty(false); }));
    head.appendChild(tools); head.appendChild(prog);
    head.appendChild(h("p", { class: "mut", style: "font-size:12.5px" }, "يُرسل للذكاء الاصطناعي نص الواجب وإجابة الطالب نصاً فقط دون اسمه، ولا تُرسل الصور والملفات أبداً. الاقتراح يوضع في خانة الطالب نفسه مظلّلاً حتى تقبله أو تعدّله."));
    var list = h("div"); m.appendChild(list);
    function suggest(x, mode){
      mode = mode || x.mode || "both"; x.mode = mode;
      var el = card(x);
      el.st.textContent = "… يقيّم الذكاء الاصطناعي";
      return Promise.all(x.p.files.slice(0, 4).map(fileForAI)).then(function(fp){
        var parts = [{ text: "نص الواجب:\n" + intro + "\n\nإجابة طالب واحد (دون اسمه)" + (x.p.text ? ":\n" + x.p.text : " في الملفات المرفقة.") + "\n\nالدرجة القصوى " + maxg + ". قيّم هذه الإجابة وحدها بإنصاف وفق نص الواجب، واكتب ملاحظة قصيرة مشجعة ومفيدة للطالب. أخرج JSON: {\"grade\":رقم,\"feedback\":\"ملاحظة للطالب\",\"reason\":\"سبب مختصر للمعلم\"}" }].concat(fp.filter(Boolean));
        if (!x.p.text && parts.length === 1) throw new Error("التسليم صورة أو ملف، والذكاء يقرأ النصوص فقط. صحّحه يدوياً");
        return aiCall(parts, { temp: 0.2 });
      }).then(function(res){
        var gr = Math.max(0, Math.min(maxg, Math.round((+res.grade || 0) * 2) / 2));
        x.sugg = { g: gr, fb: clean(res.feedback || ""), why: clean(res.reason || "") };
        if (mode !== "fb"){ el.gi.value = gr; el.gi.style.background = "#fff3cd"; }
        if (mode !== "grade"){ el.fb.value = x.sugg.fb; el.fb.style.background = "#fff3cd"; }
        if (el.sb) el.sb.textContent = "أعد الاقتراح";
        el.st.innerHTML = (mode === "fb" ? 'ملاحظة مقترحة' : 'مقترح: <b>' + arNum(gr) + '</b>') + ' – ' + esc(x.sugg.why) + ' ';
        el.st.appendChild(btn("قبول", "pri", function(){ el.gi.style.background = "#e8f4ec"; el.st.textContent = "قُبل الاقتراح (لم يُحفظ بعد)"; }));
        el.st.appendChild(btn("رفض", "", function(){ el.gi.value = x.g0 != null ? x.g0 : ""; el.fb.value = x.fb0 || ""; el.gi.style.background = ""; el.st.textContent = "رُفض الاقتراح"; x.sugg = null; }));
      }, function(e){ el.st.textContent = "✗ " + e.message; });
    }
    function card(x){
      if (x.el) return x.el;
      var c = h("div", { class: "q" });
      var tag = h("span", { class: "tag" }, x.graded ? "مصحَّح ✓" : x.done ? "سلّم" : "لم يسلّم");
      var t = h("div", { class: "qt" }, esc(x.u.fullname) + " "); t.appendChild(tag); c.appendChild(t);
      if (x.p.text) c.appendChild(h("div", { class: "out", style: "font-size:14px;background:#fff;padding:6px;border-radius:8px;white-space:pre-wrap" }, esc(x.p.text)));
      x.p.files.forEach(function(fl){ var fb = h("button", { class: "cp", style: "margin:4px" }, "📎 " + esc(fl.filename)); fb.onclick = function(){ LIB.fromMoodle(Object.assign({}, fl, { mimetype: mimeOf(fl.filename, fl.mimetype) }), { course: "تسليمات", section: D.a.name, view: true }); }; c.appendChild(fb); });
      var gi = h("input", { type: "number", step: "0.5", min: "0", max: String(maxg), value: x.g0 != null ? x.g0 : "", style: "width:90px;border:1px solid var(--line);border-radius:8px;padding:6px" });
      var fb2 = h("textarea", { rows: "2", placeholder: "ملاحظة للطالب", style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:6px;margin-top:6px" });
      var row = h("div", { class: "row", style: "margin-top:6px;flex-wrap:wrap" }, '<span>الدرجة من ' + arNum(maxg) + '</span>'); row.appendChild(gi);
      var sb = null; if (x.done && x.p.text){ sb = btn("اقترح", "", function(){ suggest(x); }); row.appendChild(sb); }
      row.appendChild(btn("حفظ", "pri", function(){
        if (gi.value === ""){ toast("اكتب الدرجة"); return; }
        busy(true, "يحفظ الدرجة…");
        STEPX.gsave({ aid: D.a.id, uid: x.u.id, grade: +gi.value, fb: fb2.value }).then(function(){ busy(false); x.g0 = +gi.value; x.fb0 = fb2.value; x.graded = true; tag.textContent = "مصحَّح ✓"; gi.style.background = ""; toast("حُفظت درجة " + x.u.fullname); }, function(e){ busy(false); alert(e.message); });
      }));
      var st = h("div", { class: "mut", style: "font-size:13px;margin-top:4px" });
      c.appendChild(row); c.appendChild(fb2); c.appendChild(st);
      x.el = { c: c, gi: gi, fb: fb2, st: st, tag: tag, sb: sb };
      return x.el;
    }
    function draw(){
      chips.querySelectorAll(".chip").forEach(function(b, i){ b.classList.toggle("on", FL[i][0] === f); });
      list.innerHTML = "";
      var v = rows.filter(function(x){ return f === "all" || (f === "done" && x.done) || (f === "wait" && x.done && !x.graded) || (f === "graded" && x.graded) || (f === "none" && !x.done); });
      list.appendChild(h("div", { class: "mut", style: "margin:4px" }, arNum(v.length) + " طالباً"));
      v.forEach(function(x){ list.appendChild(card(x).c); });
    }
    draw();
  }).catch(function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};

/* ---------- المنتديات: متابعة الردود، والقراءة والرد داخل التطبيق ---------- */
var FSEEN = DB.get("fseen", {});
function forumsLoad(cid){
  return MD.ws("mod_forum_get_forums_by_courses", { courseids: [cid] }).then(function(fs){
    fs = fs.filter(function(f){ return f.type !== "news"; });
    return Promise.all(fs.map(function(f){ return MD.ws("mod_forum_get_forum_discussions", { forumid: f.id, sortorder: 1, perpage: 50 }).then(function(d){ return { id: f.id, cmid: f.cmid, name: f.name, type: f.type, ds: (d.discussions || []).map(function(x){ return { discussion: x.discussion, name: x.name, userfullname: x.userfullname, numreplies: x.numreplies, timemodified: x.timemodified }; }) }; }, function(){ return { id: f.id, cmid: f.cmid, name: f.name, type: f.type, ds: [] }; }); }));
  });
}
function forumsRender(cid, fs){
    var m = $("main");
    m.innerHTML = "";
    if (!fs.length){ m.appendChild(h("div", { class: "card" }, "لا توجد منتديات نقاش في هذه الشعبة.")); return; }
    var tot = 0;
    fs.forEach(function(f){
      var c = h("div", { class: "card" }), newN = 0;
      f.ds.forEach(function(d){ if (d.timemodified > (FSEEN[d.discussion] || 0)) newN++; });
      tot += newN;
      c.innerHTML = '<h3>' + esc(f.name) + (newN ? ' <span class="tag" style="background:#c9862b;color:#fff">' + arNum(newN) + ' جديد</span>' : '') + '</h3>';
      var t = h("div", { class: "tools" });
      t.appendChild(btn("أضف موضوعاً", "", function(){ openTopics(cid, { name: f.name }); }));
      t.appendChild(btn("افتح في الموديل", "", function(){ logView("mod_forum_view_forum", { forumid: f.id }); openInApp(MD.base() + "/mod/forum/view.php?id=" + f.cmid); }));
      c.appendChild(t);
      if (!f.ds.length) c.appendChild(h("p", { class: "mut" }, "لا مواضيع بعد."));
      f.ds.forEach(function(d){
        var isNew = d.timemodified > (FSEEN[d.discussion] || 0);
        var it = h("button", { class: "list-item", style: "width:100%;text-align:start" + (isNew ? ";border-inline-start:4px solid #c9862b" : "") }, '<div class="grow"><b>' + esc(d.name) + '</b><span class="mut">' + esc(d.userfullname || "") + ' • ' + arNum(d.numreplies || 0) + ' رد • آخر نشاط ' + ago(d.timemodified * 1000) + (isNew ? ' • <b style="color:#c9862b">جديد</b>' : '') + '</span></div>');
        it.onclick = function(){ logView("mod_forum_view_forum", { forumid: f.id }); go("mdisc", { cid: cid, did: d.discussion, name: d.name, fname: f.name }); };
        c.appendChild(it);
      });
      m.appendChild(c);
    });
    if (tot) m.insertBefore(h("div", { class: "alert" }, arNum(tot) + " نقاشاً فيه نشاط جديد منذ آخر مرة."), m.firstChild);
}
SCREENS.mforums = function(cid){
  $("ttl").textContent = "المنتديات";
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  logView("core_course_view_course", { courseid: cid });
  forumsLoad(cid).then(function(fs){ forumsRender(cid, fs); }).catch(function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
SCREENS.mdisc = function(a){
  $("ttl").textContent = a.name;
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  logView("mod_forum_view_discussion", { discussionid: a.did });
  MD.ws("mod_forum_get_discussion_posts", { discussionid: a.did, sortby: "created", sortdirection: "ASC" }).then(function(r){
    FSEEN[a.did] = Math.floor(Date.now() / 1000); DB.set("fseen", FSEEN);
    var posts = r.posts || [], depth = {};
    m.innerHTML = "";
    m.appendChild(h("div", { class: "mut", style: "margin:4px" }, esc(a.fname) + " • " + arNum(posts.length) + " مشاركة"));
    var byParent = {}; posts.forEach(function(p){ (byParent[p.parentid || 0] = byParent[p.parentid || 0] || []).push(p); });
    function add(p, dp){
      var mine = p.author && p.author.id === MD.st().userid;
      var c = h("div", { class: "q", style: "margin-inline-start:" + Math.min(dp, 3) * 16 + "px;" + (mine ? "background:#eef0ff" : "") });
      c.innerHTML = '<div class="qt">' + esc((p.author && p.author.fullname) || "") + ' <span class="mut" style="font-weight:400">' + esc(new Date(p.timecreated * 1000).toLocaleString("ar")) + '</span></div><div style="line-height:1.8">' + htmlSafe(p.message || "") + '</div>';
      var rb = btn("رد", "", function(){
        if (c.querySelector("textarea")) return;
        var ta = h("textarea", { rows: "3", style: "width:100%", placeholder: "اكتب ردك على " + ((p.author && p.author.fullname) || "") }); c.appendChild(ta);
        var t = h("div", { class: "tools" });
        t.appendChild(btn("أرسل الرد", "pri", function(){ if (!ta.value.trim()) return; busy(true, "يرسل الرد…"); MD.ws("mod_forum_add_discussion_post", { postid: p.id, subject: "رد: " + (a.name || ""), message: esc(ta.value).replace(/\n/g, "<br>") }, true).then(function(){ busy(false); toast("أُرسل الرد"); SCREENS.mdisc(a); }, function(e){ busy(false); alert(e.message); }); }));
        t.appendChild(btn("اقترح رداً بالذكاء", "", function(){ busy(true, "يكتب اقتراحاً…"); aiCall([{ text: "موضوع نقاش: " + a.name + "\nمشاركة طالب (دون اسمه): " + htmlText(p.message || "") + "\nاكتب رد معلم قصيراً مشجعاً يصحّح الخطأ إن وُجد ويحفّز على التفكير، بالعربية الفصحى البسيطة. أخرج JSON: {\"text\":\"الرد\"}" }], { temp: 0.6 }).then(function(r){ busy(false); ta.value = clean(r.text || ""); }, function(e){ busy(false); alert(e.message); }); }));
        c.appendChild(t); ta.focus();
      });
      c.appendChild(rb); m.appendChild(c);
      (byParent[p.id] || []).forEach(function(ch){ add(ch, dp + 1); });
    }
    (byParent[0] || []).forEach(function(p){ add(p, 0); });
  }).catch(function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
function htmlSafe(html){ var d = new DOMParser().parseFromString(html, "text/html"); d.querySelectorAll("script,style,iframe,object").forEach(function(x){ x.remove(); }); d.querySelectorAll("*").forEach(function(x){ Array.prototype.slice.call(x.attributes).forEach(function(at){ if (/^on/i.test(at.name)) x.removeAttribute(at.name); }); }); d.querySelectorAll("img").forEach(function(i){ var s = i.getAttribute("src") || ""; if (/pluginfile\.php/.test(s) && !/token=/.test(s)) i.setAttribute("src", tok(s.replace("/pluginfile.php", "/webservice/pluginfile.php"))); i.style.maxWidth = "100%"; }); return d.body.innerHTML; }

/* نسخ منتدى بمواضيعه إلى شعب أخرى */
STEPX.forumcopy = function(spec, step){
  return BIG.get("job_" + spec.jobId).then(function(job){
    if (!job) throw new Error("بيانات العملية غير موجودة");
    return MD.contents(spec.cid, true).then(function(secs){
      var f = null; secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === "forum" && normAr(m.name) === normAr(job.name)) f = m; }); });
      if (!f && !step.created){ return STEPX.forumnew(spec, step).then(function(n){ return n; }); }
      if (!f) return STEPX.forumnew(spec, step);
      return MD.ws("mod_forum_get_forum_discussions", { forumid: f.instance, perpage: 100 }).then(function(d){
        var have = (d.discussions || []).map(function(x){ return normAr(x.name); });
        var seen = {}, miss = job.topics.filter(function(t){ var k = normAr(t.subject); if (have.indexOf(k) > -1 || seen[k]) return false; seen[k] = 1; return true; });
        if (!miss.length) return "المنتدى موجود ومواضيعه كاملة";
        return addTopics(spec.cid, job.name, miss, step).then(function(n){ return "أُضيف " + n + " إلى المنتدى الموجود"; });
      });
    });
  });
};
function copyForum(cid, md, sec){
  busy(true, "يقرأ المنتدى ومواضيعك…");
  MD.ws("mod_forum_get_forums_by_courses", { courseids: [cid] }).then(function(fs){
    var f = fs.filter(function(x){ return x.cmid === md.id; })[0]; if (!f) throw new Error("لم أجد المنتدى");
    return MD.ws("mod_forum_get_forum_discussions", { forumid: f.id, sortorder: 2, perpage: 100 }).then(function(d){
      var me = MD.st().userid;
      var tps = (d.discussions || []).filter(function(x){ return x.userid === me; }).map(function(x){ return { subject: x.name, message: htmlText(x.message || "") }; });
      return { f: f, tps: tps };
    });
  }).then(function(r){
    return MD.courses().then(function(cs){
      busy(false);
      var body = h("div", null, '<p>المنتدى: <b>' + esc(md.name) + '</b> • النوع: ' + esc((FORUM_TYPES.filter(function(x){ return x[0] === r.f.type; })[0] || [r.f.type, r.f.type])[1]) + '<br>المواضيع التي كتبتها: ' + arNum(r.tps.length) + ' (ردود الطلاب لا تُنسخ)<br>الأسبوع: «' + esc(sec ? sec.name : "") + '» في كل شعبة. إن وُجد المنتدى هناك تُضاف المواضيع الناقصة فقط.</p>');
      var cp = coursePicker(cs.filter(function(c){ return c.id !== cid; }), []); body.appendChild(cp);
      modal("انسخ المنتدى إلى شعب أخرى", body, [{ t: "انسخ", pri: true, fn: function(){
        var ids = cp.chosen(); if (!ids.length){ toast("اختر شعبة"); return false; }
        var job = { id: uid(), name: md.name, ftype: r.f.type, intro: htmlText(r.f.intro || ""), topics: r.tps, sectionName: sec ? sec.name : null, section: sec ? sec.section : 1, visible: 1 };
        BIG.set("job_" + job.id, job).then(function(){ TASK.start("نسخ منتدى: " + md.name, ids.map(function(c){ return { type: "forumcopy", label: (cs.filter(function(x){ return x.id === c; })[0] || {}).name, spec: { jobId: job.id, cid: c } }; }), { done: function(){ MD.clearCache(); } }); });
      } }, { t: "إلغاء" }]);
    });
  }).catch(function(e){ busy(false); alert(e.message); });
}

/* ---------- أزرار في شاشة الشعبة + القفل + الفتح داخل التطبيق ---------- */
(function(){
  var _cs = cacheStrip;
  cacheStrip = function(hd, cid){
    logView("core_course_view_course", { courseid: cid });
    var t = h("div", { class: "tools" });
    t.appendChild(btn("متابعة الواجبات", "pri", function(){ go("atrack", cid); }));
    t.appendChild(btn("المنتديات", "pri", function(){ go("mforums", cid); }));
    t.appendChild(btn("سلة المحذوفات", "", function(){ go("mbin", cid); }));
    t.appendChild(btn("افتح الشعبة في الموديل", "", function(){ openInApp(MD.base() + "/course/view.php?id=" + cid); }));
    hd.appendChild(t);
    _cs(hd, cid);
  };
  var _mx = modExtras;
  modExtras = function(md, c, s, bd){
    _mx(md, c, s, bd);
    var tools = bd.lastChild && bd.lastChild.classList && bd.lastChild.classList.contains("row") ? bd.lastChild : null;
    if (!tools){ tools = h("div", { class: "row", style: "margin:-4px 0 8px;margin-inline-start:30px;font-size:13.5px;flex-wrap:wrap" }); bd.appendChild(tools); }
    if (LOCKS[md.id]) tools.insertBefore(h("span", { class: "tag", style: "background:#fde2e1;color:#b3261e" }, "🔒 مقفل من الإدارة"), tools.firstChild);
    if (md.modname === "forum"){
      tools.appendChild(btn("الردود", "", function(){ go("mforums", c.id); }));
      tools.appendChild(btn("انسخ إلى شعب أخرى", "", function(){ copyForum(c.id, md, s); }));
    }
    if (md.modname === "assign") tools.appendChild(btn("التسليمات", "", function(){ go("mgrade", { courseid: c.id, cmid: md.id, instance: md.instance, name: md.name }); }));
  };
})();

/* ---------- الجوالات: رقمان للطالب، والإرسال لكليهما ---------- */
function phoneComplete(x){ return /^0?5\d{8}$/.test(x) || /^00?(?:970|972)5\d{8}$/.test(x); }
function splitPhones(p){
  var groups = String(p || "").split(/[^0-9٠-٩+]+/).map(digits).filter(Boolean), out = [], cur = "";
  groups.forEach(function(g){
    if (phoneComplete(cur)){ out.push(cur); cur = ""; }   /* الرقم اكتمل: لا تلصق به ما بعده (مثل صفر الرقم الثاني) */
    cur += g;
    if (phoneComplete(cur)){ out.push(cur); cur = ""; }
  });
  if (cur){ if (phoneComplete(cur) || cur.length >= 9) out.push(cur); else if (out.length && cur.length < 7 && !phoneComplete(out[out.length - 1])) out[out.length - 1] += cur; }
  out = out.map(function(x){ return /^5\d{8}$/.test(x) ? "0" + x : x; });
  return out.filter(function(x, i){ return x.length >= 9 && !/^0+$/.test(x) && out.indexOf(x) === i; });
}
(function(){
  var _gm = guessMap;
  guessMap = function(cols){ var m = _gm(cols); cols.forEach(function(c){ if (c !== m.phone && !m.phone2 && /(هاتف|جوال|موبايل|تواصل|phone|mobile|تلفون)/i.test(normAr(c))) m.phone2 = c; }); return m; };
  var _si = stuInfo;
  stuInfo = function(cls, r){ var s = _si(cls, r), m = cls.map || {}; if (m.phone2 && r[m.phone2]) s.phone = [s.phone, r[m.phone2]].filter(Boolean).join(" / "); s.phones = splitPhones(s.phone); return s; };
  /* الإرسال: لكل رقم رسالة */
  var _as = autoSms, _ss = stepSend;
  function expand(sel){ var out = []; sel.forEach(function(s){ var ps = splitPhones(s.phone); if (!ps.length) ps = [s.phone]; ps.forEach(function(p, i){ out.push(Object.assign({}, s, { phone: p, name: (s.name || s.first || "") + (ps.length > 1 ? " (رقم " + arNum(i + 1) + ")" : "") })); }); }); return out; }
  autoSms = function(sel, msgOf){
    var ex = expand(sel);
    if (!(window.MTA && MTA.sendSms)) return _as(ex, msgOf);
    NET.call("smsPermission", []).then(function(ok){
      if (ok && ok.granted) return _as(ex, msgOf);
      var b = h("div", null, '<p>أندرويد يمنع إذن الرسائل عن التطبيقات المثبّتة من خارج المتجر. لفكّه مرة واحدة:</p><ol><li>اضغط «افتح إعدادات التطبيق».</li><li>اضغط ⋮ أعلى الشاشة ← «السماح بالإعدادات المقيّدة» وأكّد.</li><li>الأذونات ← الرسائل القصيرة ← سماح.</li><li>ارجع واضغط «إرسال» من جديد.</li></ol>');
      modal("إذن الرسائل", b, [{ t: "افتح إعدادات التطبيق", pri: true, fn: function(){ if (MTA.openAppSettings) MTA.openAppSettings(); } }, { t: "أرسل واحدة واحدة الآن", fn: function(){ _ss(ex, msgOf, "sms"); } }, { t: "إغلاق" }]);
    });
  };
  stepSend = function(sel, msgOf, kind){ return _ss(expand(sel), msgOf, kind); };
})();
/* سجل الطلاب: الرقم الثاني من الموديل، وكشف الجوالات */
(function(){
  var _ff = REG.fromForm;
  REG.fromForm = function(uid, cid, f){ _ff(uid, cid, f); var e = REG.data[uid]; if (f.phone2) e.mphone2 = f.phone2; e.phones = allPhones(e); REG.save(); };
  var _ui = STEPX.uinfo;
  STEPX.uinfo = function(s){ return editForm(s.uid, s.cid).then(function(F){ var p2 = MD.getF(F, "phone2"); return _ui(s).then(function(r){ if (p2){ var e = REG.data[s.uid]; e.mphone2 = p2; e.phones = allPhones(e); REG.save(); } return r; }); }); };
  var _mg = REG.merge;
  REG.merge = function(u, cid, cname){ var e = _mg(u, cid, cname); if (u.phone2) e.mphone2 = u.phone2; e.phones = allPhones(e); if (!e.phone && e.phones.length) e.phone = e.phones.join(" / "); return e; };
})();
function allPhones(e){ var l = []; [e.phone, e.mphone, e.mphone2].forEach(function(p){ splitPhones(p).forEach(function(x){ var k = localPhone(x); if (l.map(localPhone).indexOf(k) < 0) l.push(x); }); }); return l; }
function phonesSheet(){
  var all = Object.keys(REG.data).map(function(k){ return REG.data[k]; });
  all.forEach(function(e){ var x = REG.excel(e); if (x && x.s.phone){ e.phone = x.s.phone; } e.phones = allPhones(e); });
  REG.save();
  var rows = all.sort(function(a, b){ return String(a.name).localeCompare(String(b.name), "ar"); }).map(function(e, i){ var src = []; if (e.mphone || e.mphone2) src.push("الموديل"); if (e.exCls) src.push("كشف: " + e.exCls); return { __id: "p" + i, "الاسم": e.name, "الشعبة": Object.keys(e.courses).map(function(k){ return e.courses[k]; }).join("، "), "الهوية": e.idn || e.idnX || "", "الجوال ١": e.phones[0] || "", "الجوال ٢": e.phones[1] || "", "المصدر": src.join(" + ") }; });
  var none = rows.filter(function(r){ return !r["الجوال ١"]; }).length;
  exportTable("xlsx", "كشف جوالات الطلبة", "بلا رقم: " + none + " من " + rows.length, ["الاسم","الشعبة","الهوية","الجوال ١","الجوال ٢","المصدر"], rows, function(r){ return r["الجوال ١"] ? "" : "red"; }, []);
}
(function(){
  var _r = SCREENS.registry;
  SCREENS.registry = function(){
    _r();
    setTimeout(function(){
      var t = $("main").querySelector(".card .tools"); if (!t) return;
      t.appendChild(btn("كشف الجوالات", "pri", function(){
        var lack = Object.keys(REG.data).map(function(k){ return REG.data[k]; }).filter(function(e){ return !e.formAt; });
        if (lack.length && confirm("لم تُجلب بيانات " + arNum(lack.length) + " طالباً من ملفاتهم في الموديل بعد (ومنها الجوال). أجلبها الآن قبل إعداد الكشف؟")) fetchUserInfo(lack, phonesSheet); else phonesSheet();
      }));
    }, 300);
  };
})();

/* ---------- شاشة الموديل: إعدادات الرفع ---------- */
(function(){
  var _m = SCREENS.moodle;
  SCREENS.moodle = function(){ _m(); if (MD.logged()) $("main").appendChild(upSetCard()); };
})();
