/* ===== أنواع التقارير (بالأخضر والأحمر)، التقارير المحفوظة، كشوف الشعب، كلمات مرور الطلاب ===== */
var REPORTS = [
  { id: "status", name: "الاختبارات والواجبات والمشاركة (ملوّن)", fns: ["gradereport_user_get_grade_items", "core_enrol_get_enrolled_users"], desc: "من حلّ ومن لم يحلّ ومن لم يشارك" },
  { id: "roster", name: "كشف الطلاب", fns: ["core_enrol_get_enrolled_users"], desc: "الاسم، اسم المستخدم، الهوية، البريد، آخر دخول" },
  { id: "grades", name: "الدرجات التفصيلية", fns: ["gradereport_user_get_grade_items"], desc: "كل الدرجات لكل طالب" },
  { id: "subs", name: "تسليمات الواجبات", fns: ["mod_assign_get_assignments", "mod_assign_get_submissions"], desc: "من سلّم ومن لم يسلّم لكل واجب" },
  { id: "completion", name: "إكمال الأنشطة", fns: ["core_completion_get_activities_completion_status"], desc: "عدد الأنشطة المكتملة لكل طالب" },
  { id: "forum", name: "مشاركات المنتديات", fns: ["mod_forum_get_forums_by_courses", "mod_forum_get_forum_discussions", "mod_forum_get_discussion_posts"], desc: "عدد المواضيع والردود لكل طالب" },
  { id: "access", name: "آخر دخول والمشاركة", fns: ["core_enrol_get_enrolled_users"], desc: "من دخل المقرر ومتى، ومن لم يدخل أبداً" }
];
var REPPERM = {};
function repPerm(r, cid){
  var key = r.id + ":" + cid; if (REPPERM[key] != null) return Promise.resolve(REPPERM[key]);
  var probe = { status: function(){ return MD.ws("gradereport_user_get_grade_items", { courseid: cid }); }, roster: function(){ return MD.ws("core_enrol_get_enrolled_users", { courseid: cid, options: [{ name: "limitnumber", value: 1 }] }); },
    grades: function(){ return MD.ws("gradereport_user_get_grade_items", { courseid: cid }); }, subs: function(){ return MD.ws("mod_assign_get_assignments", { courseids: [cid] }); },
    completion: function(){ return MD.ws("core_enrol_get_enrolled_users", { courseid: cid, options: [{ name: "limitnumber", value: 1 }] }).then(function(u){ var s = u.filter(function(x){ return (x.roles || []).some(function(y){ return y.shortname === "student"; }); })[0] || u[0]; return s ? MD.ws("core_completion_get_activities_completion_status", { courseid: cid, userid: s.id }) : null; }); },
    forum: function(){ return MD.ws("mod_forum_get_forums_by_courses", { courseids: [cid] }); }, access: function(){ return MD.ws("core_enrol_get_enrolled_users", { courseid: cid, options: [{ name: "limitnumber", value: 1 }] }); } }[r.id];
  var fl = (MD.st().functions || null);
  if (fl && r.fns.some(function(f){ return fl.indexOf(f) < 0; })){ REPPERM[key] = false; return Promise.resolve(false); }
  return probe().then(function(){ REPPERM[key] = true; return true; }, function(){ REPPERM[key] = false; return false; });
}
(function(){ /* حفظ قائمة الوظائف المتاحة عند الدخول */
  var _l = MD.login; MD.login = function(a, b, c){ return _l(a, b, c).then(function(r){ return MD.ws("core_webservice_get_site_info", {}).then(function(i){ var s = MD.st(); s.functions = (i.functions || []).map(function(f){ return f.name; }); DB.set("moodle", s); return r; }, function(){ return r; }); }); };
})();
function students(cid){ return MD.ws("core_enrol_get_enrolled_users", { courseid: cid }).then(function(u){ return u.filter(function(x){ return (x.roles || []).some(function(r){ return r.shortname === "student"; }); }); }); }
function dt(ts){ return ts ? new Date(ts * 1000).toLocaleString("ar", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "لم يدخل"; }

/* تنفيذ تقرير → جدول */
function runReport(id, cids){
  if (id === "status"){ go("mreport", { courses: cids }); return; }
  var R = REPORTS.filter(function(r){ return r.id === id; })[0];
  busy(true, "يجلب «" + R.name + "»…");
  MD.courses().then(function(cs){
    var cname = function(cid){ var c = cs.filter(function(x){ return x.id === cid; })[0]; return c ? c.name : cid; };
    return Promise.all(cids.map(function(cid){ return buildRep(id, cid, cname(cid)); })).then(function(parts){
      var cols = parts[0].cols; parts.forEach(function(p){ p.cols.forEach(function(c){ if (cols.indexOf(c) < 0) cols.push(c); }); });
      var rows = [], colors = {}; parts.forEach(function(p){ rows = rows.concat(p.rows); Object.assign(colors, p.colors || {}); });
      busy(false);
      go("rview", { view: { cols: cols, rows: rows, colors: colors, title: R.name + (cids.length === 1 ? " – " + cname(cids[0]) : "") }, kind: id, legend: parts[0].legend });
    });
  }).catch(function(e){ busy(false); alert(e.message); });
}
function baseRow(u, cid, cname){ var cr = matchClassRow(u); return { __id: cid + ":" + u.id, __uid: u.id, __cid: cid, "الاسم": u.fullname, "الشعبة": cname, "الهوية": u.idnumber || (cr && cr.id) || "", "الهاتف": (cr && cr.phone) || u.phone1 || u.phone2 || "", __first: (cr && cr.first) || splitName(u.fullname).first, __last: (cr && cr.last) || splitName(u.fullname).last }; }
function buildRep(id, cid, cname){
  if (id === "roster" || id === "access") return students(cid).then(function(us){
    var rows = us.map(function(u){ var r = baseRow(u, cid, cname); r["اسم المستخدم"] = u.username || ""; r["البريد"] = u.email || ""; r["آخر دخول للمقرر"] = dt(u.lastcourseaccess); r["آخر دخول للموقع"] = dt(u.lastaccess); return r; });
    var colors = {}; rows.forEach(function(r, i){ if (!us[i].lastcourseaccess) colors[r.__id] = "gray"; });
    return { cols: id === "roster" ? ["الاسم","اسم المستخدم","الهوية","البريد","الهاتف","الشعبة","آخر دخول للمقرر"] : ["الاسم","الشعبة","الهاتف","آخر دخول للمقرر","آخر دخول للموقع"], rows: rows, colors: colors, legend: [["gray","لم يدخل المقرر"]] };
  });
  if (id === "grades") return Promise.all([students(cid), MD.ws("gradereport_user_get_grade_items", { courseid: cid })]).then(function(r){
    var g = {}; (r[1].usergrades || []).forEach(function(x){ g[x.userid] = x; }); var cols = ["الاسم","الشعبة","الهاتف"];
    var rows = r[0].map(function(u){ var row = baseRow(u, cid, cname); ((g[u.id] || {}).gradeitems || []).forEach(function(it){ if (it.itemtype === "course") return; var n = it.itemname || "المجموع"; if (cols.indexOf(n) < 0) cols.push(n); row[n] = it.graderaw == null ? "—" : String(Math.round(it.graderaw * 100) / 100); }); return row; });
    return { cols: cols, rows: rows };
  });
  if (id === "subs") return Promise.all([students(cid), MD.ws("mod_assign_get_assignments", { courseids: [cid] })]).then(function(r){
    var asg = ((r[1].courses || [])[0] || {}).assignments || []; if (!asg.length) return { cols: ["الاسم"], rows: [] };
    return MD.ws("mod_assign_get_submissions", { assignmentids: asg.map(function(a){ return a.id; }) }).then(function(s){
      var map = {}; (s.assignments || []).forEach(function(a){ (a.submissions || []).forEach(function(x){ map[a.assignmentid + ":" + x.userid] = x.status; }); });
      var cols = ["الاسم","الشعبة","الهاتف"].concat(asg.map(function(a){ return a.name; })), colors = {};
      var rows = r[0].map(function(u){ var row = baseRow(u, cid, cname), n = 0; asg.forEach(function(a){ var st = map[a.id + ":" + u.id]; row[a.name] = st === "submitted" ? "سلّم" : st === "draft" ? "مسودة" : "لم يسلّم"; if (st === "submitted") n++; }); colors[row.__id] = n === asg.length ? "green" : n ? "yellow" : "red"; return row; });
      return { cols: cols, rows: rows, colors: colors, legend: [["green","سلّم الكل"],["yellow","سلّم بعضها"],["red","لم يسلّم شيئاً"]] };
    });
  });
  if (id === "completion") return students(cid).then(function(us){
    var rows = [], colors = {}, c = Promise.resolve();
    us.forEach(function(u){ c = c.then(function(){ return MD.ws("core_completion_get_activities_completion_status", { courseid: cid, userid: u.id }).then(function(x){
      var st = x.statuses || [], done = st.filter(function(s){ return s.state === 1 || s.state === 2; }).length, row = baseRow(u, cid, cname);
      row["المكتمل"] = arNum(done) + " من " + arNum(st.length); row["النسبة"] = st.length ? Math.round(done * 100 / st.length) + "%" : "—"; rows.push(row);
      colors[row.__id] = !st.length ? "" : done === st.length ? "green" : done ? "yellow" : "red"; }, function(){}); }); });
    return c.then(function(){ return { cols: ["الاسم","الشعبة","الهاتف","المكتمل","النسبة"], rows: rows, colors: colors, legend: [["green","أكمل الكل"],["yellow","أكمل بعضها"],["red","لم يكمل شيئاً"]] }; });
  });
  if (id === "forum") return Promise.all([students(cid), MD.ws("mod_forum_get_forums_by_courses", { courseids: [cid] })]).then(function(r){
    var cnt = {}, c = Promise.resolve();
    r[1].filter(function(f){ return f.type !== "news"; }).forEach(function(f){ c = c.then(function(){ return MD.ws("mod_forum_get_forum_discussions", { forumid: f.id, perpage: 100 }).then(function(d){
      var cc = Promise.resolve(); (d.discussions || []).forEach(function(ds){ cc = cc.then(function(){ return MD.ws("mod_forum_get_discussion_posts", { discussionid: ds.discussion }).then(function(p){ (p.posts || []).forEach(function(po){ var a = po.author && po.author.id; if (a) cnt[a] = (cnt[a] || 0) + 1; }); }, function(){}); }); });
      return cc; }, function(){}); }); });
    return c.then(function(){ var colors = {}; var rows = r[0].map(function(u){ var row = baseRow(u, cid, cname); row["عدد المشاركات"] = arNum(cnt[u.id] || 0); colors[row.__id] = cnt[u.id] ? "green" : "red"; return row; });
      return { cols: ["الاسم","الشعبة","الهاتف","عدد المشاركات"], rows: rows, colors: colors, legend: [["green","شارك"],["red","لم يشارك"]] }; });
  });
  return Promise.resolve({ cols: [], rows: [] });
}

/* شاشة أنواع التقارير */
SCREENS.mreports = function(){
  $("ttl").textContent = "التقارير";
  var m = $("main"); m.innerHTML = "";
  if (!MD.logged()){ go("moodle", null, true); return; }
  MD.courses().then(function(cs){
    var sel = PREF.get("repsCourses", cs.map(function(c){ return c.id; }));
    var cc = h("div", { class: "card" }, '<h2>الشعب</h2>');
    cs.forEach(function(c){ cc.appendChild(h("label", { class: "check-row" }, '<input type="checkbox" value="' + c.id + '"' + (sel.indexOf(c.id) > -1 ? " checked" : "") + '><span>' + esc(c.name) + '</span>')); });
    cc.onchange = function(){ PREF.set("repsCourses", chosen()); };
    function chosen(){ return Array.prototype.filter.call(cc.querySelectorAll("input"), function(x){ return x.checked; }).map(function(x){ return +x.value; }); }
    m.appendChild(cc);
    var lc = h("div", { class: "card" }, '<h2>أنواع التقارير</h2><p class="mut">الأخضر: لك صلاحيته. الأحمر: لا يسمح الموقع لك به.</p>');
    REPORTS.forEach(function(r){
      var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(r.name) + '</b><span class="mut">' + esc(r.desc) + '</span><span class="st mut">… يفحص الصلاحية</span></div>');
      var b = btn("افتح", "pri", function(){ var ids = chosen(); if (!ids.length){ toast("اختر شعبة"); return; } runReport(r.id, ids); });
      it.appendChild(b); lc.appendChild(it);
      repPerm(r, (chosen()[0] || cs[0].id)).then(function(ok){ var s = it.querySelector(".st"); s.textContent = ok ? "● متاح لك" : "● بلا صلاحية"; s.style.color = ok ? "#1d6b3a" : "#b3261e"; it.style.borderInlineStart = "5px solid " + (ok ? "#2e8b57" : "#b3261e"); if (!ok) b.disabled = true; });
    });
    m.appendChild(lc);
    var sv = h("div", { class: "card" }, '<h2>التقارير المحفوظة</h2>'), list = DB.get("savedReps", []);
    if (!list.length) sv.appendChild(h("p", { class: "mut" }, "لا توجد تقارير محفوظة."));
    list.slice().reverse().forEach(function(x){ var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(x.title) + '</b><span class="mut">' + esc(new Date(x.at).toLocaleString("ar")) + ' • ' + arNum(x.n) + ' صفاً</span></div>');
      it.appendChild(btn("فتح", "pri", function(){ BIG.get("rep_" + x.id).then(function(v){ if (v) go("rview", { view: v.view, kind: v.kind, legend: v.legend, saved: x.id }); }); }));
      it.appendChild(btn("حذف", "", function(){ DB.set("savedReps", DB.get("savedReps", []).filter(function(y){ return y.id !== x.id; })); BIG.del("rep_" + x.id); it.remove(); }));
      sv.appendChild(it); });
    m.appendChild(sv);
  });
};

