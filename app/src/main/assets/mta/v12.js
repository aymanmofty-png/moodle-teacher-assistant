/* ===== الإصدار ١٢ ===== */

/* ---------- ١. كلمة المرور عبر أداة «تغيير كلمة مرور الطالب» في موقعكم ---------- */
function pwdViaTool(uid, cid, pass){
  return MD.page("/user/view.php?id=" + uid + "&course=" + cid).then(function(r){
    var d = new DOMParser().parseFromString(r.text, "text/html");
    var a = Array.prototype.filter.call(d.querySelectorAll("a"), function(x){ return /تغيير كلمة مرور|change.*password/i.test(x.textContent); })[0];
    if (!a) throw { notool: true };
    var url = new URL(a.getAttribute("href"), MD.base() + "/user/").href;
    return NET.req({ url: url });
  }).then(function(r){
    var user = "", dq = new DOMParser().parseFromString(r.text, "text/html");
    var lb = Array.prototype.filter.call(dq.querySelectorAll("label, .col-form-label, dt, th, span, div"), function(x){ return /^\s*اسم المستخدم\s*$/.test(x.textContent); })[0];
    if (lb){ var grp = lb.closest(".fitem, .form-group, tr, dl, .row") || lb.parentNode; var st = grp && grp.querySelector(".form-control-static, dd, td, [data-fieldtype=static] .felement"); var tx = clean(((st || grp).textContent || "").replace("اسم المستخدم", "")); var mm = /([A-Za-z0-9._@-]{2,})/.exec(tx); if (mm) user = mm[1]; }
    if (!user){ var m = /اسم المستخدم[\s\S]{0,3000}?>\s*([A-Za-z0-9._@-]{3,})\s*</.exec(r.text); if (m) user = m[1]; }
    var F = MD.harvest(r, function(f){ return f.querySelectorAll('input[type="password"]').length > 0; });
    Array.prototype.forEach.call(F.form.querySelectorAll('input[type="password"]'), function(el){ if (el.name) MD.setF(F, el.name, pass); });
    var sb = F.form.querySelector('input[type="submit"][name]:not([name="cancel"]), button[type="submit"][name]:not([name="cancel"])');
    return MD.submit(F, sb ? sb.name : null).then(function(res){
      var dd = new DOMParser().parseFromString(res.text, "text/html");
      if (dd.querySelector('input[type="password"]')){ var er = Array.prototype.map.call(dd.querySelectorAll(".invalid-feedback, .error, .alert-danger"), function(e){ return clean(e.textContent); }).filter(Boolean).join(" | "); throw new Error("رفض الموقع الكلمة" + (er ? ": " + er : "")); }
      return { user: user };
    });
  });
}
function pwDone(uid, cid, pass, user){
  var e = REG.data[uid] || (REG.data[uid] = { uid: uid, courses: {}, grades: {}, missing: {}, lca: {} });
  if (user){ e.user = user; e.userGuess = false; }
  e.pwAt = Date.now(); e.pwN = (e.pwN || 0) + 1; e.pwCid = cid; REG.save();
  var n = PASS_NAMES[uid] || {};
  PWLOG.add({ uid: uid, cid: cid, name: n.name || e.name || "", first: n.first || e.first || "", last: n.last || e.last || "", idn: e.idn || n.id || "", user: user || e.user || "", pass: pass, at: Date.now() });
  PENDING_CREDS = PENDING_CREDS.filter(function(x){ return x.uid !== uid; }); PENDING_CREDS.push({ uid: uid, pass: pass });
  clearInterval(PEND_T); PEND_T = setInterval(function(){
    if (TASK.cur && TASK.cur.state === "run") return;
    clearInterval(PEND_T); var l = PENDING_CREDS; PENDING_CREDS = []; if (!l.length) return;
    if (!confirm("تغيّرت " + arNum(l.length) + " كلمة مرور. هل ترسل لأولياء الأمور بيانات الدخول الجديدة؟")) return;
    openCreds(l.map(function(x){ var e2 = REG.data[x.uid] || {}, n2 = PASS_NAMES[x.uid] || {}; return { uid: x.uid, name: n2.name || e2.name, first: n2.first || e2.first, last: n2.last || e2.last, id: e2.idn || n2.id || "", phone: (PHONEDIR.find({ uid: x.uid, id: e2.idn, user: e2.user, name: e2.name || n2.name }).join(" / ")) || n2.phone || "", user: e2.user || "", pass: x.pass }; }));
  }, 900);
}
(function(){
  var _old = STEPX.pwd;
  STEPX.pwd = function(s, step){
    var e = REG.data[s.uid] || {};
    var cids = [e.pwCid, s.cid].concat(Object.keys(e.courses || {}).map(Number)).filter(function(x, i, a){ return x && a.indexOf(x) === i; });
    var i = 0, notool = 0, lastErr = null;
    function next(){
      if (i >= cids.length){
        if (notool === cids.length) return _old(s, step).catch(function(er){ throw new Error("لا تظهر أداة «تغيير كلمة مرور الطالب» لهذا الطالب في شعبك (هي لطلاب شعبتك التي تربيها). " + er.message); });
        throw lastErr || new Error("تعذّر تغيير الكلمة");
      }
      var cid = cids[i++];
      var adj = "";
      function attempt(){ return pwdViaTool(s.uid, cid, s.pass).then(function(r){ pwDone(s.uid, cid, s.pass, r.user); return "تغيّرت" + (r.user ? " • اسم المستخدم " + r.user : "") + adj; }, function(er){
        if (er && er.notool){ notool++; return next(); }
        lastErr = er;
        if (/رفض الموقع/.test(er.message)){
          if (!s._fix && /(\d+)\s*(characters|حرف|خان|أحرف)|at least|على الأقل|upper|lower|digit|special|رمز|كبير|صغير|رقم/i.test(er.message)){ s._fix = 1; var p0 = s.pass; if (s.pass.length < 8){ s.pass += "1"; PREF.set("pwMin", 8); } if (!/[^A-Za-z0-9]/.test(s.pass)) s.pass += "@"; if (!/[A-Z]/.test(s.pass)) s.pass = "A" + s.pass; if (!/[a-z]/.test(s.pass)) s.pass += "a"; if (!/\d/.test(s.pass)) s.pass += "1"; if (s.pass !== p0){ adj = " (عُدّلت إلى " + s.pass + " لتوافق شروط الموقع)"; return attempt(); } }
          throw er;
        }
        return next(); }); }
      return attempt();
    }
    return next();
  };
})();

/* ---------- ٢. بيانات الطالب من صفحة ملفه (الهوية الوطنية، الميلاد، الشعبة) ---------- */
function readProfile(uid, cid){
  return MD.page("/user/view.php?id=" + uid + "&course=" + cid).then(function(r){
    var d = new DOMParser().parseFromString(r.text, "text/html"), o = {};
    d.querySelectorAll("dl").forEach(function(dl){ var dts = dl.querySelectorAll("dt"); dts.forEach(function(dt){ var dd = dt.nextElementSibling; if (dd) o[clean(dt.textContent)] = clean(dd.textContent); }); });
    d.querySelectorAll("li.contentnode").forEach(function(li){ var k = li.querySelector("dt"), v = li.querySelector("dd"); if (k && v) o[clean(k.textContent)] = clean(v.textContent); });
    var tool = Array.prototype.some.call(d.querySelectorAll("a"), function(x){ return /تغيير كلمة مرور/.test(x.textContent); });
    return { f: o, tool: tool };
  });
}
(function(){
  var _ui = STEPX.uinfo;
  STEPX.uinfo = function(s){
    var e = REG.data[s.uid] || {};
    var cids = [s.cid].concat(Object.keys(e.courses || {}).map(Number)).filter(function(x, i, a){ return x && a.indexOf(x) === i; });
    return readProfile(s.uid, cids[0]).then(function(p){
      var f = p.f, g = function(re){ var k = Object.keys(f).filter(function(x){ return re.test(x); })[0]; return k ? f[k] : ""; };
      var nid = digits(g(/National ID|رقم الهوية|الهوية الوطنية/i)), sid = g(/Student Id|رقم الطالب/i), birth = g(/Date of birth|تاريخ الميلاد/i), sec = g(/Section Name|الشعبة/i), mail = g(/البريد|email/i);
      if (!nid && !sid && !birth) throw new Error("no-profile");
      e = REG.data[s.uid] || (REG.data[s.uid] = { uid: s.uid, courses: {}, grades: {}, missing: {}, lca: {} });
      if (nid){ e.idn = nid; if (!e.user){ e.user = nid; e.userGuess = true; } }
      if (sid) e.sid = sid; if (birth) e.birth = birth; if (sec) e.section = sec; if (mail) e.email = mail;
      if (p.tool){ e.pwCid = cids[0]; }
      e.formAt = Date.now(); REG.save(); PHONEDIR.reset();
      return (nid ? "هوية " + nid : "") + (birth ? " • ميلاد " + birth : "") + (p.tool ? " • 🔑" : "");
    }).catch(function(){ return _ui(s); });
  };
})();

