/* ===== الإصدار ١١ (ب): السرعة، التصحيح المحفوظ والملاحظات، فتح كل نشاط هنا أو في الموقع، الامتحانات، الإشعار للطالب، التعبئة المسبقة ===== */

/* ---------- الرجوع إلى المكان نفسه + تنبيه التصحيح غير المحفوظ ---------- */
var SCROLLS = {}, GRADE_GUARD = null;
(function(){
  var _go = go;
  go = function(screen, arg, noPush){
    var prev = CUR;
    if (CUR) SCROLLS[CUR.s + JSON.stringify(CUR.a || "")] = window.scrollY;
    if (CUR && CUR.s === "mgrade" && GRADE_GUARD && screen !== "mgrade"){ var n = GRADE_GUARD.count(); if (n && confirm("لديك " + arNum(n) + " تعديلات غير محفوظة في التصحيح. أحفظها الآن؟")) GRADE_GUARD.save(); GRADE_GUARD = null; }
    var sameScreen = prev && prev.s === screen && JSON.stringify(prev.a || "") === JSON.stringify(arg || "");
    var r = _go(screen, arg, noPush);
    if (noPush || sameScreen){ var k = screen + JSON.stringify(arg || ""), y = SCROLLS[k]; if (y){ [0, 50, 150, 320, 650].forEach(function(t){ setTimeout(function(){ if (CUR && CUR.s === screen) window.scrollTo(0, y); }, t); }); } }
    return r;
  };
})();

/* ---------- الإعدادات الثابتة: تعليقات التغذية الراجعة في كل واجب ---------- */
(function(){
  var _mam = mdAddModule;
  mdAddModule = function(cid, sec, mod, o){ o.set = o.set || {}; if (mod === "assign") o.set.assignfeedback_comments_enabled = 1; return _mam(cid, sec, mod, o); };
})();
function enableComments(cid, cmid){
  return MD.page("/course/modedit.php?update=" + cmid + "&return=0").then(function(r){
    var F = MD.harvest(r, function(f){ return !!f.querySelector('input[name="_qf__mod_assign_mod_form"]'); });
    MD.setF(F, "assignfeedback_comments_enabled", "1");
    return MD.submit(F, "submitbutton2");
  });
}
STEPX.fbenable = function(s){ return enableComments(s.cid, s.cmid).then(function(){ return "فُعّلت التعليقات"; }); };
function commentsOn(a){ var c = (a.configs || []).filter(function(x){ return x.subtype === "assignfeedback" && x.plugin === "comments" && x.name === "enabled"; })[0]; return c ? c.value === "1" : null; }