/* عرض أي تقرير: أوامر، تصدير، رسائل، حفظ، كلمات المرور */
SCREENS.rview = function(arg){
  var base = arg.view, view = base, legend = arg.legend || [];
  $("ttl").textContent = base.title;
  var m = $("main"); m.innerHTML = "";
  var area = h("div", { class: "card" }); m.appendChild(area);
  function rc(r){ return view.colors && view.colors[r.__id]; }
  function draw(){
    area.innerHTML = "";
    area.appendChild(h("div", { class: "stat" }, '<span>' + arNum(view.rows.length) + ' صفاً</span>' + legend.map(function(l){ return '<span style="background:' + ROWBG[l[0]] + '">' + l[1] + ': ' + arNum(view.rows.filter(function(r){ return rc(r) === l[0]; }).length) + '</span>'; }).join("")));
    var t = h("div", { class: "tools" });
    t.appendChild(btn("راسلهم", "pri", function(){ openMessages(view.rows.map(function(r){ return { name: r["الاسم"], first: r.__first, last: r.__last, id: r["الهوية"], phone: r["الهاتف"] }; }), view.title); }));
    ["xlsx","pdf","image"].forEach(function(f){ t.appendChild(btn({ xlsx: "Excel", pdf: "PDF", image: "صورة" }[f], "", function(){ exportTable(f, view.title, new Date().toLocaleDateString("ar"), view.cols, view.rows, rc, legend); })); });
    t.appendChild(btn("احفظ داخل التطبيق", "", function(){ var id = uid(); BIG.set("rep_" + id, { view: view, kind: arg.kind, legend: legend }).then(function(){ var l = DB.get("savedReps", []); l.push({ id: id, title: view.title, at: Date.now(), n: view.rows.length }); DB.set("savedReps", l); toast("حُفظ التقرير"); }); }));
    t.appendChild(btn("احفظه كشفاً في «الطلاب والرسائل»", "", function(){
      var cols = view.cols.slice(), rows = view.rows.map(function(r){ var o = {}; cols.forEach(function(c){ o[c] = r[c] == null ? "" : String(r[c]); }); return o; });
      CLASSES.push({ id: uid(), name: view.title, cols: cols, rows: rows, map: guessMap(cols), created: Date.now() }); saveClasses(); toast("أُضيف إلى كشوفك");
    }));
    if (view.rows.some(function(r){ return r.__uid; })){
      t.appendChild(btn("تغيير كلمات المرور", "", function(){ bulkPasswords(view.rows.filter(function(r){ return r.__uid; })); }));
      t.appendChild(btn("تعديل بيانات طالب", "", function(){ pickStudent(view.rows.filter(function(r){ return r.__uid; }), editStudent); }));
    }
    if (view !== base) t.appendChild(btn("إظهار الكل", "", function(){ view = base; draw(); }));
    area.appendChild(t);
    area.appendChild(gridEl(view));
  }
  m.appendChild(opsBar(function(){ return view; }, function(v){ v.colors = Object.assign({}, base.colors, v.colors); view = v; draw(); },
    ["رتّبهم حسب الاسم","من ليس له هاتف","صدّر Excel","صدّر PDF"], null,
    function(a, v){ if (a.op === "export") exportTable(a.format, v.title, "", v.cols, v.rows, function(r){ return v.colors && v.colors[r.__id]; }, legend); if (a.op === "message") area.querySelector(".btn.pri").click(); }));
  draw();
};