/* ---------- ٣. الامتحانات الشهرية: أتمّ / بدأ / لم يحاول، وأتمّ بعضها ---------- */
function examType(name, sec){ var m = /الشهر\s+(الأول|الثاني|الثالث|الرابع|الخامس)/.exec(name + " " + sec); if (m) return "اختبارات الشهر " + m[1]; if (/قصير/.test(name)) return "اختبارات قصيرة"; return sec || "اختبارات أخرى"; }
function examData3(cids, prog){
  return MD.courses().then(function(cs){
    cs = cs.filter(function(c){ return !cids || cids.indexOf(c.id) > -1 || EXAM_RE.test(c.name || ""); });
    return Promise.all(cs.map(function(c){
      var isExamCourse = EXAM_RE.test(c.name || "");
      return MD.contents(c.id).then(function(secs){
        var qz = []; secs.forEach(function(s){ if (!isExamCourse && !EXAM_RE.test(s.name || "")) return; (s.modules || []).forEach(function(m){ if (m.modname === "quiz") qz.push({ cmid: m.id, inst: m.instance, name: m.name, sec: s.name, visible: m.visible, cid: c.id, type: examType(m.name, s.name) }); }); });
        if (!qz.length) return null;
        return students(c.id).then(function(us){ return { c: { id: c.id, name: c.name, exam: isExamCourse }, qz: qz, users: us.map(function(u){ return { id: u.id, fullname: u.fullname, idnumber: u.idnumber, username: u.username }; }) }; });
      }).catch(function(){ return null; });
    }));
  }).then(function(list){
    list = list.filter(Boolean);
    var st = {}, jobs = [], method = "attempts";
    return Promise.all(list.map(function(x){
      return MD.ws("gradereport_user_get_grade_items", { courseid: x.c.id }).then(function(r){
        (r.usergrades || []).forEach(function(u){ (u.gradeitems || []).forEach(function(it){ if (it.itemmodule === "quiz" && it.graderaw != null) st[it.iteminstance + ":" + u.userid] = "done"; }); });
      }, function(){});
    })).then(function(){
      list.forEach(function(x){ x.qz.forEach(function(q){ x.users.forEach(function(u){ if (!st[q.inst + ":" + u.id]) jobs.push([q, u]); }); }); });
      var i = 0, denied = 0;
      function w(){ if (i >= jobs.length || denied > 5) return Promise.resolve(); var j = jobs[i++]; if (prog) prog(i, jobs.length);
        return MD.ws("mod_quiz_get_user_attempts", { quizid: j[0].inst, userid: j[1].id, status: "all", includepreviews: false }).then(function(r){
          var at = r.attempts || []; if (at.some(function(a){ return a.state === "finished"; })) st[j[0].inst + ":" + j[1].id] = "done"; else if (at.length) st[j[0].inst + ":" + j[1].id] = "started";
        }, function(e){ if (/صلاحي|permission|nopermission|required/i.test(e.message)) denied++; }).then(w); }
      return Promise.all([w(), w(), w(), w()]).then(function(){ if (denied > 5) method = "grades"; return { list: list, st: st, method: method }; });
    });
  });
}
SCREENS.mexams = function(cid){
  $("ttl").textContent = "الامتحانات الشهرية";
  if (cid) logView("core_course_view_course", { courseid: cid });
  var all = !cid || PREF.get("exAll", true);
  cview("ex3" + (all ? "all" : cid), function(){
    return examData3(all ? null : [cid], function(i, n){ var p = document.getElementById("exProg"); if (p) p.textContent = "يفحص المحاولات " + arNum(i) + " من " + arNum(n) + "…"; });
  }, function(D){ drawExams(D, cid, all); }, { cids: cid ? [cid] : null });
  setTimeout(function(){ if ($("main").textContent.indexOf("جارٍ التحميل") > -1) $("main").appendChild(h("div", { id: "exProg", class: "mut", style: "margin:6px" })); }, 300);
};
function drawExams(D, cid, all){
  var m = $("main"); m.innerHTML = "";
  var ST = { done: ["أتمّ", "#1d6b3a", "#e8f5ec"], started: ["بدأ ولم يُتمّ", "#9a5b00", "#fff4dc"], none: ["لم يحاول", "#b3261e", "#fde8e6"] };
  var students = {}; /* uid -> {u, cname, res:{quizKey:state}} */
  D.list.forEach(function(x){ x.users.forEach(function(u){ var s = students[u.id] || (students[u.id] = { u: u, cs: [], res: {} }); if (!x.c.exam) s.cs.push(x.c.name); x.qz.forEach(function(q){ s.res[q.cmid] = D.st[q.inst + ":" + u.id] || "none"; }); }); });
  Object.keys(students).forEach(function(k){ var s = students[k]; if (!s.cs.length){ var e = REG.data[k]; if (e) s.cs = Object.keys(e.courses).map(function(c){ return e.courses[c]; }).filter(function(n){ return n && !EXAM_RE.test(n); }); } s.sec = s.cs[0] || "—"; var v = Object.keys(s.res).map(function(q){ return s.res[q]; }); s.nDone = v.filter(function(x){ return x === "done"; }).length; s.nAll = v.length; s.cat = !s.nAll ? "none" : s.nDone === s.nAll ? "all" : s.nDone ? "some" : v.indexOf("started") > -1 ? "started" : "none"; });
  var CAT = [["all","أتمّ كل الاختبارات","#1d6b3a"],["some","أتمّ بعضها وترك بعضها","#185FA5"],["started","بدأ ولم يُتمّ أياً منها","#9a5b00"],["none","لم يحاول أي اختبار","#b3261e"]];
  var secs = {}; Object.keys(students).forEach(function(k){ secs[students[k].sec] = 1; });
  var fSec = PREF.get("exSec", ""), hd = h("div", { class: "card" }, '<h2>الامتحانات الشهرية</h2><div class="mut">' + (D.method === "grades" ? "لا تتوفر صلاحية قراءة المحاولات، فتظهر «أتمّ» و«لم يُتمّ» فقط." : "أتمّ = أنهى محاولة • بدأ = محاولة لم تُنهَ") + '</div>');
  if (cid){ var tg = h("label", { class: "check-row" }, '<input type="checkbox"' + (all ? " checked" : "") + '><span>كل شعبي</span>'); tg.querySelector("input").onchange = function(){ PREF.set("exAll", this.checked); SCREENS.mexams(cid); }; hd.appendChild(tg); }
  var ss = h("select", { style: "width:100%" }); ss.appendChild(h("option", { value: "" }, "كل الشعب")); Object.keys(secs).sort().forEach(function(s){ ss.appendChild(h("option", { value: s }, esc(s))); }); ss.value = fSec; ss.onchange = function(){ PREF.set("exSec", ss.value); drawExams(D, cid, all); }; hd.appendChild(ss);
  var view = Object.keys(students).map(function(k){ return students[k]; }).filter(function(s){ return !fSec || s.sec === fSec; });
  var stat = h("div", { class: "stat" }); CAT.forEach(function(c){ stat.appendChild(h("div", null, '<b style="color:' + c[2] + '">' + arNum(view.filter(function(s){ return s.cat === c[0]; }).length) + '</b><span>' + c[1] + '</span>')); }); hd.appendChild(stat);
  var t = h("div", { class: "tools" });
  function rowsOf(l){ return l.map(function(s){ var e = REG.data[s.u.id] || {}; return { __uid: s.u.id, __cid: e.pwCid || (Object.keys(e.courses || {}).map(Number)[0]) || (cid || 0), "الاسم": s.u.fullname, "الهوية": e.idn || s.u.idnumber || "", "الهاتف": PHONEDIR.find({ uid: s.u.id, id: e.idn, user: s.u.username, name: s.u.fullname }).join(" / "), __first: e.first, __last: e.last }; }); }
  function msg(l, title){ openMessages(l.map(function(s){ var c = stuContact(s.u); c.missing = D.list.reduce(function(a, x){ return a.concat(x.qz.filter(function(q){ return s.res[q.cmid] && s.res[q.cmid] !== "done"; }).map(function(q){ return q.name; })); }, []).filter(function(v, i, a){ return a.indexOf(v) === i; }).join("، "); return c; }), title); }
  t.appendChild(btn("راسل من لم يحاول", "pri", function(){ msg(view.filter(function(s){ return s.cat === "none"; }), "لم يحاولوا الاختبارات"); }));
  t.appendChild(btn("راسل من لم يُتمّ الكل", "", function(){ msg(view.filter(function(s){ return s.cat !== "all"; }), "لم يُتمّوا الاختبارات"); }));
  t.appendChild(btn("أعد كلمات مرور من لم يُتمّ أي اختبار", "", function(){ var l = view.filter(function(s){ return s.cat === "none" || s.cat === "started"; }); if (!l.length){ toast("لا أحد"); return; } bulkPasswords(rowsOf(l)); }));
  t.appendChild(btn("Excel", "", function(){ var qs = []; D.list.forEach(function(x){ x.qz.forEach(function(q){ if (qs.map(function(y){ return y.name; }).indexOf(q.name) < 0) qs.push(q); }); }); var cols = ["الطالب","الشعبة"].concat(qs.map(function(q){ return q.name; }), ["الحالة"]); exportTable("xlsx", "متابعة الامتحانات الشهرية", new Date().toLocaleDateString("ar"), cols, view.map(function(s, i){ var o = { __id: "e" + i, "الطالب": s.u.fullname, "الشعبة": s.sec }; qs.forEach(function(q){ var cm = null; Object.keys(s.res).forEach(function(k){ D.list.forEach(function(x){ x.qz.forEach(function(qq){ if (qq.name === q.name && String(qq.cmid) === k) cm = k; }); }); }); o[q.name] = cm ? ST[s.res[cm]][0] : "—"; }); o["الحالة"] = CAT.filter(function(c){ return c[0] === s.cat; })[0][1]; return o; }), function(r){ return /أتمّ كل/.test(r["الحالة"]) ? "green" : /لم يحاول/.test(r["الحالة"]) ? "red" : "yellow"; }, []); }));
  t.appendChild(btn("صفحة الموقع", "", function(){ if (cid) siteExamReport(cid); else MD.courses().then(function(cs){ if (cs[0]) siteExamReport(cs[0].id); }); }));
  hd.appendChild(t); m.appendChild(hd);
  /* قوائم الطلاب حسب الفئة */
  CAT.forEach(function(c){
    var l = view.filter(function(s){ return s.cat === c[0]; }); if (!l.length) return;
    var dd = h("details", { class: "card", style: "padding:10px 14px" }, '<summary style="color:' + c[2] + '">' + c[1] + ' (' + arNum(l.length) + ')</summary>');
    l.sort(function(a, b){ return a.u.fullname.localeCompare(b.u.fullname, "ar"); }).forEach(function(s){ dd.appendChild(h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(s.u.fullname) + '</b><span class="mut">' + esc(s.sec) + ' • أتمّ ' + arNum(s.nDone) + ' من ' + arNum(s.nAll) + '</span></div>')); });
    var r = h("div", { class: "tools" }); r.appendChild(btn("راسلهم", "", function(){ msg(l, c[1]); })); dd.appendChild(r);
    m.appendChild(dd);
  });
  /* الاختبارات حسب النوع */
  var types = {}; D.list.forEach(function(x){ x.qz.forEach(function(q){ (types[q.type] = types[q.type] || []).push({ x: x, q: q }); }); });
  Object.keys(types).forEach(function(tp){
    var dd = h("details", { class: "card", style: "padding:10px 14px" }, '<summary>📂 ' + esc(tp) + ' (' + arNum(types[tp].length) + ')</summary>');
    types[tp].forEach(function(it){
      var us = it.x.users.filter(function(u){ return !fSec || (students[u.id] && students[u.id].sec === fSec); });
      var by = { done: [], started: [], none: [] }; us.forEach(function(u){ by[D.st[it.q.inst + ":" + u.id] || "none"].push(u); });
      var box = h("details", { style: "border:1px solid var(--line);border-radius:12px;padding:4px 10px;margin:6px 0" }, '<summary>' + esc(it.q.name) + ' <span class="mut" style="font-weight:400">• ' + esc(it.x.c.name) + '</span><div style="font-weight:400;font-size:13px"><span style="color:#1d6b3a">أتمّ ' + arNum(by.done.length) + '</span> • <span style="color:#9a5b00">بدأ ' + arNum(by.started.length) + '</span> • <span style="color:#b3261e">لم يحاول ' + arNum(by.none.length) + '</span></div></summary>');
      ["none","started","done"].forEach(function(k){ if (!by[k].length) return; box.appendChild(h("div", { style: "background:" + ST[k][2] + ";color:" + ST[k][1] + ";border-radius:10px;padding:6px 8px;margin:4px 0;font-size:13.5px;line-height:1.9" }, '<b>' + ST[k][0] + ':</b> ' + by[k].map(function(u){ return esc(u.fullname); }).join("، "))); });
      var r = h("div", { class: "tools" });
      if (by.none.length) r.appendChild(btn("راسل من لم يحاول", "", function(){ msg(by.none.map(function(u){ return students[u.id]; }), "لم يحاولوا: " + it.q.name); }));
      if (by.started.length) r.appendChild(btn("راسل من بدأ ولم يُتمّ", "", function(){ msg(by.started.map(function(u){ return students[u.id]; }), "لم يُتمّوا: " + it.q.name); }));
      r.appendChild(btn("النتائج", "", function(){ go("mquiz", { cid: it.x.c.id, cmid: it.q.cmid }); }));
      box.appendChild(r); dd.appendChild(box);
    });
    m.appendChild(dd);
  });
}