/* ---------- التصحيح: حفظ على الهاتف + الجديد فقط + الملاحظات ---------- */
var FBS = {};
function fbStore(aid){ if (FBS[aid]) return Promise.resolve(FBS[aid]); return BIG.get("fb_" + aid).catch(function(){ return null; }).then(function(x){ FBS[aid] = x || {}; return FBS[aid]; }); }
function fbSave(aid){ BIG.set("fb_" + aid, FBS[aid] || {}); }
function minSub(s){ return { userid: s.userid, status: s.status, timemodified: s.timemodified, plugins: (s.plugins || []).map(function(p){ return { type: p.type, editorfields: (p.editorfields || []).map(function(e){ return { text: e.text }; }), fileareas: (p.fileareas || []).map(function(fa){ return { files: (fa.files || []).map(function(f){ return { filename: f.filename, fileurl: f.fileurl, filesize: f.filesize, mimetype: f.mimetype }; }) }; }) }; }) }; }
function gradeLoad(cid, cmid){
  return Promise.all([MD.ws("mod_assign_get_assignments", { courseids: [cid] }), students(cid)]).then(function(r){
    var a = (((r[0].courses || [])[0] || {}).assignments || []).filter(function(x){ return x.cmid === cmid; })[0];
    if (!a) throw new Error("لم أجد الواجب");
    var t = Date.now();
    return Promise.all([MD.ws("mod_assign_get_submissions", { assignmentids: [a.id] }), MD.ws("mod_assign_get_grades", { assignmentids: [a.id] }).catch(function(){ return { assignments: [] }; })]).then(function(x){
      return { t: t, a: { id: a.id, cmid: a.cmid, name: a.name, intro: a.intro, grade: a.grade, configs: (a.configs || []).filter(function(c){ return c.subtype === "assignfeedback"; }), duedate: a.duedate },
        users: r[1].map(function(u){ return { id: u.id, fullname: u.fullname, idnumber: u.idnumber, username: u.username }; }),
        subs: (((x[0].assignments || [])[0] || {}).submissions || []).map(minSub), grades: (((x[1].assignments || [])[0] || {}).grades || []).map(function(g){ return { userid: g.userid, grade: g.grade, timemodified: g.timemodified }; }) };
    });
  });
}
function gradeDelta(D){
  var since = Math.floor(D.t / 1000) - 120, t = Date.now();
  return Promise.all([MD.ws("mod_assign_get_submissions", { assignmentids: [D.a.id], since: since }), MD.ws("mod_assign_get_grades", { assignmentids: [D.a.id], since: since }).catch(function(){ return { assignments: [] }; })]).then(function(x){
    var ns = (((x[0].assignments || [])[0] || {}).submissions || []).map(minSub), ng = (((x[1].assignments || [])[0] || {}).grades || []);
    var ch = 0;
    ns.forEach(function(s){ var i = D.subs.map(function(y){ return y.userid; }).indexOf(s.userid); if (i > -1){ if (D.subs[i].timemodified !== s.timemodified || D.subs[i].status !== s.status){ D.subs[i] = s; ch++; } } else { D.subs.push(s); ch++; } });
    ng.forEach(function(g){ var i = D.grades.map(function(y){ return y.userid; }).indexOf(g.userid); var o = { userid: g.userid, grade: g.grade, timemodified: g.timemodified }; if (i > -1){ if (D.grades[i].grade !== g.grade){ D.grades[i] = o; ch++; } } else { D.grades.push(o); ch++; } });
    D.t = t; return ch;
  });
}
function gradeCache(cmid, D){ BIG.set("gr_" + cmid, D); }
SCREENS.mgrade = function(arg){
  var cid = arg.courseid, cmid = arg.cmid, token = CUR;
  $("ttl").textContent = "تصحيح الواجب";
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  BIG.get("gr_" + cmid).catch(function(){ return null; }).then(function(D){
    if (D){
      render(D, "");
      if (Date.now() - D.t > 3 * 3600000 && !arg._full){ gradeLoad(cid, cmid).then(function(N){ gradeCache(cmid, N); if (CUR === token) render(N, "حُدّث تلقائياً"); }, function(){ note("لا اتصال – تعرض بيانات " + ago(D.t)); }); }
      else gradeDelta(D).then(function(n){ gradeCache(cmid, D); if (CUR !== token) return; if (n) render(D, "وصل " + arNum(n) + " جديد"); else note("محدّث ✓"); }, function(){ note("لا اتصال – تعرض بيانات " + ago(D.t)); });
    } else gradeLoad(cid, cmid).then(function(N){ gradeCache(cmid, N); if (CUR === token) render(N, ""); }, function(e){ if (CUR === token) m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
  });
  function note(t){ var s = document.getElementById("gNote"); if (s) s.textContent = t; }
  function render(D, msg){
    logView("mod_assign_view_grading_table", { assignid: D.a.id });
    fbStore(D.a.id).then(function(FB){ draw(D, FB, msg); });
  }
  function draw(D, FB, msg){
    if (CUR !== token) return;
    var a = D.a, maxg = a.grade > 0 ? a.grade : 10, seenKey = "gseen_" + a.id, lastSeen = PREF.get(seenKey, 0), cOn = commentsOn(a);
    PREF.set(seenKey, Date.now());
    var gmap = {}; D.grades.forEach(function(g){ if (g.grade !== null && +g.grade >= 0) gmap[g.userid] = +g.grade; });
    var rows = D.users.map(function(u){
      var s = D.subs.filter(function(x){ return x.userid === u.id; })[0];
      var done = !!(s && s.status === "submitted"), gv = gmap[u.id] != null ? gmap[u.id] : null;
      return { u: u, sub: s, done: done, graded: gv != null, g0: gv, fb0: FB[u.id] || "", p: subParts(s), isNew: !!(s && done && s.timemodified * 1000 > lastSeen && lastSeen), el: null, sugg: null };
    });
    var rank = function(x){ return x.done && !x.graded ? 0 : x.graded ? 1 : 2; };
    rows.sort(function(x, y){ return rank(x) - rank(y) || ((y.sub && y.sub.timemodified) || 0) - ((x.sub && x.sub.timemodified) || 0); });
    var nW = rows.filter(function(x){ return x.done && !x.graded; }).length, nD = rows.filter(function(x){ return x.done; }).length, nG = rows.filter(function(x){ return x.graded; }).length;
    m.innerHTML = "";
    var hd = h("div", { class: "card" }, '<h2>' + esc(a.name) + '</h2><div class="mut" id="gNote">' + esc(msg || ("آخر تحديث " + ago(D.t))) + '</div><div class="stat" id="gStat"></div>');
    m.appendChild(hd);
    function refreshStat(){ var w = rows.filter(function(x){ return x.done && !x.graded; }).length, dd = rows.filter(function(x){ return x.done; }).length, gg = rows.filter(function(x){ return x.graded; }).length; var st = document.getElementById("gStat"); if (st) st.innerHTML = '<div><b style="color:#9a5b00">' + arNum(w) + '</b><span>بانتظار التصحيح</span></div><div><b>' + arNum(dd) + '/' + arNum(rows.length) + '</b><span>سلّم</span></div><div><b style="color:#1d6b3a">' + arNum(gg) + '</b><span>مصحَّح</span></div><div><b>' + arNum(maxg) + '</b><span>الدرجة القصوى</span></div>'; }
    refreshStat();
    if (cOn === false){
      var al = h("div", { class: "alert" }, "الملاحظات لن تُحفظ: «تعليقات التغذية الراجعة» مغلقة في هذا الواجب. ");
      al.appendChild(btn("فعّلها الآن", "pri", function(){ busy(true, "يفعّل التعليقات…"); enableComments(cid, cmid).then(function(){ busy(false); (a.configs = a.configs.filter(function(c){ return !(c.plugin === "comments" && c.name === "enabled"); })).push({ subtype: "assignfeedback", plugin: "comments", name: "enabled", value: "1" }); gradeCache(cmid, D); toast("فُعّلت تعليقات التغذية الراجعة");
        var pend = rows.filter(function(x){ return x.graded && FB[x.u.id]; });
        if (pend.length && confirm("هناك " + arNum(pend.length) + " ملاحظة حُفظت سابقاً على هاتفك ولم تصل للموقع. أعيد إرسالها الآن؟")) TASK.start("إعادة إرسال الملاحظات: " + a.name, pend.map(function(x){ return { type: "gsave", label: x.u.fullname, spec: { aid: a.id, uid: x.u.id, grade: x.g0, fb: FB[x.u.id] } }; }), {});
        draw(D, FB, "فُعّلت التعليقات"); }, function(e){ busy(false); alert(e.message); }); }));
      hd.appendChild(al);
    }
    var tools = h("div", { class: "tools" });
    tools.appendChild(btn("اقترح الدرجات", "pri", function(){ runAll("grade"); }));
    tools.appendChild(btn("اقترح الملاحظات", "pri", function(){ runAll("fb"); }));
    tools.appendChild(btn("الاثنين معاً", "pri", function(){ runAll("both"); }));
    tools.appendChild(btn("اقترح واحفظ مباشرة", "", function(){ runAll("both", true); }));
    tools.appendChild(btn("صحّح من الموقع", "", function(){ openInApp(MD.base() + "/mod/assign/view.php?id=" + cmid + "&action=grading"); }));
    tools.appendChild(btn("حدّث", "", function(){ arg._full = true; BIG.del("gr_" + cmid); SCREENS.mgrade(arg); }));
    hd.appendChild(tools);
    var prog = h("div", { class: "mut", style: "min-height:1.2em" }); hd.appendChild(prog);
    var f = rows.some(function(x){ return x.done && !x.graded; }) ? "wait" : PREF.get("gF2", "all");
    if (arg.uid) f = "all";
    var FL = [["wait","بانتظار التصحيح"],["done","المسلّمون"],["graded","المصحَّحون"],["none","لم يسلّموا"],["all","الكل"]];
    var chips = h("div", { class: "row", style: "flex-wrap:wrap" }); hd.appendChild(chips);
    /* الشريط الثابت */
    var bar = h("div", { style: "position:sticky;top:0;z-index:5;background:var(--bg);padding:6px 0;display:flex;gap:6px;flex-wrap:wrap" });
    var accB = btn("", "pri", function(){ var l = rows.filter(function(x){ return x.sugg; }); if (!l.length){ toast("لا توجد اقتراحات"); return; } if (!confirm("قبول " + arNum(l.length) + " اقتراحاً وحفظها في الموديل؟")) return; saveList(l); });
    var savB = btn("", "", function(){ var l = dirtyRows(); if (!l.length){ toast("لا توجد تغييرات"); return; } if (!confirm("حفظ " + arNum(l.length) + " تعديلاً (الدرجات والملاحظات)؟")) return; saveList(l); });
    var rejB = btn("رفض كل الاقتراحات", "", function(){ rows.forEach(function(x){ if (x.sugg) reject(x); }); upd(); });
    bar.appendChild(accB); bar.appendChild(savB); bar.appendChild(rejB);
    m.appendChild(bar);
    var list = h("div"); m.appendChild(list);
    function dirtyRows(){ return rows.filter(function(x){ if (!x.el) return false; var g = x.el.gi.value, fb = x.el.fb.value; return (g !== "" && +g !== x.g0) || (fb !== x.fb0 && (g !== "" || x.g0 != null)); }); }
    function upd(){ var s = rows.filter(function(x){ return x.sugg; }).length, d = dirtyRows().length; accB.textContent = "قبول كل الاقتراحات وحفظها (" + arNum(s) + ")"; savB.textContent = "احفظ الكل (" + arNum(d) + ")"; bar.style.display = s || d ? "flex" : "none"; }
    GRADE_GUARD = { count: function(){ return dirtyRows().length; }, save: function(){ saveList(dirtyRows(), true); } };
    function gradeOf(x){ var g = x.el.gi.value; return g !== "" ? +g : x.g0; }
    function saveList(l, quiet){
      var noG = l.filter(function(x){ return gradeOf(x) == null; }); if (noG.length && !quiet) toast(arNum(noG.length) + " طالباً لهم ملاحظة بلا درجة، لم يُحفظوا");
      l = l.filter(function(x){ return gradeOf(x) != null; }); if (!l.length) return;
      var bad = l.filter(function(x){ var g = gradeOf(x); return g < 0 || g > maxg; }); if (bad.length){ alert("درجة غير صحيحة لـ " + bad[0].u.fullname); return; }
      TASK.start("حفظ التصحيح: " + a.name, l.map(function(x){ return { type: "gsave", label: x.u.fullname, spec: { aid: a.id, uid: x.u.id, grade: gradeOf(x), fb: x.el.fb.value, cmid: cmid } }; }), { done: function(o){ o.steps.forEach(function(s){ if (s.status !== "ok") return; var x = rows.filter(function(r){ return r.u.id === s.spec.uid; })[0]; if (x) markSaved(x, s.spec.grade, s.spec.fb); }); upd(); } });
    }
    function markSaved(x, g, fb){
      x.g0 = g; x.fb0 = fb; x.graded = true; x.sugg = null; FB[x.u.id] = fb; fbSave(a.id);
      var gi = D.grades.filter(function(y){ return y.userid === x.u.id; })[0]; if (gi) gi.grade = String(g); else D.grades.push({ userid: x.u.id, grade: String(g), timemodified: Math.floor(Date.now() / 1000) }); gradeCache(cmid, D);
      suggClear(a.id, x.u.id);
      atrackSetGrade(cid, a.id, x.u.id, g);
      if (x.el){ x.el.gi.style.background = ""; x.el.fb.style.background = ""; x.el.tag.textContent = "مصحَّح ✓"; x.el.c.style.background = "#eef8f1"; x.el.c.style.borderColor = "#b9e0c5"; x.el.st.textContent = cOn === false && fb ? "⚠ حُفظت الدرجة فقط: التعليقات مغلقة في الواجب" : "حُفظت الدرجة" + (fb ? " والملاحظة" : ""); x.el.sug(); }
      refreshStat();
    }
    function reject(x){ x.sugg = null; x.el.gi.value = x.g0 != null ? x.g0 : ""; x.el.fb.value = x.fb0; x.el.gi.style.background = ""; x.el.fb.style.background = ""; x.el.st.textContent = "رُفض الاقتراح"; x.el.sug(); }
    var running = null;
    function runAll(mode, autoSave){
      if (running){ toast("الاقتراح جارٍ"); return; }
      var l = rows.filter(function(x){ return x.done && x.p.text && (autoSave || mode === "fb" ? true : !x.graded); });
      if (autoSave) l = l.filter(function(x){ return !x.graded; });
      if (!l.length){ toast("لا توجد تسليمات مناسبة"); return; }
      if (autoSave && !confirm("سيقترح الذكاء الدرجات والملاحظات لـ " + arNum(l.length) + " تسليماً غير مصحَّح، ثم تُحفظ مباشرة دون مراجعة. متابعة؟")) return;
      var i = 0; running = { stop: false };
      var stopB = btn("إيقاف", "", function(){ running.stop = true; }); tools.appendChild(stopB);
      (function nx(){
        if (running.stop || i >= l.length){ running = null; stopB.remove(); prog.textContent = "انتهى الاقتراح: " + arNum(i) + " من " + arNum(l.length); if (autoSave) saveList(l.filter(function(x){ return x.sugg; }), true); return; }
        var x = l[i++]; prog.textContent = "يقترح لـ " + x.u.fullname + " (" + arNum(i) + " من " + arNum(l.length) + ")…";
        suggest(x, mode).then(nx, nx);
      })();
    }
    function applySugg(x, mode){ var el = x.el || card(x); var g = x.sugg; if (mode !== "fb" && g.g != null){ el.gi.value = g.g; el.gi.style.background = "#fff3cd"; } if (mode !== "grade"){ el.fb.value = g.fb; el.fb.style.background = "#fff3cd"; } el.st.innerHTML = (mode === "fb" ? "ملاحظة مقترحة" : "مقترح: <b>" + arNum(g.g) + "</b>") + (g.why ? " – " + esc(g.why) : "") + (g.saved ? " • محفوظ على الهاتف" : ""); el.sug(); upd(); }
    function suggest(x, mode){
      mode = mode || x.mode || "both"; x.mode = mode;
      var el = card(x); el.st.textContent = "… يقيّم الذكاء الاصطناعي";
      function ask(tries){
        return Promise.all(x.p.files.slice(0, 4).map(fileForAI)).then(function(fp){
          var parts = [{ text: "نص الواجب:\n" + htmlText(a.intro || "") + "\n\nإجابة طالب واحد (دون اسمه)" + (x.p.text ? ":\n" + x.p.text : " في الملفات المرفقة.") + "\n\nالدرجة القصوى " + maxg + ". قيّم هذه الإجابة وحدها بإنصاف وفق نص الواجب، واكتب ملاحظة قصيرة مشجعة ومفيدة للطالب. أخرج JSON: {\"grade\":رقم,\"feedback\":\"ملاحظة للطالب\",\"reason\":\"سبب مختصر للمعلم\"}" }].concat(fp.filter(Boolean));
          if (!x.p.text && parts.length === 1) throw new Error("التسليم صورة أو ملف، والذكاء يقرأ النصوص فقط. صحّحه يدوياً");
          return aiCall(parts, { temp: 0.2 });
        }).catch(function(e){ if (tries > 0 && typeof TRANSIENT !== "undefined" && TRANSIENT.test(e.message || "")){ el.st.textContent = "تعثّر الاتصال، يعيد المحاولة…"; return new Promise(function(r){ setTimeout(r, 4000); }).then(function(){ return ask(tries - 1); }); } throw e; });
      }
      return ask(3).then(function(res){
        var gr = Math.max(0, Math.min(maxg, Math.round((+res.grade || 0) * 2) / 2));
        x.sugg = { g: gr, fb: clean(res.feedback || ""), why: clean(res.reason || "") };
        suggSave(a.id, x.u.id, x.sugg); x.sugg.saved = true;
        applySugg(x, mode);
      }, function(e){ el.st.textContent = "✗ " + e.message; });
    }
    function card(x){
      if (x.el) return x.el;
      var bg = x.done && !x.graded ? "#fff8e6" : x.graded ? "#eef8f1" : "#f6f6f8", bc = x.done && !x.graded ? "#f2d48a" : x.graded ? "#b9e0c5" : "#e5e5ea";
      var c = h("div", { class: "q", id: "gu" + x.u.id, style: "background:" + bg + ";border:1.5px solid " + bc + (x.done ? "" : ";opacity:.75") });
      var tag = h("span", { class: "tag" }, x.graded ? "مصحَّح ✓" : x.done ? "بانتظار التصحيح" : "لم يسلّم");
      var t = h("div", { class: "qt" }, esc(x.u.fullname) + " "); t.appendChild(tag); if (x.isNew) t.appendChild(h("span", { class: "tag", style: "background:#c9862b;color:#fff;margin-inline-start:4px" }, "جديد")); c.appendChild(t);
      if (x.sub && x.done) c.appendChild(h("div", { class: "mut", style: "font-size:12px" }, "سلّم " + ago(x.sub.timemodified * 1000)));
      if (x.p.text) c.appendChild(h("div", { class: "out", style: "font-size:14px;background:#fff;padding:6px;border-radius:8px;white-space:pre-wrap" }, esc(x.p.text)));
      x.p.files.forEach(function(fl){ var fb = h("button", { class: "cp", style: "margin:4px" }, "📎 " + esc(fl.filename)); fb.onclick = function(){ LIB.fromMoodle(Object.assign({}, fl, { mimetype: mimeOf(fl.filename, fl.mimetype) }), { course: "تسليمات", section: a.name, view: true }); }; c.appendChild(fb); });
      var gi = h("input", { type: "number", step: "0.5", min: "0", max: String(maxg), value: x.g0 != null ? x.g0 : "", style: "width:90px;border:1px solid var(--line);border-radius:8px;padding:6px" });
      var fb2 = h("textarea", { rows: "2", placeholder: cOn === false ? "الملاحظات مغلقة في هذا الواجب" : "ملاحظة للطالب", style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:6px;margin-top:6px" }); fb2.value = x.fb0;
      gi.oninput = fb2.oninput = upd;
      var row = h("div", { class: "row", style: "margin-top:6px;flex-wrap:wrap" }, '<span>الدرجة من ' + arNum(maxg) + '</span>'); row.appendChild(gi);
      var sb = null; if (x.done && x.p.text){ sb = btn("اقترح", "", function(){ suggest(x); }); row.appendChild(sb); }
      var accOne = btn("قبول وحفظ", "pri", function(){ saveOne(); }), rejOne = btn("رفض", "", function(){ reject(x); upd(); });
      row.appendChild(accOne); row.appendChild(rejOne);
      var saveB = btn("حفظ", "", function(){ saveOne(); }); row.appendChild(saveB);
      row.appendChild(btn("صحّحه في الموقع", "", function(){ openInApp(MD.base() + "/mod/assign/view.php?id=" + cmid + "&action=grader&userid=" + x.u.id); }));
      function saveOne(){
        var g = gi.value !== "" ? +gi.value : x.g0; if (g == null){ toast("اكتب الدرجة"); return; } if (g < 0 || g > maxg){ toast("الدرجة خارج المدى"); return; }
        /* يُحفظ على الهاتف فوراً عبر نظام المهام، ويُرفع في الخلفية ويعيد المحاولة عند تعثّر النت */
        suggSave(a.id, x.u.id, { g: g, fb: fb2.value });
        TASK.start("حفظ تصحيح: " + x.u.fullname, [{ type: "gsave", label: x.u.fullname, spec: { aid: a.id, uid: x.u.id, grade: g, fb: fb2.value, cmid: cmid } }], { done: function(o){ if (o.steps[0].status === "ok"){ markSaved(x, g, fb2.value); upd(); } } });
        x.el.st.textContent = "يُحفظ ويُرفع…";
      }
      var st = h("div", { class: "mut", style: "font-size:13px;margin-top:4px" });
      c.appendChild(row); c.appendChild(fb2); c.appendChild(st);
      x.el = { c: c, gi: gi, fb: fb2, st: st, tag: tag, sug: function(){ var on = !!x.sugg; accOne.style.display = rejOne.style.display = on ? "" : "none"; if (sb) sb.textContent = on || x.mode ? "أعد الاقتراح" : "اقترح"; } };
      x.el.sug();
      return x.el;
    }
    function drawList(){
      chips.innerHTML = ""; FL.forEach(function(k){ var n = rows.filter(function(x){ return match(x, k[0]); }).length; var b = h("button", { class: "chip" + (f === k[0] ? " on" : "") }, k[1] + " " + arNum(n)); b.onclick = function(){ f = k[0]; PREF.set("gF2", f); drawList(); }; chips.appendChild(b); });
      list.innerHTML = "";
      rows.filter(function(x){ return match(x, f); }).forEach(function(x){ list.appendChild(card(x).c); });
      upd();
    }
    function match(x, k){ return k === "all" || (k === "done" && x.done) || (k === "wait" && x.done && !x.graded) || (k === "graded" && x.graded) || (k === "none" && !x.done); }
    drawList();
    /* استعادة اقتراحات الذكاء المحفوظة على الهاتف (لا تضيع عند الخروج أو التحديث) */
    suggLoad(a.id).then(function(mp){ if (CUR !== token || !mp) return; var restored = 0; rows.forEach(function(x){ var g = mp[x.u.id]; if (g && !x.graded && !x.sugg){ x.sugg = Object.assign({ saved: true }, g); x.mode = "both"; applySugg(x, "both"); restored++; } }); if (restored){ var nn = document.getElementById("gNote"); if (nn) nn.textContent = (nn.textContent || "") + " • استُعيد " + arNum(restored) + " اقتراحاً محفوظاً"; drawList(); } });
    if (arg.uid){ var tgt = document.getElementById("gu" + arg.uid); if (tgt){ tgt.style.outline = "3px solid #f2b84b"; setTimeout(function(){ tgt.scrollIntoView({ block: "center" }); }, 200); } }
    /* ملاحظات الموقع للطلاب المصحَّحين (في الخلفية) */
    var need = rows.filter(function(x){ return x.graded && !x.fb0; }).slice(0, 60), qi = 0;
    function pull(){ if (CUR !== token || qi >= need.length) return; var x = need[qi++];
      MD.ws("mod_assign_get_submission_status", { assignid: a.id, userid: x.u.id }).then(function(r){ var txt = ""; (((r.feedback || {}).plugins) || []).forEach(function(p){ if (p.type === "comments") (p.editorfields || []).forEach(function(e){ txt += htmlText(e.text || ""); }); }); if (txt){ FB[x.u.id] = txt; x.fb0 = txt; if (x.el && !x.el.fb.value) x.el.fb.value = txt; } }, function(){}).then(function(){ if (qi % 10 === 0) fbSave(a.id); pull(); }); }
    if (cOn !== false){ pull(); pull(); setTimeout(function(){ fbSave(a.id); }, 15000); }
  }
};
/* حفظ الدرجة: تحذير إن كانت التعليقات مغلقة */
(function(){
  var _g = STEPX.gsave;
  STEPX.gsave = function(s, step){ return _g(s, step).then(function(r){ if (s.fb){ (FBS[s.aid] = FBS[s.aid] || {})[s.uid] = s.fb; fbSave(s.aid); } return r; }); };
})();

/* ---------- فتح كل نشاط: هنا أو في الموقع ---------- */
SCREENS.mforum1 = function(a){
  $("ttl").textContent = "المنتدى";
  logView("core_course_view_course", { courseid: a.cid });
  cview("fo" + a.cid, function(){ return forumsLoad(a.cid); }, function(D){ var l = D.filter(function(f){ return f.cmid === a.cmid; }); forumsRender(a.cid, l.length ? l : D); if (l[0]) logView("mod_forum_view_forum", { forumid: l[0].id }); }, { cids: [a.cid] });
};
(function(){
  var _mx = modExtras;
  modExtras = function(md, c, s, bd){
    _mx(md, c, s, bd);
    var tools = bd.lastChild; if (!tools || !tools.classList || !tools.classList.contains("row")) return;
    var site = MD.base() + "/mod/" + md.modname + "/view.php?id=" + md.id, hasSite = false;
    Array.prototype.forEach.call(tools.querySelectorAll("button"), function(b){
      var t = b.textContent;
      if (t === "في الموقع") hasSite = true;
      if (t === "الردود" && md.modname === "forum") b.remove();
      if (t === "افتح الواجب" || t === "افتح الاختبار") b.textContent = "افتح هنا";
    });
    if (md.modname === "forum") tools.insertBefore(btn("افتح هنا", "pri", function(){ go("mforum1", { cid: c.id, cmid: md.id }); }), tools.firstChild);
    if (md.modname === "resource") (md.contents || []).forEach(function(f){ if (/\.pdf$/i.test(f.filename) || /pdf/.test(f.mimetype || "")) tools.appendChild(btn("أنشئ درساً من «" + f.filename.slice(0, 18) + "»", "", function(){ LIB.fromMoodle(Object.assign({}, f, { mimetype: "application/pdf" }), { course: c.name, section: s.name }).then(function(item){ if (item) lessonFromLib(item); }); })); });
    if (!hasSite && md.modname !== "label") tools.appendChild(btn("في الموقع", "", function(){ openInApp(site); }));
  };
})();

/* ---------- الامتحانات الشهرية: صفحة الموقع أولاً + قراءة النتائج بطريقة بديلة ---------- */
(function(){
  var _ed = examData;
  examData = function(cids){
    return MD.courses().then(function(cs){
      cs = cs.filter(function(c){ return !cids || cids.indexOf(c.id) > -1; });
      return Promise.all(cs.map(function(c){
        return MD.contents(c.id).then(function(secs){
          var qz = []; secs.forEach(function(s){ if (!EXAM_RE.test(s.name || "")) return; (s.modules || []).forEach(function(m){ if (m.modname === "quiz") qz.push({ cmid: m.id, inst: m.instance, name: m.name, sec: s.name, visible: m.visible }); }); });
          if (!qz.length) return { c: { id: c.id, name: c.name }, qz: [], users: [], done: {} };
          return students(c.id).then(function(us){
            var users = us.map(function(u){ return { id: u.id, fullname: u.fullname, idnumber: u.idnumber, username: u.username }; }), done = {};
            return MD.ws("gradereport_user_get_grade_items", { courseid: c.id }).then(function(r){
              (r.usergrades || []).forEach(function(u){ (u.gradeitems || []).forEach(function(it){ if (it.itemmodule === "quiz" && it.graderaw != null) done[it.iteminstance + ":" + u.userid] = it.graderaw; }); });
            }, function(){
              /* بديل: أفضل درجة لكل طالب في كل اختبار */
              var jobs = []; qz.forEach(function(q){ users.forEach(function(u){ jobs.push([q, u]); }); });
              var i = 0;
              function worker(){ if (i >= jobs.length) return Promise.resolve(); var j = jobs[i++]; return MD.ws("mod_quiz_get_user_best_grade", { quizid: j[0].inst, userid: j[1].id }).then(function(g){ if (g && g.hasgrade) done[j[0].inst + ":" + j[1].id] = g.grade; }, function(){}).then(worker); }
              return Promise.all([worker(), worker(), worker(), worker()]);
            }).then(function(){ return { c: { id: c.id, name: c.name }, qz: qz, users: users, done: done }; });
          });
        });
      }));
    });
  };
  var _ex = SCREENS.mexams;
  SCREENS.mexams = function(cid){
    _ex(cid);
    setTimeout(function(){
      var t = $("main").querySelector(".card .tools"); if (!t) return;
      var b = Array.prototype.filter.call(t.querySelectorAll("button"), function(x){ return /في الموقع/.test(x.textContent); })[0]; if (b) b.remove();
      var nb = btn("متابعة الامتحانات الشهرية (صفحة الموقع)", "pri", function(){ if (cid) siteExamReport(cid); else MD.courses().then(function(cs){ if (cs[0]) siteExamReport(cs[0].id); }); });
      t.insertBefore(nb, t.firstChild);
    }, 400);
  };
})();
/* زر الشعبة يفتح صفحة الموقع مباشرة، والتفاصيل داخل التطبيق خيار ثانٍ */
(function(){
  var _cs = cacheStrip;
  cacheStrip = function(hd, cid){
    _cs(hd, cid);
    Array.prototype.forEach.call(hd.querySelectorAll("button"), function(b){ if (b.textContent === "الامتحانات الشهرية"){ b.textContent = "متابعة الامتحانات الشهرية"; b.onclick = function(){ siteExamReport(cid); }; b.parentNode.insertBefore(btn("الامتحانات في التطبيق", "", function(){ go("mexams", cid); }), b.nextSibling); } });
  };
})();

/* ---------- الإشعار يفتح الواجب والطالب مباشرة ---------- */
function openFromNotif(o){
  var x = null; try { x = JSON.parse(o); } catch(e){}
  if (!x || !x.s){ go(o || "moodle"); return; }
  if (!MD.logged()){ go("moodle"); return; }
  if (x.s === "mgrade") go("mgrade", { courseid: x.cid, cmid: x.cmid, uid: x.uid || null });
  else if (x.s === "mquiz") go("mquiz", { cid: x.cid, cmid: x.cmid });
  else if (x.s === "mforum1") go("mforum1", { cid: x.cid, cmid: x.cmid });
  else go("moodle");
}

/* ---------- التعبئة المسبقة في الخلفية (على الواي فاي فقط) ---------- */
var PRE = { state: "", n: 0, tot: 0, running: false };
function netType(){ try { return window.MTA && MTA.netType ? MTA.netType() : "wifi"; } catch(e){ return "wifi"; } }
function prefetch(force){
  if (PRE.running || !MD.logged()) return;
  if (netType() !== "wifi" && !force) return;
  if (!force && Date.now() - PREF.get("preAt", 0) < 3 * 3600000) return;
  PRE.running = true;
  function idle(){ return new Promise(function(res){ (function w(){ if (TASK.cur && TASK.cur.state === "run") setTimeout(w, 3000); else res(); })(); }); }
  function step(fn){ return idle().then(fn).catch(function(){}); }
  MD.courses(true).then(function(cs){
    PRE.tot = cs.length; PRE.n = 0; paintPre();
    var c = Promise.resolve();
    cs.forEach(function(co){
      c = c.then(function(){ return step(function(){ return MD.contents(co.id, true); }); })
        .then(function(){ return step(function(){ return atrackLoad(co.id).then(function(d){ return BIG.set("cv_at" + co.id, { t: Date.now(), data: d }); }); }); })
        .then(function(){ return step(function(){ return forumsLoad(co.id).then(function(d){ return BIG.set("cv_fo" + co.id, { t: Date.now(), data: d }); }); }); })
        .then(function(){ return step(function(){ return MD.contents(co.id).then(function(secs){
          var as = []; secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === "assign") as.push(m.id); }); });
          var cc = Promise.resolve(); as.forEach(function(cm){ cc = cc.then(function(){ return step(function(){ return BIG.get("gr_" + cm).then(function(D){ if (D && Date.now() - D.t < 3 * 3600000) return; return gradeLoad(co.id, cm).then(function(N){ gradeCache(cm, N); }); }); }); }); });
          return cc; }); }); })
        .then(function(){ PRE.n++; paintPre(); });
    });
    return c;
  }).then(function(){ PREF.set("preAt", Date.now()); PRE.running = false; PRE.state = "done"; paintPre(); }, function(){ PRE.running = false; });
}
function paintPre(){ var el = document.getElementById("preInd"); if (!el) return; el.textContent = PRE.running ? "يجهّز الشعب في الخلفية: " + arNum(PRE.n) + " من " + arNum(PRE.tot) + "…" : (PREF.get("preAt", 0) ? "جاهز ✓ – جُهّز " + ago(PREF.get("preAt", 0)) : ""); }
(function(){
  var _h = SCREENS.home;
  SCREENS.home = function(){ _h(); var c = $("main").querySelector(".tiles"); if (c){ var ind = h("div", { id: "preInd", class: "mut", style: "font-size:12.5px;margin-top:8px" }); c.parentNode.appendChild(ind); paintPre(); } };
})();
setTimeout(function(){ prefetch(false); }, 9000);
setInterval(function(){ prefetch(false); }, 20 * 60000);