/* ---------- كلمات مرور الطلاب وبياناتهم ---------- */
function editForm(uid, cid){
  return MD.page("/user/view.php?id=" + uid + "&course=" + cid).then(function(r){
    var doc = new DOMParser().parseFromString(r.text, "text/html"), a = doc.querySelector('a[href*="user/editadvanced.php"]') || doc.querySelector('a[href*="user/edit.php"]');
    var url = a ? new URL(a.getAttribute("href"), r.url).href : MD.base() + "/user/editadvanced.php?id=" + uid + "&course=" + cid;
    return MD.page(url);
  }).then(function(r){
    var F = MD.harvest(r, function(f){ return !!f.querySelector('[name="newpassword"], input[name^="_qf__user_edit"]'); });
    return F;
  });
}
function saveStudent(uid, cid, changes, pre){
  return editForm(uid, cid).then(function(F){
    if (pre) pre(F, changes);
    if (changes.newpassword && !F.form.querySelector('[name="newpassword"]')) throw new Error("لا تظهر خانة كلمة المرور في صفحة تعديل هذا الطالب");
    Object.keys(changes).forEach(function(k){ if (changes[k] != null) MD.setF(F, k, changes[k]); });
    return MD.submit(F, "submitbutton");
  }).then(function(r){
    if (/user\/(editadvanced|edit)\.php/.test(r.url)){
      var doc = new DOMParser().parseFromString(r.text, "text/html"), e = Array.prototype.map.call(doc.querySelectorAll(".invalid-feedback, .error, .alert-danger"), function(x){ return clean(x.textContent); }).filter(Boolean);
      if (e.length) throw new Error(e.slice(0, 2).join(" | "));
    }
    return "";
  });
}
STEPX.pwd = function(s){
  if (!s.pass && !s.deferUser) return Promise.reject(new Error("لا يمكن استكمال تغيير كلمة المرور بعد إغلاق التطبيق، أعد العملية"));
  return saveStudent(s.uid, s.cid, { newpassword: s.pass }, function(F, ch){
    var un = MD.getF(F, "username") || ""; s.user = un;
    if (s.deferUser){ if (!un) throw new Error("لم أجد اسم المستخدم في صفحة الطالب"); s.pass = un + (s.extra || ""); ch.newpassword = s.pass; }
  });
};
function pickStudent(rows, cb){
  var b = h("div"); rows.forEach(function(r){ var x = h("button", { class: "list-item", style: "width:100%;text-align:start" }, '<div class="grow"><b>' + esc(r["الاسم"]) + '</b><span class="mut">' + esc(r["الشعبة"] || "") + '</span></div>'); x.onclick = function(){ closeTop(); cb(r); }; b.appendChild(x); });
  modal("اختر الطالب", b);
}
function editStudent(r){
  busy(true, "يفتح بيانات الطالب…");
  editForm(r.__uid, r.__cid).then(function(F){
    busy(false);
    var b = h("div"), ch = {};
    [["email","البريد"],["idnumber","رقم الهوية"],["phone1","الهاتف"],["phone2","هاتف آخر"],["firstname","الاسم الأول"],["lastname","اسم العائلة"]].forEach(function(f){
      if (MD.getF(F, f[0]) === null) return;
      var w = h("label", { class: "field" }, '<span>' + f[1] + '</span>'), i = h("input", { value: MD.getF(F, f[0]) }); i.oninput = function(){ ch[f[0]] = i.value; }; w.appendChild(i); b.appendChild(w);
    });
    if (F.form.querySelector('[name="newpassword"]')){ var w = h("label", { class: "field" }, '<span>كلمة مرور جديدة (فارغ = بلا تغيير)</span>'), p = h("input", { dir: "ltr" }); p.oninput = function(){ ch.newpassword = p.value || null; }; w.appendChild(p); b.appendChild(w); }
    modal("بيانات: " + r["الاسم"], b, [{ t: "حفظ", pri: true, fn: function(){
      if (!Object.keys(ch).length){ toast("لا تغييرات"); return false; }
      busy(true, "يحفظ في الموديل…");
      saveStudent(r.__uid, r.__cid, ch).then(function(){ busy(false); toast("حُفظت بيانات " + r["الاسم"]); }, function(e){ busy(false); alert(e.message); });
    } }, { t: "إلغاء" }]);
  }, function(e){ busy(false); alert(e.message); });
}
function genPass(rule, r, extra){
  var un = r["اسم المستخدم"] || "", idn = digits(r["الهوية"]);
  if (rule === "id") return idn;
  if (rule === "user") return un ? un : null;
  if (rule === "userx") return un ? un + (extra || "") : null;
  if (rule === "fixed") return extra || "";
  if (rule === "idx") return idn + (extra || "");
  var s = ""; for (var i=0;i<6;i++) s += Math.floor(Math.random()*10); return s;
}
function bulkPasswords(rows){
  var b = h("div"), rule = h("select"), extra = h("input", { dir: "ltr", placeholder: "النص الإضافي (حسب القاعدة)", value: PREF.get("pwExtra", "") });
  [["id","رقم الهوية"],["idx","رقم الهوية + نص"],["user","اسم المستخدم"],["userx","اسم المستخدم + نص"],["rand","٦ أرقام عشوائية"],["fixed","نص ثابت للجميع"]].forEach(function(x){ rule.appendChild(h("option", { value: x[0] }, x[1])); });
  rule.value = PREF.get("pwRule", "id");
  b.appendChild(h("p", { class: "mut" }, "حدّد القاعدة، ثم راجع كلمة كل طالب وعدّلها إن شئت. لا تُحفظ كلمات المرور في التطبيق، ولا تُرسل إلى الذكاء الاصطناعي."));
  var w1 = h("label", { class: "field" }, '<span>القاعدة</span>'); w1.appendChild(rule); b.appendChild(w1); b.appendChild(extra);
  var list = h("div"), items = rows.map(function(r){ return { r: r, on: true, pass: "" }; }); b.appendChild(list);
  function fill(){ items.forEach(function(x){ var p = genPass(rule.value, x.r, extra.value); x.defer = p === null; x.pass = p === null ? "" : p; }); draw(); }
  function draw(){ list.innerHTML = ""; items.forEach(function(x){ var row = h("div", { class: "check-row" }); var cb = h("input", { type: "checkbox" }); cb.checked = x.on; cb.onchange = function(){ x.on = cb.checked; };
    var nm = h("span", { class: "grow", style: "flex:1" }, esc(x.r["الاسم"])); var ip = h("input", { dir: "ltr", value: x.pass, placeholder: x.defer ? "اسم المستخدم" + (extra.value || "") : "", style: "width:130px;border:1px solid var(--line);border-radius:8px;padding:5px" }); ip.oninput = function(){ x.pass = ip.value; x.defer = false; };
    row.appendChild(cb); row.appendChild(nm); row.appendChild(ip); list.appendChild(row); }); }
  rule.onchange = function(){ PREF.set("pwRule", rule.value); fill(); }; extra.oninput = function(){ PREF.set("pwExtra", extra.value); fill(); };
  fill();
  modal("تغيير كلمات مرور " + arNum(rows.length) + " طالباً", b, [{ t: "نفّذ التغيير", pri: true, fn: function(){
    var sel = items.filter(function(x){ return x.on; }); if (!sel.length){ toast("لم تحدد طلاباً"); return false; }
    var empty = sel.filter(function(x){ return !x.pass && !x.defer; }); if (empty.length){ toast("بعض الطلاب بلا كلمة مرور"); return false; }
    if (!confirm("تغيير كلمات مرور " + arNum(sel.length) + " طالباً في الموديل؟")) return false;
    TASK.start("تغيير كلمات المرور (" + arNum(sel.length) + ")", sel.map(function(x){ return { type: "pwd", label: x.r["الاسم"], spec: { uid: x.r.__uid, cid: x.r.__cid, pass: x.pass, deferUser: !!x.defer, extra: extra.value } }; }), { secret: true, done: function(o){
      var okd = sel.filter(function(x, i){ if (o.steps[i].spec){ x.pass = o.steps[i].spec.pass || x.pass; x.user = o.steps[i].spec.user; } return o.steps[i].status === "ok"; });
      if (okd.length && confirm("تغيّرت " + arNum(okd.length) + " كلمة مرور. هل ترسل لكل طالب كلمته الجديدة برسالة؟")){
        openMessages(okd.map(function(x){ return { name: x.r["الاسم"], first: x.r.__first, last: x.r.__last, id: x.r["الهوية"], phone: x.r["الهاتف"], user: x.user || x.r["اسم المستخدم"] || "", pass: x.pass }; }), "كلمات المرور الجديدة");
        setTimeout(function(){ var ta = document.querySelector("#main textarea"); if (ta && !/كلمة المرور/.test(ta.value)){ ta.value = "الطالب {الاسم الأول} {العائلة}، اسم المستخدم: {اسم المستخدم} وكلمة المرور الجديدة: {كلمة المرور}"; ta.oninput(); } }, 300);
      }
    } });
  } }, { t: "إلغاء" }]);
}
/* خانات إضافية في الرسائل */
PH.push(["{كلمة المرور}","pass"], ["{اسم المستخدم}","user"]);
(function(){ var _f = fillMsg; fillMsg = function(tpl, s){ return _f(tpl, s); }; })();