/* ---------- ٤. سجل المكالمات 📞 ---------- */
var CALL_RES = [["ok","ردّ","#1d6b3a"],["promise","وعد بالحل","#185FA5"],["noans","لم يرد","#9a5b00"],["noring","لا يرن","#9a5b00"],["off","مغلق","#6b6987"],["wrong","الرقم خطأ","#b3261e"],["travel","مسافر","#6b3fa0"],["other","أخرى","#444"]];
function callsAll(){ return DB.get("calls", []); }
function callKey(s){ return s.uid ? "u" + s.uid : "n" + normAr(s.name || ""); }
SCREENS.calls = function(src){
  $("ttl").textContent = "سجل المكالمات";
  var m = $("main"); m.innerHTML = "";
  var hd = h("div", { class: "card" }, '<h2>📞 سجل المكالمات</h2><p class="mut">اختر الشعبة أو الكشف، ثم اتصل وسجّل نتيجة كل مكالمة وملاحظتك.</p>');
  var sel = h("select", { style: "width:100%" }); sel.appendChild(h("option", { value: "" }, "— اختر —"));
  var opts = [];
  MD.logged() && MD.courses().then(function(cs){ cs.filter(function(c){ return !EXAM_RE.test(c.name); }).forEach(function(c){ opts.push({ v: "c" + c.id, t: "الموديل: " + c.name }); }); fill(); });
  CLASSES.forEach(function(c){ opts.push({ v: "k" + c.id, t: "كشف: " + c.name }); });
  function fill(){ sel.innerHTML = '<option value="">— اختر —</option>'; opts.forEach(function(o){ sel.appendChild(h("option", { value: o.v }, esc(o.t))); }); sel.value = src || PREF.get("callSrc", ""); if (sel.value && !list.children.length) load(); }
  hd.appendChild(sel); m.appendChild(hd);
  var f = h("div", { class: "row", style: "flex-wrap:wrap" }); hd.appendChild(f);
  var t = h("div", { class: "tools" }); hd.appendChild(t);
  var list = h("div"); m.appendChild(list);
  var people = [], filt = "";
  sel.onchange = function(){ PREF.set("callSrc", sel.value); load(); };
  function load(){
    var v = sel.value; if (!v) return;
    list.innerHTML = '<div class="card mut">جارٍ التحميل…</div>';
    var p = v[0] === "c" ? students(+v.slice(1)).then(function(us){ return us.map(function(u){ var c = stuContact(u); return { uid: u.id, name: u.fullname, phone: c.phone || "" }; }); }) : Promise.resolve((classById(v.slice(1)) || { rows: [] }).rows.map(function(r){ var s = stuInfo(classById(v.slice(1)), r); return { uid: null, name: s.full, phone: s.phone || "" }; }));
    p.then(function(l){ people = l.sort(function(a, b){ return a.name.localeCompare(b.name, "ar"); }); draw(); });
  }
  function last(s){ var k = callKey(s), l = callsAll().filter(function(c){ return c.k === k; }); return l[l.length - 1]; }
  function draw(){
    f.innerHTML = ""; [["","الكل"],["never","لم يُتصل به"]].concat(CALL_RES.map(function(r){ return [r[0], r[1]]; })).forEach(function(x){ var n = people.filter(function(p){ return match(p, x[0]); }).length; if (x[0] && !n) return; var c = h("button", { class: "chip" + (filt === x[0] ? " on" : "") }, x[1] + " " + arNum(n)); c.onclick = function(){ filt = x[0]; draw(); }; f.appendChild(c); });
    list.innerHTML = "";
    var v = people.filter(function(p){ return match(p, filt); });
    v.forEach(function(p, i){
      var L = last(p), r = L ? CALL_RES.filter(function(x){ return x[0] === L.res; })[0] : null;
      var c = h("div", { class: "card", style: "padding:10px 12px" }, '<b>' + esc(p.name) + '</b> <span class="mut" dir="ltr">' + esc(p.phone || "بلا رقم") + '</span>' + (L ? '<div style="font-size:13px;color:' + r[2] + '">آخر مكالمة: ' + r[1] + ' • ' + ago(L.at) + (L.note ? ' • ' + esc(L.note) : '') + '</div>' : '<div class="mut" style="font-size:13px">لم يُتصل به بعد</div>'));
      var tt = h("div", { class: "tools" });
      splitPhones(p.phone).forEach(function(ph, j){ tt.appendChild(btn("📞 اتصل" + (j ? " (رقم " + arNum(j + 1) + ")" : ""), "pri", function(){ if (window.MTA && MTA.openUrl) MTA.openUrl("tel:" + localPhone(ph)); else location.href = "tel:" + ph; setTimeout(function(){ record(p, ph); }, 1200); })); });
      tt.appendChild(btn("سجّل نتيجة", "", function(){ record(p, splitPhones(p.phone)[0] || ""); }));
      var hist = callsAll().filter(function(x){ return x.k === callKey(p); });
      if (hist.length > 1) tt.appendChild(btn("السجل (" + arNum(hist.length) + ")", "", function(){ modal(p.name, h("div", null, hist.slice().reverse().map(function(x){ var rr = CALL_RES.filter(function(y){ return y[0] === x.res; })[0]; return '<div class="list-item"><div class="grow"><b style="color:' + rr[2] + '">' + rr[1] + '</b><span class="mut">' + esc(new Date(x.at).toLocaleString("ar")) + '</span>' + (x.note ? '<span>' + esc(x.note) + '</span>' : '') + '</div></div>'; }).join("")), [{ t: "إغلاق" }]); }));
      c.appendChild(tt); list.appendChild(c);
    });
  }
  function match(p, k){ var L = last(p); return !k || (k === "never" ? !L : L && L.res === k); }
  function record(p, ph){
    var b = h("div", null, '<b>' + esc(p.name) + '</b>'), res = null, g = h("div", { class: "row", style: "flex-wrap:wrap" });
    CALL_RES.forEach(function(x){ var c = h("button", { class: "chip", style: "border:1px solid " + x[2] }, x[1]); c.onclick = function(){ res = x[0]; g.querySelectorAll(".chip").forEach(function(y){ y.classList.remove("on"); }); c.classList.add("on"); }; g.appendChild(c); });
    var note = h("textarea", { rows: "2", placeholder: "ملاحظة (اختياري)", style: "width:100%;margin-top:8px" });
    b.appendChild(g); b.appendChild(note);
    modal("نتيجة المكالمة", b, [{ t: "احفظ", pri: true, fn: function(){ if (!res){ toast("اختر النتيجة"); return false; } var l = callsAll(); l.push({ k: callKey(p), name: p.name, phone: ph, res: res, note: note.value.trim(), at: Date.now(), src: sel.value }); DB.set("calls", l.slice(-5000)); draw(); } }, { t: "إلغاء" }]);
  }
  function rows(){ return people.map(function(p, i){ var L = last(p), r = L ? CALL_RES.filter(function(x){ return x[0] === L.res; })[0] : null; return { __id: "c" + i, "الطالب": p.name, "الهاتف": p.phone, "النتيجة": r ? r[1] : "لم يُتصل", "الملاحظة": L ? L.note : "", "التاريخ": L ? new Date(L.at).toLocaleString("ar") : "" }; }); }
  function tableH(){ var r = rows(); return '<div dir="rtl" style="font-family:Tahoma;padding:16px"><h2 style="color:#3f3d9e">سجل المكالمات – ' + esc(sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : "") + '</h2><p>' + esc(new Date().toLocaleDateString("ar")) + '</p><table style="width:100%;border-collapse:collapse;font-size:14px">' + '<tr>' + ["الطالب","الهاتف","النتيجة","الملاحظة","التاريخ"].map(function(c){ return '<th style="background:#3f3d9e;color:#fff;padding:6px;border:1px solid #ccc">' + c + '</th>'; }).join("") + '</tr>' + r.map(function(x){ return '<tr>' + ["الطالب","الهاتف","النتيجة","الملاحظة","التاريخ"].map(function(c){ return '<td style="padding:6px;border:1px solid #ddd">' + esc(x[c] || "") + '</td>'; }).join("") + '</tr>'; }).join("") + '</table><p style="color:#666">إعداد المعلم أيمن المفتي</p></div>'; }
  t.appendChild(btn("Excel", "", function(){ if (!people.length) return; exportTable("xlsx", "سجل المكالمات", new Date().toLocaleDateString("ar"), ["الطالب","الهاتف","النتيجة","الملاحظة","التاريخ"], rows(), function(r){ return r["النتيجة"] === "لم يُتصل" ? "" : /خطأ|لا يرن|لم يرد|مغلق/.test(r["النتيجة"]) ? "red" : "green"; }, []); }));
  t.appendChild(btn("PDF", "", function(){ if (people.length) printPdf(tableH(), "سجل المكالمات"); }));
  t.appendChild(btn("صورة", "", function(){ if (people.length) htmlImage(tableH(), "سجل_المكالمات.png", "سجل المكالمات"); }));
  fill();
};

/* ---------- ٥. الإرسال التلقائي في الخلفية (من أندرويد نفسه) + تصدير النتيجة ---------- */
(function(){
  var _rs = runSms;
  runSms = function(b, idxs, texts, done){
    if (!(window.MTA && MTA.smsQueue)) return _rs(b, idxs, texts, done);
    NET.call("smsPermission", []).then(function(ok){
      if (!ok || !ok.granted) return _rs(b, idxs, texts, done);
      var items = idxs.filter(function(k){ return b.items[k].phone; }).map(function(k){ return { i: String(k), phone: localPhone(b.items[k].phone), text: texts[k] }; });
      var qid = b.id + "_" + Date.now(); var l = SENDS.all(), x = l.filter(function(y){ return y.id === b.id; })[0]; if (x){ x.q = (x.q || []).concat([qid]); SENDS.save(l); }
      MTA.smsQueue(qid, JSON.stringify(items));
      toast("بدأ الإرسال في الخلفية، ويستمر حتى لو خرجت من التطبيق");
      go("sendrep", b.id);
    });
  };
})();
function syncSmsStatus(b){
  if (!(window.MTA && MTA.smsStatus) || !b.q) return false;
  var ch = false;
  b.q.forEach(function(qid){ try { var r = JSON.parse(MTA.smsStatus(qid) || "{}"); Object.keys(r).forEach(function(i){ var it = b.items[+i]; if (!it) return; var ok = r[i] === "ok"; var st = ok ? "ok" : "fail"; if (it.st !== st){ SENDS.set(b, +i, st, ok ? "" : String(r[i]).replace(/^fail:/, "")); ch = true; if (ok) msgLog({ uid: it.uid, name: it.name, id: it.idn, phone: it.phone }, "", "sms"); } }); } catch(e){} });
  return ch;
}
(function(){
  var _sr = SCREENS.sendrep;
  SCREENS.sendrep = function(id){
    var b = SENDS.all().filter(function(x){ return x.id === id; })[0];
    if (b) syncSmsStatus(b);
    _sr(id);
    if (!b) return;
    var m = $("main"), c = m.querySelector(".card");
    if (b.q && window.MTA && MTA.smsStatus){ var tok = CUR, iv = setInterval(function(){ if (CUR !== tok){ clearInterval(iv); return; } var bb = SENDS.all().filter(function(x){ return x.id === id; })[0]; if (bb && syncSmsStatus(bb)){ clearInterval(iv); SCREENS.sendrep(id); } }, 3000); }
    var t = h("div", { class: "tools" });
    function txt(){ return b.title + " – " + new Date(b.at).toLocaleString("ar") + "\n" + b.items.map(function(x){ return (x.st === "ok" ? "✓ " : x.st === "fail" ? "✗ " : "○ ") + x.name + (x.phone ? " " + x.phone : "") + (x.err ? " (" + x.err + ")" : ""); }).join("\n"); }
    function tbl(){ return '<div dir="rtl" style="font-family:Tahoma;padding:16px"><h2 style="color:#3f3d9e">' + esc(b.title) + '</h2><p>' + esc(new Date(b.at).toLocaleString("ar")) + ' • وصلت ' + arNum(b.items.filter(function(x){ return x.st === "ok"; }).length) + ' من ' + arNum(b.items.length) + '</p><table style="width:100%;border-collapse:collapse;font-size:14px">' + b.items.map(function(x){ return '<tr><td style="padding:5px;border:1px solid #ddd">' + esc(x.name) + '</td><td style="padding:5px;border:1px solid #ddd" dir="ltr">' + esc(x.phone || "") + '</td><td style="padding:5px;border:1px solid #ddd;color:' + (x.st === "ok" ? "#1d6b3a" : "#b3261e") + '">' + (x.st === "ok" ? "وصلت" : x.st === "fail" ? "لم تصل" : "لم تُرسل") + '</td></tr>'; }).join("") + '</table></div>'; }
    t.appendChild(btn("انسخ كنص", "", function(){ copyText(txt()); }));
    t.appendChild(btn("Excel", "", function(){ exportTable("xlsx", "نتيجة الإرسال – " + b.title, new Date(b.at).toLocaleString("ar"), ["الطالب","الهاتف","النتيجة","السبب"], b.items.map(function(x, i){ return { __id: "s" + i, "الطالب": x.name, "الهاتف": x.phone || "", "النتيجة": x.st === "ok" ? "وصلت" : x.st === "fail" ? "لم تصل" : "لم تُرسل", "السبب": x.err || "" }; }), function(r){ return r["النتيجة"] === "وصلت" ? "green" : "red"; }, []); }));
    t.appendChild(btn("PDF", "", function(){ printPdf(tbl(), "نتيجة الإرسال"); }));
    t.appendChild(btn("صورة", "", function(){ htmlImage(tbl(), "نتيجة_الإرسال.png", "نتيجة الإرسال"); }));
    if (c) c.appendChild(t);
  };
})();
/* بيانات الدخول لأولياء الأمور من سجل كلمات المرور */
function credsToParents(filter){
  PWLOG.open().then(function(l){
    var last = {}; l.forEach(function(x){ if (!filter || filter(x)) last[x.uid] = x; });
    var list = Object.keys(last).map(function(k){ var x = last[k], e = REG.data[k] || {}; return { uid: x.uid, name: x.name, first: x.first, last: x.last, id: x.idn || e.idn, user: x.user || e.user, pass: x.pass, phone: PHONEDIR.find({ uid: x.uid, id: x.idn || e.idn, name: x.name }).join(" / ") }; });
    if (!list.length){ alert("لا توجد كلمات مرور محفوظة في السجل."); return; }
    openCreds(list);
  }, function(e){ alert(e.message); });
}

/* ---------- ٦. لوحة الإنجاز ---------- */
SCREENS.achieve = function(cid){
  $("ttl").textContent = "لوحة الإنجاز";
  var m = $("main"); m.innerHTML = '<div class="card mut">جارٍ التحميل…</div>';
  Promise.all([BIG.get("cv_at" + cid).then(function(c){ return c ? c.data : atrackLoad(cid); }), BIG.get("cv_ex3" + cid).then(function(c){ return c ? c : BIG.get("cv_ex3all"); }).then(function(c){ return c ? c.data : null; }).catch(function(){ return null; })]).then(function(r){
    var A = r[0], E = r[1], groups = [];
    function st(a, u){ var s = A.S[a.id + ":" + u.id], g = A.G[a.id + ":" + u.id]; return g != null || (s && s.status === "submitted"); }
    groups.push({ t: "أتمّوا كل الواجبات", l: A.us.filter(function(u){ return A.asg.every(function(a){ return st(a, u); }); }) });
    A.asg.slice().reverse().forEach(function(a){ groups.push({ t: "سلّموا: " + a.name, l: A.us.filter(function(u){ return st(a, u); }) }); });
    if (E) E.list.filter(function(x){ return x.c.id === cid || x.c.exam; }).forEach(function(x){ x.qz.forEach(function(q){ groups.push({ t: "أتمّوا: " + q.name, l: x.users.filter(function(u){ return E.st[q.inst + ":" + u.id] === "done" && A.us.some(function(y){ return y.id === u.id; }); }) }); }); });
    m.innerHTML = "";
    var hd = h("div", { class: "card" }, '<h2>🏆 لوحة الإنجاز – ' + esc(A.cname) + '</h2><p class="mut">اختر المجموعة، فتُصنع صورة تهنئة بأسمائهم لمجموعة واتساب الشعبة.</p>' + (E ? "" : '<p class="mut">لإضافة الامتحانات افتح «الامتحانات في التطبيق» مرة.</p>'));
    m.appendChild(hd);
    groups.filter(function(g){ return g.l.length; }).forEach(function(g){
      var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(g.t) + '</b><span class="mut">' + arNum(g.l.length) + ' طالباً</span></div>');
      it.appendChild(btn("صورة التهنئة", "pri", function(){ achieveImg(A.cname, g); }));
      it.appendChild(btn("نص", "", function(){ copyText("🌟 " + g.t + " – " + A.cname + " 🌟\n" + g.l.map(function(u, i){ return arNum(i + 1) + ". " + u.fullname; }).join("\n") + "\nبارك الله فيكم وإلى مزيد من التميز 👏\nالمعلم / أ. أيمن المفتي"); }));
      hd.appendChild(it);
    });
  }).catch(function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
function achieveImg(cname, g){
  var S2 = MS(), names = g.l.map(function(u){ return '<div style="background:#fff;border:2px solid ' + S2.soft + ';border-radius:14px;padding:10px 14px;font-size:30px;color:' + S2.ink + '">⭐ ' + esc(u.fullname) + '</div>'; }).join("");
  var html = '<div dir="rtl" style="font-family:Tahoma,Arial;background:' + S2.soft + ';padding:40px;width:1000px"><div style="background:' + S2.pri + ';color:#fff;border-radius:24px;padding:28px;text-align:center"><div style="font-size:54px">🏆</div><div style="font-size:42px;font-weight:bold">لوحة الشرف</div><div style="font-size:30px;margin-top:8px">' + esc(g.t) + '</div><div style="font-size:24px;opacity:.85;margin-top:6px">' + esc(cname) + '</div></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:26px 0">' + names + '</div><div style="text-align:center;font-size:28px;color:' + S2.acc + ';font-weight:bold">بارك الله فيكم، وإلى مزيد من التميز 👏</div><div style="background:' + S2.ink + ';color:#fff;border-radius:16px;padding:14px;text-align:center;font-size:24px;margin-top:20px">المعلم / أ. أيمن المفتي</div></div>';
  htmlImage(html, "لوحة_الإنجاز.png", "لوحة الإنجاز");
}

/* ---------- ٧. إلغاء تسليط الضوء + ٨. استخراج رابط ---------- */
STEPX.unmark = function(s){ return legacy("/course/view.php?id=" + s.cid + "&marker=0").then(function(){ return "أُزيل التمييز"; }); };
function unhighlightAll(){ MD.courses().then(function(cs){ if (!confirm("إزالة تمييز (تسليط الضوء على) القسم من كل شعبك (" + arNum(cs.length) + ")؟")) return; TASK.start("إلغاء تسليط الضوء", cs.map(function(c){ return { type: "unmark", label: c.name, spec: { cid: c.id } }; }), { done: function(){ MD.clearCache(); } }); }); }
function linkDialog(md, cname){
  var url = MD.base() + "/mod/" + md.modname + "/view.php?id=" + md.id;
  var b = h("div", null, '<p><b>' + esc(md.name) + '</b><br><span class="mut">' + esc(cname) + '</span></p><input readonly dir="ltr" style="width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" value="' + esc(url) + '"><p class="mut">الطالب يحتاج تسجيل الدخول للموديل ليفتحه.</p>');
  modal("🔗 رابط النشاط", b, [{ t: "انسخ الرابط", pri: true, fn: function(){ copyText(url); } }, { t: "أرسله واتساب", fn: function(){ var t = "📚 " + md.name + "\n" + url; if (window.MTA && MTA.openUrl) MTA.openUrl("https://wa.me/?text=" + encodeURIComponent(t)); else window.open("https://wa.me/?text=" + encodeURIComponent(t)); } }, { t: "إغلاق" }]);
}
(function(){
  var _mx = modExtras;
  modExtras = function(md, c, s, bd){ _mx(md, c, s, bd); var tools = bd.lastChild; if (tools && tools.classList && tools.classList.contains("row") && md.modname !== "label") tools.appendChild(btn("🔗 الرابط", "", function(){ linkDialog(md, c.name); })); };
})();

/* ---------- ٩. زرّا «تصحيح الواجبات» و«الرد على المنتديات» حسب الأسبوع ---------- */
function weekPicker(cid, kind){
  MD.contents(cid).then(function(secs){
    var mod = kind === "grade" ? "assign" : "forum";
    var withM = secs.filter(function(s){ return (s.modules || []).some(function(m){ return m.modname === mod; }); });
    if (!withM.length){ toast(kind === "grade" ? "لا توجد واجبات في هذه الشعبة" : "لا توجد منتديات في هذه الشعبة"); return; }
    BIG.get("cv_at" + cid).then(function(c){ return c && c.data; }).catch(function(){ return null; }).then(function(A){
      var b = h("div");
      withM.reverse().forEach(function(s){
        var ms = (s.modules || []).filter(function(m){ return m.modname === mod; });
        var d = h("details", { style: "border:1px solid var(--line);border-radius:12px;padding:4px 10px;margin:6px 0" }, '<summary>' + esc(s.name || "") + ' <span class="mut" style="font-weight:400">(' + arNum(ms.length) + ')</span></summary>');
        if (s.id === PREF.get("selSec_" + cid)) d.open = true;
        ms.forEach(function(md, i){
          var info = "";
          if (A && kind === "grade"){ var a = A.asg.filter(function(x){ return x.cmid === md.id; })[0]; if (a){ var w = A.us.filter(function(u){ var ss = A.S[a.id + ":" + u.id]; return ss && ss.status === "submitted" && A.G[a.id + ":" + u.id] == null; }).length; info = w ? '<span class="tag" style="background:#fff3cd;color:#633806">' + arNum(w) + ' بانتظار التصحيح</span>' : '<span class="tag">لا شيء بانتظار</span>'; } }
          var it = h("button", { class: "list-item", style: "width:100%;text-align:start" }, '<div class="grow"><b>' + esc(md.name) + '</b>' + info + '</div>');
          it.onclick = function(){ closeTop(); var q = ms.map(function(x){ return x.id; }); if (kind === "grade") go("mgrade", { courseid: cid, cmid: md.id, queue: q }); else go("mforum1", { cid: cid, cmid: md.id, queue: q }); };
          d.appendChild(it);
        });
        b.appendChild(d);
      });
      modal(kind === "grade" ? "تصحيح الواجبات: اختر الأسبوع" : "الرد على المنتديات: اختر الأسبوع", b, [{ t: "إغلاق" }]);
    });
  });
}
(function(){
  var _mg = SCREENS.mgrade;
  SCREENS.mgrade = function(arg){ _mg(arg); if (!arg.queue) return; var tok = CUR; (function add(n){ if (CUR !== tok) return; var hd = $("main").querySelector(".card"); if (!hd || !document.getElementById("gNote")){ if (n < 40) setTimeout(function(){ add(n + 1); }, 250); return; } var i = arg.queue.indexOf(arg.cmid); if (i > -1 && i < arg.queue.length - 1 && !hd.querySelector(".nextA")) { var b = btn("الواجب التالي ←", "pri", function(){ go("mgrade", { courseid: arg.courseid, cmid: arg.queue[i + 1], queue: arg.queue }); }); b.classList.add("nextA"); hd.appendChild(b); } })(0); };
  var _mf = SCREENS.mforum1;
  SCREENS.mforum1 = function(a){ _mf(a); if (!a.queue) return; setTimeout(function(){ var i = a.queue.indexOf(a.cmid); if (i > -1 && i < a.queue.length - 1) $("main").appendChild(btn("المنتدى التالي ←", "pri", function(){ go("mforum1", { cid: a.cid, cmid: a.queue[i + 1], queue: a.queue }); })); }, 600); };
  var _cs = cacheStrip;
  cacheStrip = function(hd, cid){
    _cs(hd, cid);
    var bar = h("div", { class: "topacts" });
    var g = h("button", { class: "ta ta1" }, "✍️<b>تصحيح الواجبات</b>"); g.onclick = function(){ weekPicker(cid, "grade"); };
    var f = h("button", { class: "ta ta2" }, "💬<b>الرد على المنتديات</b>"); f.onclick = function(){ weekPicker(cid, "forum"); };
    var e = h("button", { class: "ta ta3" }, "📝<b>متابعة الامتحانات</b>"); e.onclick = function(){ go("mexams", cid); };
    var w = h("button", { class: "ta ta4" }, "🏆<b>لوحة الإنجاز</b>"); w.onclick = function(){ go("achieve", cid); };
    var c = h("button", { class: "ta ta5" }, "📞<b>المكالمات</b>"); c.onclick = function(){ go("calls", "c" + cid); };
    [g, f, e, w, c].forEach(function(x){ bar.appendChild(x); });
    hd.insertBefore(bar, hd.children[1] || null);
  };
})();
document.head.appendChild(h("style", null, [
  ".topacts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}",
  ".ta{border-radius:14px;padding:10px 8px;display:flex;align-items:center;gap:8px;font-size:18px;border:1.5px solid;text-align:start;box-shadow:0 2px 6px rgba(40,36,110,.08);transition:transform .08s}",
  ".ta:active{transform:scale(.97)}.ta b{font-size:14px}",
  ".ta1{background:#EEEDFE;border-color:#AFA9EC;color:#3C3489}.ta2{background:#E1F5EE;border-color:#5DCAA5;color:#085041}.ta3{background:#FAEEDA;border-color:#EF9F27;color:#633806}.ta4{background:#FBEAF0;border-color:#ED93B1;color:#72243E}.ta5{background:#E6F1FB;border-color:#85B7EB;color:#0C447C}",
  ".card .tools .btn{border:1.5px solid var(--line)}",
  "#taskChip{position:fixed;z-index:96;max-width:70vw;border-radius:18px;padding:8px 12px;color:#fff;font-size:12.5px;line-height:1.5;box-shadow:0 4px 14px rgba(0,0,0,.25);touch-action:none}"
].join("\n")));

/* ---------- ١١. النشر في منتدى غير موجود: أنشئه أولاً ثم انشر ---------- */
(function(){
  var _su = startUpload;
  startUpload = function(job){
    if (job.type !== "forum" || job.forumName) return _su(job);
    var cid = job.courses[0];
    MD.contents(cid).then(function(secs){
      var tgt = secByName(secs, job.sectionName, job.sectionName ? null : job.section);
      var has = tgt && (tgt.modules || []).some(function(m){ return m.modname === "forum"; });
      if (has) return _su(job);
      var b = h("div", null, '<p>لا يوجد منتدى في «' + esc(tgt ? tgt.name : "") + '». أنشئ منتدى جديداً، ثم يُنشر ما تريد فيه في العملية نفسها:</p>');
      var nm = h("input", { value: "نقاش: " + job.title, style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" }), tp = h("select", { style: "width:100%;margin-top:8px" });
      FORUM_TYPES.forEach(function(x){ tp.appendChild(h("option", { value: x[0] }, x[1])); });
      b.appendChild(nm); b.appendChild(tp);
      modal("منتدى جديد في الأسبوع", b, [{ t: "أنشئ وانشر", pri: true, fn: function(){
        var fj = { id: uid(), name: nm.value.trim() || job.title, ftype: tp.value, intro: "", topics: [{ subject: job.title, message: htmlText(job.html || "") }], section: job.section, sectionName: job.sectionName, visible: job.visible == null ? 1 : job.visible };
        BIG.set("job_" + fj.id, fj).then(function(){ TASK.start("منتدى + نشر: " + fj.name, job.courses.map(function(c){ return { type: "forumnew", label: (job.cnames || {})[c] || c, spec: { jobId: fj.id, cid: c } }; }), { done: function(){ MD.clearCache(); } }); });
      } }, { t: "إلغاء" }]);
    });
  };
})();

/* ---------- ١٢. مكان الكود عند الرفع + خيارات النسخ + ألوان جاهزة ---------- */
var PLACES = [["desc_show","في الوصف، ويظهر في الأسبوع"],["desc_only","في الوصف داخل النشاط فقط"],["label_above","تسمية منسّقة فوق النشاط"]];
var UP_PLACE = null;
(function(){
  var _up = STEPX.upload;
  STEPX.upload = function(s, step){ UP_PLACE = PREF.get("codePlace", "desc_show"); return _up(s, step).then(function(r){ UP_PLACE = null; return r; }, function(e){ UP_PLACE = null; throw e; }); };
  var _mam = mdAddModule;
  mdAddModule = function(cid, sec, mod, o){
    if (!UP_PLACE || mod === "label" || !o.intro) return _mam(cid, sec, mod, o);
    o.set = o.set || {};
    if (UP_PLACE === "desc_show") o.set.showdescription = 1;
    if (UP_PLACE === "desc_only") o.set.showdescription = 0;
    if (UP_PLACE === "label_above"){ var html = o.intro; o.intro = ""; o.set.showdescription = 0; return _mam(cid, sec, "label", { intro: html, visible: o.visible }).then(function(){ return _mam(cid, sec, mod, o); }); }
    return _mam(cid, sec, mod, o);
  };
  var _ou = openUpload;
  openUpload = function(){
    var r = _ou.apply(this, arguments);
    setTimeout(function(){
      var ov = document.querySelectorAll("body > .busy.show:not(#busy):not(.task) > .card"), card = ov[ov.length - 1]; if (!card || card.querySelector(".placeSel")) return;
      var w = h("label", { class: "field placeSel" }, '<span>مكان الكود المنسّق</span>'), s = h("select");
      PLACES.forEach(function(p){ s.appendChild(h("option", { value: p[0] }, p[1])); }); s.value = PREF.get("codePlace", "desc_show"); s.onchange = function(){ PREF.set("codePlace", s.value); };
      w.appendChild(s); w.appendChild(h("div", { class: "mut", style: "font-size:12px" }, "العنوان يبقى نصاً قصيراً، لأن الموقع لا يعرض التنسيق في اسم النشاط."));
      card.insertBefore(w, card.children[1] || null);
    }, 400);
    return r;
  };
})();
function copyMenu(code, title){
  var plain = htmlText(code), short = (title || plain.split("\n")[0] || "").slice(0, 90);
  modal("انسخ لـ…", h("div", null, '<p class="mut">في الموديل: للوصف أو الصفحة اضغط «أدوات ← رمز الكود ‹/›» ثم الصق.</p>'), [
    { t: "للوصف (كود منسّق)", pri: true, fn: function(){ copyText(code); } },
    { t: "للصفحة (كود منسّق)", fn: function(){ copyText(code); } },
    { t: "للعنوان (نص قصير)", fn: function(){ copyText(short); } },
    { t: "نص عادي", fn: function(){ copyText(plain); } }]);
}
var STYLE_PRESETS = { "بنفسجي": { pri: "#3f3d9e", soft: "#efeefb", acc: "#b8762a", accs: "#fbf3e6", ink: "#23213f" }, "أزرق": { pri: "#185FA5", soft: "#E6F1FB", acc: "#0F6E56", accs: "#E1F5EE", ink: "#0C2C4F" }, "عنابي": { pri: "#7a1f3d", soft: "#fbeaf0", acc: "#b8762a", accs: "#fbf3e6", ink: "#3d0f1f" }, "برتقالي": { pri: "#b45309", soft: "#fff4e5", acc: "#3f3d9e", accs: "#efeefb", ink: "#3b1d00" } };
(function(){
  var _sb = styleBar;
  styleBar = function(rebuild){
    var w = _sb(rebuild), r = h("div", { class: "row", style: "flex-wrap:wrap;margin-top:6px" }, '<span class="mut">ألوان جاهزة:</span>');
    Object.keys(STYLE_PRESETS).forEach(function(k){ var p = STYLE_PRESETS[k], c = h("button", { class: "chip", style: "border:2px solid " + p.pri + ";color:" + p.pri }, k); c.onclick = function(){ S.mstyle = Object.assign({}, MS(), p); saveS(); rebuild(); toast("حُفظ اللون " + k); }; r.appendChild(c); });
    w.insertBefore(r, w.firstChild.nextSibling);
    return w;
  };
  var _rm = renderMoodle;
  renderMoodle = function(L, bd){
    _rm(L, bd);
    var ob = new MutationObserver(function(){ Array.prototype.forEach.call(bd.querySelectorAll("button"), function(b){ if (b.textContent === "نسخ الكود" && !b._cm){ b._cm = 1; b.textContent = "انسخ ▾ (وصف / صفحة / عنوان)"; b.onclick = function(){ var ta = bd.querySelector("textarea.code"); var ks = PREF.get("mcodeKs", []); var code = ta ? ta.value : moodleHTML(L, ks, PREF.get("mcodeAns", false)); copyMenu(code, (CARDS.filter(function(d){ return d.k === ks[0]; })[0] || {}).t + " – " + (L.meta.lesson || L.name)); }; } }); });
    ob.observe(bd, { childList: true, subtree: true });
  };
})();

/* ---------- ١٣. حزمة السكورم كصفحة HTML للطلاب (واتساب) ---------- */
function scormStandalone(html, title){
  var stub = '<script>(function(){var D={};window.API={LMSInitialize:function(){return"true"},LMSFinish:function(){return"true"},LMSGetValue:function(k){return D[k]||(k==="cmi.core.student_name"?(localStorage.getItem("stuName")||""):"")},LMSSetValue:function(k,v){D[k]=String(v);return"true"},LMSCommit:function(){return"true"},LMSGetLastError:function(){return"0"},LMSGetErrorString:function(){return""},LMSGetDiagnostic:function(){return""}};window.API_1484_11={Initialize:function(){return"true"},Terminate:function(){return"true"},GetValue:function(k){return D[k]||""},SetValue:function(k,v){D[k]=String(v);return"true"},Commit:function(){return"true"},GetLastError:function(){return"0"},GetErrorString:function(){return""},GetDiagnostic:function(){return""}};window.__SD=D;})();<\/script>';
  var phone = PREF.get("myPhone", "");
  var btnH = '<div id="sendRes" style="position:fixed;bottom:12px;left:12px;z-index:99999"><button onclick="(function(){var n=localStorage.getItem(\'stuName\')||prompt(\'اكتب اسمك الرباعي\');if(!n)return;localStorage.setItem(\'stuName\',n);var D=window.__SD||{};var sc=D[\'cmi.core.score.raw\']||D[\'cmi.score.raw\']||\'\';var st=D[\'cmi.core.lesson_status\']||D[\'cmi.completion_status\']||\'\';var t=\'نتيجة الطالب: \'+n+\'\\nالدرس: ' + esc(title).replace(/'/g, "") + '\\nالدرجة: \'+(sc||\'لم تُسجّل\')+(st?\'\\nالحالة: \'+st:\'\');location.href=\'https://wa.me/' + digits(phone).replace(/^0/, "970") + '?text=\'+encodeURIComponent(t);})()" style="background:#25D366;color:#fff;border:0;border-radius:24px;padding:12px 18px;font:bold 15px Tahoma;box-shadow:0 4px 12px rgba(0,0,0,.3)">📤 أرسل نتيجتي للمعلم</button></div>';
  return html.replace(/<head>/i, "<head>" + stub).replace(/<\/body>/i, btnH + "</body>");
}
function scormHtmlFor(L, k){
  var st = L.cards[k], d = st.data, o = st.opts || {}, title = (k === "cscorm" ? d.title : d.lesson && d.lesson.title || "درس") + " – " + (L.meta.lesson || L.name);
  var html = k === "cscorm" ? cscormWrap(d.html, o.pass, title) : inlineHTML(packageFiles(d.lesson, o));
  return { html: scormStandalone(html, title), title: title };
}
function shareScormHtml(L, k, mode){
  if (!PREF.get("myPhone", "")){ var p = prompt("رقم جوالك (ليصلك منه زر «أرسل نتيجتي»):", ""); if (p) PREF.set("myPhone", p); }
  var x = scormHtmlFor(L, k), name = safeFile(x.title) + ".html";
  if (mode === "file"){ fileDialog(new Blob([x.html], { type: "text/html" }), name, "صفحة الدرس للطلاب"); toast("أرسله عبر واتساب. يفتحه الطالب بـ Chrome إن لم يُفتح مباشرة", 4500); return; }
  var key = PREF.get("pubKey", "");
  if (!key){ alert("الرابط المباشر يحتاج إعداد الخادم مرة واحدة:\n١) في Cloudflare أنشئ مخزن KV باسم PAGES واربطه بالعامل.\n٢) أضف سرّاً باسم PUB_KEY بأي كلمة تختارها.\n٣) اكتب الكلمة نفسها هنا في التطبيق.\nسأرشدك خطوة خطوة عندما تكون جاهزاً."); var kk = prompt("كلمة PUB_KEY (إن جهّزت الخادم):", ""); if (!kk) return; PREF.set("pubKey", kk); key = kk; }
  busy(true, "يرفع الصفحة…");
  NET.req({ method: "POST", url: DEFAULT_SERVER + "/pub", json: { key: key, html: x.html, title: x.title }, noRetry: true }).then(function(r){
    busy(false); var j = {}; try { j = JSON.parse(r.text); } catch(e){}
    if (j.url){ modal("🔗 رابط الدرس للطلاب", h("div", null, '<input readonly dir="ltr" style="width:100%;padding:8px" value="' + esc(j.url) + '">'), [{ t: "انسخ", pri: true, fn: function(){ copyText(j.url); } }, { t: "واتساب", fn: function(){ MTA.openUrl("https://wa.me/?text=" + encodeURIComponent("📚 " + x.title + "\n" + j.url)); } }]); return; }
    if (j.error === "setup") alert("الخادم لم يُجهَّز بعد (مخزن PAGES أو PUB_KEY). استعمل «ملف HTML» الآن.");
    else if (j.error === "key"){ PREF.set("pubKey", ""); alert("كلمة PUB_KEY غير صحيحة."); }
    else alert("تعذّر الرفع: " + (j.error || r.status));
  }, function(e){ busy(false); alert(e.message); });
}
(function(){
  var _rs = renderScorm, _rc = renderCscorm;
  function addBtns(L, k, bd){ var w = h("div", { class: "tools", style: "margin-top:8px" }, '<span class="mut" style="width:100%">للطلاب بلا موديل:</span>'); w.appendChild(btn("📄 ملف HTML للواتساب", "pri", function(){ shareScormHtml(L, k, "file"); })); w.appendChild(btn("🔗 رابط مباشر", "", function(){ shareScormHtml(L, k, "link"); })); bd.appendChild(w); }
  renderScorm = function(L, bd, data, st){ _rs(L, bd, data, st); if (L.cards.scorm && L.cards.scorm.data) addBtns(L, "scorm", bd); };
  renderCscorm = function(L, d, bd, data, st){ _rc(L, d, bd, data, st); if (L.cards.cscorm && L.cards.cscorm.data) addBtns(L, "cscorm", bd); };
})();

/* ---------- ١٤. الواجب والاختبار والامتحانات: تظهر فوراً من المحفوظ ---------- */
var WSC = { mem: {}, on: false };
var WSC_FN = /^(mod_assign_get_assignments|mod_assign_get_submissions|mod_assign_get_grades|core_enrol_get_enrolled_users|mod_quiz_get_quizzes_by_courses|gradereport_user_get_grade_items|mod_forum_get_forums_by_courses)$/;
(function(){
  var _ws = MD.ws;
  MD.ws = function(fn, p, noRetry){
    if (!WSC_FN.test(fn)) return _ws(fn, p, noRetry);
    var k = fn + JSON.stringify(p || {});
    if (WSC.on && WSC.mem[k]) return Promise.resolve(JSON.parse(JSON.stringify(WSC.mem[k].d)));
    return _ws(fn, p, noRetry).then(function(d){ var changed = !WSC.mem[k] || JSON.stringify(WSC.mem[k].d) !== JSON.stringify(d); WSC.mem[k] = { d: d, t: Date.now() }; if (changed){ WSC.dirty = true; BIG.set("wsc", WSC.mem); } return d; });
  };
  BIG.get("wsc").then(function(m){ if (m) Object.keys(m).forEach(function(k){ if (!WSC.mem[k]) WSC.mem[k] = m[k]; }); }).catch(function(){});
  function swr(name){
    var _s = SCREENS[name];
    SCREENS[name] = function(a){
      var tok = CUR; WSC.on = true; WSC.dirty = false;
      _s(a); setTimeout(function(){ WSC.on = false; }, 2500);
      setTimeout(function(){ if (CUR !== tok) return; WSC.dirty = false; _s.__bg = true; var hold = $("main").innerHTML;
        /* نحدّث البيانات في الخلفية، ونعيد العرض فقط إن تغيّر شيء */
        var keys = Object.keys(WSC.mem); WSC.on = false;
        Promise.all(keys.filter(function(k){ return Date.now() - WSC.mem[k].t > 60000 && new RegExp(String(a.cid || a.courseid || "")).test(k); }).slice(0, 8).map(function(k){ var fn = k.split("{")[0], p = JSON.parse(k.slice(fn.length)); return MD.ws(fn, p).catch(function(){}); })).then(function(){ if (CUR === tok && WSC.dirty){ WSC.on = true; _s(a); setTimeout(function(){ WSC.on = false; }, 2500); toast("حُدّثت البيانات"); } });
      }, 2800);
    };
  }
  ["massign", "mquiz"].forEach(swr);
})();

/* ---------- ١٥. ملاحظات التصحيح بلا وسوم <p> + إصلاح السابقة ---------- */
STEPX.gsave = (function(_wrapped){
  return function(s, step){
    return MD.ws("mod_assign_save_grade", { assignmentid: s.aid, userid: s.uid, grade: s.grade, attemptnumber: -1, addattempt: 0, workflowstate: "", applytoall: 1, plugindata: { assignfeedbackcomments_editor: { text: String(s.fb || ""), format: 2 } } }, true).then(function(){
      if (s.fb){ (FBS[s.aid] = FBS[s.aid] || {})[s.uid] = s.fb; fbSave(s.aid); }
      return "الدرجة " + arNum(s.grade) + (s.fb ? " + ملاحظة" : "");
    });
  };
})(STEPX.gsave);
(function(){
  var _mg = SCREENS.mgrade;
  SCREENS.mgrade = function(arg){
    _mg(arg); var tok = CUR;
    (function add(n){ if (CUR !== tok) return; var hd = $("main").querySelector(".card"); if (!hd || !document.getElementById("gNote")){ if (n < 40) setTimeout(function(){ add(n + 1); }, 250); return; }
      if (hd.querySelector(".fixP")) return;
      BIG.get("gr_" + arg.cmid).then(function(D){ if (!D) return; fbStore(D.a.id).then(function(FB){ var l = Object.keys(FB).filter(function(u){ return FB[u]; }); if (!l.length) return;
        var b = btn("أصلح الملاحظات السابقة (" + arNum(l.length) + ")", "", function(){ if (!confirm("إعادة إرسال " + arNum(l.length) + " ملاحظة بلا رموز <p>، بالدرجات نفسها؟")) return; var gm = {}; D.grades.forEach(function(g){ if (+g.grade >= 0) gm[g.userid] = +g.grade; }); TASK.start("إصلاح الملاحظات: " + D.a.name, l.filter(function(u){ return gm[u] != null; }).map(function(u){ var us = D.users.filter(function(x){ return String(x.id) === String(u); })[0]; return { type: "gsave", label: us ? us.fullname : u, spec: { aid: D.a.id, uid: +u, grade: gm[u], fb: htmlText(FB[u]) } }; }), {}); });
        b.classList.add("fixP"); var t = hd.querySelector(".tools"); (t || hd).appendChild(b); }); });
    })(0);
  };
})();

/* ---------- ١٦. العمليات في الخلفية: إعادة تلقائية + استكمال عند الفتح + فقاعة ---------- */
var TRANSIENT = /(502|503|504|429|مشغول|الإنترنت|الشبكة|timeout|انقطع|تعذّر الوصول|network|reset|aborted)/i;
(function(){
  var _start = TASK.start;
  TASK.start = function(title, steps, opts){
    opts = opts || {};
    var done = opts.done;
    opts.done = function(o){
      var tr = o.steps.filter(function(s){ return s.status === "fail" && TRANSIENT.test(s.err || ""); });
      o.auto = o.auto || 0;
      if (tr.length && o.auto < 4){
        var wait = [30, 120, 300, 600][o.auto++] * 1000; o.retryAt = Date.now() + wait;
        setTimeout(function(){ o.retryAt = 0; if (TASK.cur && TASK.cur.state === "run" && TASK.cur !== o){ o.auto--; opts.done(o); return; } TASK.resume(o, true); minTask(); }, wait);
      } else if (done) done(o);
    };
    return _start(title, steps, opts);
  };
  /* عند فتح التطبيق: نكمل العملية غير المكتملة وحدها */
  setTimeout(function(){
    var lu = TASK.lastUnfinished && TASK.lastUnfinished();
    if (lu && !lu.secret && Date.now() - (lu.created || 0) < 2 * 86400000 && lu.steps.some(function(s){ return s.status !== "ok" && s.status !== "fail"; })){ toast("يكمل العملية السابقة «" + lu.title + "» في الخلفية", 4000); TASK.resume(lu); minTask(); }
  }, 6000);
})();
function minTask(){ setTimeout(function(){ var ov = document.querySelector("body > .busy.task"); if (ov) ov.remove(); var c = document.getElementById("taskChip"); if (c) c.style.display = "block"; }, 50); }
/* الفقاعة: قابلة للسحب، ملونة، تعرض التقدّم بخط صغير */
(function(){
  var chipEl = null;
  setInterval(function(){
    var c = document.getElementById("taskChip") || Array.prototype.filter.call(document.querySelectorAll("body > div"), function(x){ return x.onclick && /٪/.test(x.textContent) && x.style.position === "fixed"; })[0];
    if (!c || !TASK.cur) return;
    if (c !== chipEl){ chipEl = c; c.id = "taskChip"; var pos = PREF.get("chipPos", null); if (pos){ c.style.top = pos.t + "px"; c.style.left = pos.l + "px"; c.style.bottom = "auto"; c.style.right = "auto"; }
      var sx, sy, ox, oy, moved = false;
      c.addEventListener("touchstart", function(e){ var t = e.touches[0], r = c.getBoundingClientRect(); sx = t.clientX; sy = t.clientY; ox = r.left; oy = r.top; moved = false; }, { passive: true });
      c.addEventListener("touchmove", function(e){ var t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy; if (Math.abs(dx) + Math.abs(dy) > 8) moved = true; if (!moved) return; e.preventDefault(); c.style.left = Math.max(4, Math.min(window.innerWidth - 80, ox + dx)) + "px"; c.style.top = Math.max(60, Math.min(window.innerHeight - 50, oy + dy)) + "px"; c.style.bottom = "auto"; c.style.right = "auto"; }, { passive: false });
      c.addEventListener("touchend", function(e){ if (moved){ e.preventDefault(); e.stopPropagation(); PREF.set("chipPos", { t: parseInt(c.style.top), l: parseInt(c.style.left) }); } }, true);
      c.addEventListener("click", function(e){ if (moved){ e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);
    }
    var o = TASK.cur, okN = o.steps.filter(function(s){ return s.status === "ok"; }).length, fN = o.steps.filter(function(s){ return s.status === "fail"; }).length, n = o.steps.length;
    var col = o.retryAt ? "#b45309" : o.state === "run" ? "#3f3d9e" : fN ? "#b3261e" : "#1d6b3a";
    c.style.background = col;
    var x = c.querySelector(".x");
    var line = (o.title || "").slice(0, 22) + "<br><small>" + arNum(okN + fN) + "/" + arNum(n) + " • ✓" + arNum(okN) + (fN ? " ✗" + arNum(fN) : "") + (o.retryAt ? " • يعيد بعد " + arNum(Math.max(0, Math.round((o.retryAt - Date.now()) / 1000))) + "ث" : "") + "</small>";
    if (c._l !== line){ c._l = line; c.innerHTML = line + (o.state === "run" ? "" : ' <span class="x" style="margin-inline-start:8px;padding:0 6px">✕</span>'); }
    if (o.retryAt || o.state === "run" || (o.state === "partial" && !o.dismissed) || (o.state === "done" && !o.dismissed && !o._seenDone)) { if (!document.querySelector("body > .busy.task.show")) c.style.display = "block"; }
  }, 1000);
})();
/* زر «تصغير» في نافذة العملية */
setInterval(function(){
  var box = document.querySelector("body > .busy.task.show .card"); if (!box || box.querySelector(".minB")) return;
  var t = box.querySelector(".tools") || box;
  var b = btn("تصغير", "", function(){ var ov = box.parentNode; ov.classList.remove("show"); ov.remove(); var c = document.getElementById("taskChip"); if (c) c.style.display = "block"; });
  b.classList.add("minB"); t.insertBefore(b, t.firstChild);
}, 700);
/* زر استثناء البطارية في شاشة الموديل */
(function(){
  var _m = SCREENS.moodle;
  SCREENS.moodle = function(){
    _m();
    if (!MD.logged()) return;
    var c = h("div", { class: "card" }, '<h2>أدوات عامة</h2>');
    var t = h("div", { class: "tools" });
    t.appendChild(btn("🔦 إلغاء تسليط الضوء في كل الشعب", "", unhighlightAll));
    t.appendChild(btn("📞 سجل المكالمات", "", function(){ go("calls"); }));
    t.appendChild(btn("🔑 بيانات الدخول لأولياء الأمور", "", function(){ credsToParents(); }));
    if (window.MTA && MTA.batteryFree && !MTA.batteryFree()) t.appendChild(btn("🔋 اسمح بالعمل في الخلفية (البطارية)", "pri", function(){ MTA.openBattery(); }));
    c.appendChild(t); $("main").appendChild(c);
  };
})();

/* ---------- ١٧. زر «افتح الموديل في Chrome» في الشريط العلوي ---------- */
function moodleUrlForCur(){
  var b = MD.base(), a = CUR && CUR.a || {};
  if (!CUR) return b + "/my/";
  if (CUR.s === "mcourse" || CUR.s === "atrack" || CUR.s === "mforums" || CUR.s === "mexams" || CUR.s === "achieve") return b + "/course/view.php?id=" + (typeof a === "number" ? a : a.cid || a);
  if (CUR.s === "mgrade") return b + "/mod/assign/view.php?id=" + a.cmid + "&action=grading";
  if (CUR.s === "massign") return b + "/mod/assign/view.php?id=" + a.cmid;
  if (CUR.s === "mquiz") return b + "/mod/quiz/view.php?id=" + a.cmid;
  if (CUR.s === "mforum1") return b + "/mod/forum/view.php?id=" + a.cmid;
  return b + "/my/";
}
function openInChrome(){
  if (!MD.logged()){ toast("سجّل الدخول للموديل أولاً"); return; }
  var url = moodleUrlForCur(), s = MD.st();
  var open = function(u){ if (window.MTA && MTA.openUrl) MTA.openUrl(u); else window.open(u, "_blank"); };
  if (!s.privatetoken || Date.now() - AUTOLOGIN_AT < 6.5 * 60000){ open(url); return; }
  MD.ws("tool_mobile_get_autologin_key", { privatetoken: s.privatetoken }).then(function(k){ AUTOLOGIN_AT = Date.now(); open(k.autologinurl + "?userid=" + s.userid + "&key=" + encodeURIComponent(k.key) + "&urltogo=" + encodeURIComponent(url)); }, function(){ open(url); });
}
(function(){
  var ref = document.getElementById("bRef"); if (!ref) return;
  var b = h("button", { class: ref.className, id: "bChrome", title: "افتح الموديل في Chrome", style: "font-size:13px" }, "🌐");
  b.onclick = openInChrome; ref.parentNode.insertBefore(b, ref);
})();
