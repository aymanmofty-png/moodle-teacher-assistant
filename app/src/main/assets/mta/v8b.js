/* ===== الإصدار ٨ (ب): حزمة الرفع، المنتديات، سجل الطلاب وملف الطالب، رسالة بيانات الدخول، سجل كلمات المرور ===== */

/* ---------- رسالة بيانات الدخول ---------- */
var CRED_DEF = "الطالب {الاسم الأول} {العائلة}\nرقم الهوية: {الهوية}\nاسم المستخدم: {اسم المستخدم}\nكلمة المرور الجديدة: {كلمة المرور}\nرابط الموديل: {رابط الموديل}\nإعداد المعلم أيمن المفتي";
PH.push(["{رابط الموديل}", "link"]);
(function(){ var _f = fillMsg; fillMsg = function(tpl, s){ if (s && !s.link && window.MD && MD.base()) s = Object.assign({}, s, { link: MD.base() + "/login/index.php" }); return _f(tpl, s); }; })();
function openCreds(list){
  list = list.map(function(x){ var e = REG.data[x.uid] || {}; return Object.assign({ phone: e.phone || "", id: e.idn || "", user: e.user || "" }, x, { phone: x.phone || e.phone || "", id: x.id || e.idn || "", user: x.user || e.user || "" }); });
  openMessages(list, "بيانات الدخول الجديدة", { tplKey: "credTpl", tplDef: CRED_DEF });
}

/* ---------- سجل الرسائل المرسلة (على الهاتف) ---------- */
function msgLog(s, text, kind){
  var l = DB.get("msglog", []);
  var safe = s.pass ? String(text).split(s.pass).join("••••") : text;
  l.push({ uid: s.uid || null, name: s.name || s.first || "", idn: s.id || "", phone: s.phone || "", kind: kind, text: String(safe).slice(0, 400), at: Date.now() });
  DB.set("msglog", l.slice(-1500));
}
function msgsOf(e){ return DB.get("msglog", []).filter(function(m){ return (e.uid && m.uid === e.uid) || (e.idn && m.idn && digits(m.idn) === digits(e.idn)) || (!m.uid && m.name && m.name === e.name); }); }

/* ---------- سجل كلمات المرور (مشفّر، يُفتح بالبصمة أو قفل الشاشة) ---------- */
var PWLOG = {
  add: function(o){ if (PREF.get("pwLog", true)) SECRET.append("pwlog", o); },
  open: function(){ return SECRET.get("pwlog", true, "فتح سجل كلمات المرور").then(function(v){ try { return JSON.parse(v || "[]"); } catch(e){ return []; } }); },
  save: function(arr){ return SECRET.put("pwlog", JSON.stringify(arr)); }
};
(function(){
  var _ss = saveStudent;
  saveStudent = function(uid, cid, ch, pre){
    var info = {};
    return _ss(uid, cid, ch, function(F, c){
      if (pre) pre(F, c);
      ["username","firstname","lastname","idnumber","email","phone1"].forEach(function(k){ info[k] = MD.getF(F, k); });
    }).then(function(r){
      REG.fromForm(uid, cid, info);
      if (ch.newpassword){
        var e = REG.data[uid] || {};
        var rec = { uid: uid, cid: cid, name: e.name || [info.firstname, info.lastname].filter(Boolean).join(" "), first: info.firstname || e.first || "", last: info.lastname || e.last || "", idn: info.idnumber || e.idn || "", user: info.username || e.user || "", pass: ch.newpassword, at: Date.now() };
        PWLOG.add(rec);
        e.pwAt = rec.at; e.pwN = (e.pwN || 0) + 1; REG.save();
        if (!(TASK.cur && TASK.cur.state === "run")) setTimeout(function(){
          if (confirm("تغيّرت كلمة مرور " + rec.name + ". هل ترسل له بياناته الجديدة برسالة؟")) openCreds([{ uid: uid, name: rec.name, first: rec.first, last: rec.last, id: rec.idn, user: rec.user, pass: rec.pass, phone: e.phone || "" }]);
        }, 300);
      }
      return r;
    });
  };
})();
function showPwLog(filterUid){
  PWLOG.open().then(function(all){
    var list = filterUid ? all.filter(function(x){ return x.uid === filterUid; }) : all;
    var b = h("div");
    b.appendChild(h("p", { class: "mut" }, "محفوظ مشفّراً على هاتفك فقط. " + arNum(list.length) + " سجلاً."));
    if (!list.length) b.appendChild(h("p", null, "لا توجد سجلات."));
    var t = h("div", { class: "tools" });
    if (list.length){
      t.appendChild(btn("صدّر Excel", "pri", function(){ exportTable("xlsx", "سجل كلمات المرور", new Date().toLocaleDateString("ar"), ["الاسم","الهوية","اسم المستخدم","كلمة المرور","التاريخ"], list.map(function(x, i){ return { __id: "p" + i, "الاسم": x.name, "الهوية": x.idn, "اسم المستخدم": x.user, "كلمة المرور": x.pass, "التاريخ": new Date(x.at).toLocaleString("ar") }; }), function(){ return ""; }, []); }));
      t.appendChild(btn("أرسل لهم بياناتهم", "", function(){ closeTop(); var last = {}; list.forEach(function(x){ last[x.uid] = x; }); openCreds(Object.keys(last).map(function(k){ var x = last[k]; return { uid: x.uid, name: x.name, first: x.first, last: x.last, id: x.idn, user: x.user, pass: x.pass }; })); }));
      t.appendChild(btn("حذف " + (filterUid ? "سجلات هذا الطالب" : "السجل كله"), "", function(){ if (!confirm("حذف نهائي من هاتفك؟")) return; PWLOG.save(filterUid ? all.filter(function(x){ return x.uid !== filterUid; }) : []).then(function(){ closeTop(); toast("حُذف"); }); }));
    }
    b.appendChild(t);
    list.slice().reverse().forEach(function(x, i){
      var row = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(x.name) + '</b><span class="mut">' + esc(x.idn || "") + ' • <span dir="ltr">' + esc(x.user || "") + '</span> • ' + esc(new Date(x.at).toLocaleString("ar")) + '</span></div><code dir="ltr" style="font-size:15px">' + esc(x.pass) + '</code>');
      b.appendChild(row);
    });
    modal("سجل كلمات المرور", b, [{ t: "إغلاق" }]);
  }, function(e){ alert(e.message); });
}

/* ---------- سجل الطلاب ---------- */
var REG = {
  data: {}, at: 0,
  load: function(){ return BIG.get("reg").then(function(x){ if (x){ REG.data = x.data || {}; REG.at = x.at || 0; } }).catch(function(){}); },
  save: function(){ return BIG.set("reg", { data: REG.data, at: REG.at }); },
  merge: function(u, cid, cname){
    var e = REG.data[u.id] || (REG.data[u.id] = { uid: u.id, courses: {}, grades: {}, missing: {}, lca: {} });
    e.name = u.fullname; e.first = u.firstname || e.first || splitName(u.fullname).first; e.last = u.lastname || e.last || splitName(u.fullname).last;
    if (u.idnumber) e.idn = u.idnumber; if (u.username) e.user = u.username; if (u.email) e.email = u.email;
    if (u.phone1 || u.phone2) e.mphone = u.phone1 || u.phone2;
    e.courses[cid] = cname; e.lastaccess = u.lastaccess || e.lastaccess || 0; e.lca[cid] = u.lastcourseaccess || 0;
    var x = REG.excel(e); if (x){ e.phone = x.s.phone || e.phone || ""; e.birth = x.s.birth || e.birth || ""; if (!e.idn && x.s.id) e.idnX = x.s.id; e.ex = x.extra; e.exCls = x.cls; }
    else if (!e.phone) e.phone = e.mphone || "";
    return e;
  },
  excel: function(e){
    var u = { idnumber: e.idn || "", username: e.user || "", fullname: e.name || "" };
    var idd = [digits(u.idnumber), digits(u.username)].filter(function(x){ return x.length >= 5; }), nm = normAr(u.fullname).split(" "), best = null;
    CLASSES.forEach(function(cls){ cls.rows.forEach(function(r){
      if (best && best.byId) return;
      var s = stuInfo(cls, r), hit = false, byId = false;
      if (idd.length && digits(s.id) && idd.indexOf(digits(s.id)) > -1){ hit = true; byId = true; }
      else if (!best){ var t = normAr(s.full).split(" "), common = nm.filter(function(x){ return t.indexOf(x) > -1; }).length; hit = t[0] === nm[0] && t[t.length-1] === nm[nm.length-1] && common >= Math.min(3, nm.length); }
      if (hit){ var m = cls.map || {}, extra = {}; cls.cols.forEach(function(c){ if ([m.name, m.first, m.last, m.id, m.phone, m.birth].indexOf(c) < 0 && r[c] !== "" && r[c] != null) extra[c] = String(r[c]); }); best = { s: s, extra: extra, cls: cls.name, byId: byId }; }
    }); });
    return best;
  },
  fromForm: function(uid, cid, f){
    var e = REG.data[uid]; if (!e){ e = REG.data[uid] = { uid: uid, courses: {}, grades: {}, missing: {}, lca: {} }; }
    if (f.username) e.user = f.username; if (f.idnumber) e.idn = f.idnumber; if (f.email) e.email = f.email; if (f.phone1) e.mphone = f.phone1;
    if (f.firstname) e.first = f.firstname; if (f.lastname) e.last = f.lastname; if (!e.name && f.firstname) e.name = f.firstname + " " + (f.lastname || "");
    if (cid && !e.courses[cid]) e.courses[cid] = "";
    e.formAt = Date.now(); REG.save();
  },
  row: function(e){ var cid = +Object.keys(e.courses)[0]; return { __id: "u" + e.uid, __uid: e.uid, __cid: cid, "الاسم": e.name, "الشعبة": Object.keys(e.courses).map(function(k){ return e.courses[k]; }).join("، "), "الهوية": e.idn || e.idnX || "", "اسم المستخدم": e.user || "", "الهاتف": e.phone || "", __first: e.first, __last: e.last }; }
};
REG.load();
/* مزامنة شعبة واحدة: الطلاب والدرجات والمهام الناقصة */
STEPX.regsync = function(s){
  return students(s.cid).then(function(us){
    us.forEach(function(u){ REG.merge(u, s.cid, s.cname); });
    var ids = us.map(function(u){ return u.id; });
    var g = MD.ws("gradereport_user_get_grade_items", { courseid: s.cid }).then(function(r){
      (r.usergrades || []).forEach(function(x){ var e = REG.data[x.userid]; if (!e) return; var o = {}, miss = [];
        (x.gradeitems || []).forEach(function(it){ if (it.itemtype === "course") return; o[it.itemname || "المجموع"] = it.graderaw == null ? "—" : String(Math.round(it.graderaw * 100) / 100); if (it.itemmodule === "quiz" && it.graderaw == null) miss.push("اختبار: " + it.itemname); });
        e.grades[s.cid] = o; e.missing[s.cid] = miss; });
    }).catch(function(){});
    var a = MD.ws("mod_assign_get_assignments", { courseids: [s.cid] }).then(function(r){
      var asg = ((r.courses || [])[0] || {}).assignments || []; if (!asg.length) return;
      return MD.ws("mod_assign_get_submissions", { assignmentids: asg.map(function(x){ return x.id; }) }).then(function(sb){
        var map = {}; (sb.assignments || []).forEach(function(x){ (x.submissions || []).forEach(function(y){ map[x.assignmentid + ":" + y.userid] = y.status; }); });
        ids.forEach(function(id){ var e = REG.data[id]; if (!e) return; e.asgMiss = e.asgMiss || {}; e.asgMiss[s.cid] = asg.filter(function(x){ return map[x.id + ":" + id] !== "submitted"; }).map(function(x){ return "واجب: " + x.name; }); });
      });
    }).catch(function(){});
    return Promise.all([g, a]).then(function(){ REG.at = Date.now(); REG.save(); return arNum(us.length) + " طالباً"; });
  });
};
/* أسماء المستخدمين والهويات من صفحة تعديل كل طالب */
STEPX.uinfo = function(s){
  return editForm(s.uid, s.cid).then(function(F){
    var f = {}; ["username","firstname","lastname","idnumber","email","phone1"].forEach(function(k){ f[k] = MD.getF(F, k); });
    if (!f.username) throw new Error("لا تظهر بيانات هذا الطالب (قد لا تملك صلاحية تعديله)");
    REG.fromForm(s.uid, s.cid, f);
    return f.username + (f.idnumber ? " • " + f.idnumber : "");
  });
};
function syncRegistry(cids, then){
  MD.courses().then(function(cs){
    var sel = cs.filter(function(c){ return !cids || cids.indexOf(c.id) > -1; });
    TASK.start("تحديث سجل الطلاب", sel.map(function(c){ return { type: "regsync", label: c.name, spec: { cid: c.id, cname: c.name } }; }), { done: function(){ if (then) then(); } });
  });
}
function fetchUserInfo(list, then){
  if (!list.length){ toast("كل الطلاب لديهم اسم مستخدم محفوظ"); return; }
  TASK.start("جلب أسماء المستخدمين والهويات (" + arNum(list.length) + ")", list.map(function(e){ return { type: "uinfo", label: e.name, spec: { uid: e.uid, cid: +Object.keys(e.courses)[0] } }; }), { done: function(){ if (then) then(); } });
}
SCREENS.registry = function(){
  $("ttl").textContent = "سجل الطلاب";
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  REG.load().then(function(){
    m.innerHTML = "";
    var all = Object.keys(REG.data).map(function(k){ return REG.data[k]; }).sort(function(a, b){ return String(a.name).localeCompare(String(b.name), "ar"); });
    var hd = h("div", { class: "card" }, '<h2>سجل الطلاب</h2><div class="mut">' + arNum(all.length) + ' طالباً • ' + (REG.at ? "آخر تحديث " + ago(REG.at) : "لم يُحدَّث بعد") + ' • كل البيانات على هاتفك فقط</div>');
    var t = h("div", { class: "tools" });
    t.appendChild(btn("حدّث من الموديل", "pri", function(){ syncRegistry(null, function(){ if (CUR && CUR.s === "registry") SCREENS.registry(); }); }));
    t.appendChild(btn("اجلب أسماء المستخدمين والهويات", "", function(){ fetchUserInfo(all.filter(function(e){ return !e.user; }), function(){ if (CUR && CUR.s === "registry") SCREENS.registry(); }); }));
    t.appendChild(btn("سجل كلمات المرور", "", function(){ showPwLog(); }));
    t.appendChild(btn("صدّر Excel", "", function(){ var rows = all.map(REG.row); exportTable("xlsx", "سجل الطلاب", new Date().toLocaleDateString("ar"), ["الاسم","الهوية","اسم المستخدم","الهاتف","الشعبة"], rows, function(){ return ""; }, []); }));
    t.appendChild(btn("راسلهم", "", function(){ openMessages(view().map(function(e){ return { uid: e.uid, name: e.name, first: e.first, last: e.last, id: e.idn || e.idnX, phone: e.phone, user: e.user }; }), "سجل الطلاب"); }));
    t.appendChild(btn("غيّر كلمات مرورهم", "", function(){ bulkPasswords(view().map(REG.row)); }));
    hd.appendChild(t);
    var lbl = h("label", { class: "check-row" }, '<input type="checkbox"' + (PREF.get("pwLog", true) ? " checked" : "") + '><span>احفظ كل كلمة مرور أغيّرها في سجل مشفّر</span>');
    lbl.querySelector("input").onchange = function(){ PREF.set("pwLog", this.checked); }; hd.appendChild(lbl);
    m.appendChild(hd);
    if (!all.length){ m.appendChild(h("div", { class: "card" }, '<p>السجل فارغ. اضغط «حدّث من الموديل» ليُبنى من شعبك.</p>')); return; }
    var f = h("div", { class: "card" }), q = h("input", { placeholder: "ابحث بالاسم أو الهوية أو اسم المستخدم", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:10px" }), cs = h("select", { style: "width:100%;margin-top:6px" });
    cs.appendChild(h("option", { value: "" }, "كل الشعب")); var cn = {}; all.forEach(function(e){ Object.keys(e.courses).forEach(function(k){ if (e.courses[k]) cn[k] = e.courses[k]; }); });
    Object.keys(cn).forEach(function(k){ cs.appendChild(h("option", { value: k }, esc(cn[k]))); }); cs.value = PREF.get("regC", "");
    f.appendChild(q); f.appendChild(cs); m.appendChild(f);
    var list = h("div", { class: "card" }); m.appendChild(list);
    function view(){ var s = normAr(q.value), d = digits(q.value); return all.filter(function(e){ return (!cs.value || e.courses[cs.value] != null) && (!q.value || normAr(e.name).indexOf(s) > -1 || (d && digits(e.idn || e.idnX || "").indexOf(d) > -1) || String(e.user || "").indexOf(q.value.trim()) > -1); }); }
    function draw(){ list.innerHTML = ""; var v = view(); list.appendChild(h("div", { class: "mut" }, arNum(v.length) + " طالباً"));
      v.slice(0, 400).forEach(function(e){ var it = h("button", { class: "list-item", style: "width:100%;text-align:start" }, '<div class="grow"><b>' + esc(e.name) + '</b><span class="mut">' + esc(Object.keys(e.courses).map(function(k){ return e.courses[k]; }).filter(Boolean).join("، ")) + ' • هوية: ' + esc(e.idn || e.idnX || "—") + ' • <span dir="ltr">' + esc(e.user || "—") + '</span>' + (e.phone ? ' • <span dir="ltr">' + esc(e.phone) + '</span>' : '') + '</span></div>'); it.onclick = function(){ go("stu", e.uid); }; list.appendChild(it); }); }
    q.oninput = draw; cs.onchange = function(){ PREF.set("regC", cs.value); draw(); }; draw();
  });
};
SCREENS.stu = function(uid){
  var e = REG.data[uid]; if (!e){ back(); return; }
  $("ttl").textContent = "ملف الطالب";
  var m = $("main"); m.innerHTML = "";
  var r = REG.row(e);
  function kv(rows){ return '<table class="tbl" style="width:100%">' + rows.filter(function(x){ return x[1] !== "" && x[1] != null; }).map(function(x){ return '<tr><th style="text-align:start;width:38%">' + esc(x[0]) + '</th><td>' + x[1] + '</td></tr>'; }).join("") + '</table>'; }
  var hd = h("div", { class: "card" }, '<h2>' + esc(e.name) + '</h2>');
  var t = h("div", { class: "tools" });
  t.appendChild(btn("راسله", "pri", function(){ openMessages([{ uid: uid, name: e.name, first: e.first, last: e.last, id: e.idn || e.idnX, phone: e.phone, user: e.user }], e.name); }));
  t.appendChild(btn("غيّر كلمة مروره", "", function(){ bulkPasswords([r]); }));
  t.appendChild(btn("عدّل بياناته", "", function(){ editStudent(r); }));
  t.appendChild(btn("أرسل له بياناته", "", function(){ PWLOG.open().then(function(l){ var x = l.filter(function(y){ return y.uid === uid; }).pop(); if (!x){ alert("لا توجد كلمة مرور محفوظة لهذا الطالب. غيّر كلمة مروره أولاً، فيعرض عليك التطبيق إرسالها."); return; } openCreds([{ uid: uid, name: e.name, first: e.first, last: e.last, id: x.idn || e.idn, user: x.user || e.user, pass: x.pass, phone: e.phone }]); }, function(er){ alert(er.message); }); }));
  t.appendChild(btn("صدّر PDF", "", function(){ printPdf('<div dir="rtl" style="font-family:Tahoma">' + m.querySelector("#stuBody").innerHTML + '</div>', "ملف الطالب " + e.name); }));
  t.appendChild(btn("حدّث بياناته", "", function(){
    busy(true, "يحدّث بيانات الطالب…"); var cids = Object.keys(e.courses).map(Number);
    STEPX.uinfo({ uid: uid, cid: cids[0] }).catch(function(){}).then(function(){
      return Promise.all(cids.map(function(c){ return MD.ws("core_completion_get_activities_completion_status", { courseid: c, userid: uid }).then(function(x){ var st = x.statuses || [], d = st.filter(function(y){ return y.state === 1 || y.state === 2; }).length; e.comp = e.comp || {}; e.comp[c] = arNum(d) + " من " + arNum(st.length); }, function(){}); }));
    }).then(function(){ return forumCount(uid, cids).then(function(n){ e.forumN = n; }, function(){}); }).then(function(){ e.at = Date.now(); REG.save(); busy(false); SCREENS.stu(uid); });
  }));
  hd.appendChild(t); m.appendChild(hd);
  var body = h("div", { id: "stuBody" }); m.appendChild(body);
  var cn = function(k){ return e.courses[k] || ("مقرر " + k); };
  var md = h("div", { class: "card" }, '<h3>من الموديل</h3>' + kv([["الاسم", esc(e.name)], ["رقم الهوية", esc(e.idn || "")], ["اسم المستخدم", '<span dir="ltr">' + esc(e.user || "لم يُجلب بعد") + '</span>'], ["البريد", '<span dir="ltr">' + esc(e.email || "") + '</span>'], ["الشعب", esc(Object.keys(e.courses).map(cn).join("، "))], ["آخر دخول للموقع", e.lastaccess ? esc(dt(e.lastaccess)) : "لم يدخل"],
    ["إكمال الأنشطة", esc(Object.keys(e.comp || {}).map(function(k){ return cn(k) + ": " + e.comp[k]; }).join(" • "))], ["مشاركات المنتديات", e.forumN != null ? arNum(e.forumN) : ""]]));
  Object.keys(e.grades || {}).forEach(function(k){ var g = e.grades[k], ks = Object.keys(g); if (!ks.length) return; md.appendChild(h("div", { style: "margin-top:8px" }, '<b>الدرجات – ' + esc(cn(k)) + '</b>' + kv(ks.map(function(n){ return [n, esc(g[n])]; })))); });
  var miss = []; Object.keys(e.courses).forEach(function(k){ miss = miss.concat((e.missing || {})[k] || [], (e.asgMiss || {})[k] || []); });
  md.appendChild(h("div", { style: "margin-top:8px" }, '<b>المهام الناقصة</b>' + (miss.length ? '<ul>' + miss.map(function(x){ return '<li style="color:#b3261e">' + esc(x) + '</li>'; }).join("") + '</ul>' : '<p class="mut">لا شيء ناقص ✓</p>')));
  body.appendChild(md);
  var ex = h("div", { class: "card" }, '<h3>من كشوف Excel</h3>' + (e.exCls ? kv([["الكشف", esc(e.exCls)], ["الهاتف", '<span dir="ltr">' + esc(e.phone || "") + '</span>'], ["تاريخ الميلاد", esc(e.birth || "")], ["الهوية في الكشف", esc(e.idnX || "")]].concat(Object.keys(e.ex || {}).map(function(k){ return [k, esc(e.ex[k])]; }))) : '<p class="mut">لم يُطابَق مع أي كشف Excel. أضف الكشف في «الطلاب والرسائل».</p>'));
  body.appendChild(ex);
  var ms = msgsOf(e);
  var ap = h("div", { class: "card" }, '<h3>من التطبيق</h3>' + kv([["آخر تغيير لكلمة المرور", e.pwAt ? esc(new Date(e.pwAt).toLocaleString("ar")) : "لا يوجد"], ["عدد مرات التغيير", e.pwN ? arNum(e.pwN) : ""], ["الرسائل المرسلة", arNum(ms.length)]]) +
    (ms.length ? '<details><summary>الرسائل</summary>' + ms.slice(-30).reverse().map(function(x){ return '<div class="out" style="font-size:13px;margin:4px 0"><span class="mut">' + esc(new Date(x.at).toLocaleString("ar")) + ' • ' + ({ sms: "SMS", wa: "واتساب" }[x.kind] || x.kind) + '</span><br>' + esc(x.text) + '</div>'; }).join("") + '</details>' : ""));
  ap.appendChild(btn("سجل كلمات مروره", "", function(){ showPwLog(uid); }));
  body.appendChild(ap);
  var nt = h("div", { class: "card" }, '<h3>ملاحظات المعلم (مشفّرة)</h3>');
  nt.appendChild(btn("افتح الملاحظات", "pri", function(){
    SECRET.get("note_" + uid, true, "فتح ملاحظاتك عن الطالب").then(function(v){
      nt.innerHTML = '<h3>ملاحظات المعلم (مشفّرة)</h3>';
      var ta = h("textarea", { rows: "6", style: "width:100%" }); ta.value = v || ""; nt.appendChild(ta);
      nt.appendChild(btn("حفظ", "pri", function(){ SECRET.put("note_" + uid, ta.value); toast("حُفظت الملاحظات مشفّرة"); }));
    }, function(er){ alert(er.message); });
  }));
  m.appendChild(nt);
};
function forumCount(uid, cids){
  return MD.ws("mod_forum_get_forums_by_courses", { courseids: cids }).then(function(fs){
    var n = 0, c = Promise.resolve();
    fs.filter(function(f){ return f.type !== "news"; }).forEach(function(f){ c = c.then(function(){ return MD.ws("mod_forum_get_forum_discussions", { forumid: f.id, perpage: 100 }).then(function(d){
      var cc = Promise.resolve(); (d.discussions || []).forEach(function(x){ cc = cc.then(function(){ return MD.ws("mod_forum_get_discussion_posts", { discussionid: x.discussion }).then(function(p){ (p.posts || []).forEach(function(y){ if (y.author && y.author.id === uid) n++; }); }, function(){}); }); }); return cc; }, function(){}); }); });
    return c.then(function(){ return n; });
  });
}

/* ---------- حزمة رفع: عدة بطاقات من درس إلى أماكنها مرة واحدة ---------- */
var BATCH_DEF = { full: "page", split: "page", goals: "page", summary: "page", discussion: "forum", homework: "assign", prereq: "quiz", test: "quiz", solutions: "page", plan: "label", poster: "label", scorm: "scorm", cscorm: "scorm" };
function batchItems(L){
  var out = [];
  CARDS.forEach(function(d){
    var st = L.cards[d.k]; if (d.fmt === "local" || !st || !st.data) return;
    if (d.k === "split" && st.data.parts) st.data.parts.forEach(function(p, i){ out.push({ key: "split#" + i, k: "split", part: i, label: d.t + ": " + p.h, title: p.h }); });
    else out.push({ key: d.k, k: d.k, label: d.t, title: d.t + " – " + (L.meta.lesson || L.name) });
  });
  return out;
}
function buildJob(L, it, C){
  var k = it.k, d = L.cards[k].data, part = it.part != null ? d.parts[it.part] : null, t = it.type;
  var job = Object.assign({ type: t, title: it.title, courses: C.courses, cnames: C.cnames, section: it.section, sectionName: it.sectionName, group: null, forumName: C.forumName,
    visible: C.visible, availFrom: C.availFrom, open: it.open || null, due: it.due || null, close: it.close || null, timelimit: C.timelimit || 0, attempts: C.attempts, maxgrade: C.maxgrade || 10, assign: C.assign }, {});
  var Lx = part ? Object.assign({}, L, { cards: Object.assign({}, L.cards, { split: { data: { parts: [part] } } }) }) : L;
  var pr = Promise.resolve();
  if (t === "quiz"){ job.questions = part ? part.qs : cardQuestions(L, k); if (!job.questions || !job.questions.length) return Promise.reject(new Error("«" + it.label + "»: لا توجد أسئلة")); job.html = ""; }
  else if (t === "scorm"){ if (part || !(k === "scorm" || k === "cscorm")) return Promise.reject(new Error("«" + it.label + "»: لا تصلح حزمة سكورم"));
    var blob = k === "cscorm" ? cscormZip(L, d, L.cards[k].opts || {}) : makeZip(packageFiles(d.lesson, L.cards[k].opts || {}));
    job.fileName = "scorm_" + safeFile(it.title) + ".zip"; job.fileMime = "application/zip"; job.html = ""; pr = blobToB64(blob).then(function(b){ job.fileB64 = b; }); }
  else if (k === "poster"){ var cv = drawPoster(L, d, (L.cards.poster.opts || {}).tpl || "sky", (L.cards.poster.opts || {}).size || "sq");
    job.fileName = "poster_" + uid() + ".png"; job.fileMime = "image/png"; job.fileB64 = cv.toDataURL("image/png").split(",")[1]; job.html = '<p style="text-align:center"><img src="@@IMG@@" style="max-width:100%;height:auto"></p>'; if (t !== "label") job.type = "label"; }
  else if (t === "resource") return Promise.reject(new Error("«" + it.label + "»: اختر مكاناً آخر غير «ملف»"));
  else job.html = t === "assign" ? moodleHTML(Lx, [k], false) : cardHTML(Lx, k, !!C.withAns);
  return pr.then(function(){ return job; });
}
function openBatch(L, presetCid){
  if (!MD.logged()){ toast("سجّل الدخول إلى الموديل أولاً"); go("moodle"); return; }
  var items = batchItems(L); if (!items.length){ toast("لا توجد بطاقات جاهزة في هذا الدرس"); return; }
  busy(true, "جارٍ جلب مقرراتك…");
  MD.courses().then(function(cs){
    busy(false);
    var P = PREF.get("batch", {}), tpls = PREF.get("batchTpls", []);
    var body = h("div");
    body.appendChild(h("p", { class: "mut" }, "حدّد البطاقات. لكل بطاقة مكانها الافتراضي، ويمكنك تغيير النوع والعنوان والأسبوع والمواعيد. تُرفع كلها في عملية واحدة إلى كل الشعب المختارة."));
    /* القوالب */
    var tw = h("div", { class: "row", style: "flex-wrap:wrap" });
    function drawTpls(){ tw.innerHTML = ""; if (tpls.length) tw.appendChild(h("span", { class: "mut" }, "قوالبك:")); tpls.forEach(function(tp, i){ var c = h("button", { class: "chip" }, esc(tp.name)); c.onclick = function(){ applyTpl(tp); }; c.oncontextmenu = function(ev){ ev.preventDefault(); if (confirm("حذف القالب «" + tp.name + "»؟")){ tpls.splice(i, 1); PREF.set("batchTpls", tpls); drawTpls(); } }; tw.appendChild(c); }); }
    drawTpls(); body.appendChild(tw);
    /* الشعب */
    var cbox = h("div"), selC = presetCid ? [presetCid] : (P.courses || PREF.get("up", {}).courses || []).filter(function(id){ return cs.some(function(c){ return c.id === id; }); });
    if (!selC.length && cs.length) selC = [cs[0].id];
    cs.forEach(function(c){ var r = h("label", { class: "check-row" }, '<input type="checkbox" value="' + c.id + '"' + (selC.indexOf(c.id) > -1 ? " checked" : "") + '><span>' + esc(c.name) + ' <span class="mut cap"></span></span>'); cbox.appendChild(r);
      MD.canEdit(c.id).then(function(ok){ var sp = r.querySelector(".cap"); sp.textContent = ok ? "● صلاحية تحرير" : "● بلا صلاحية"; sp.style.color = ok ? "#1d6b3a" : "#b3261e"; if (!ok){ r.querySelector("input").checked = false; r.querySelector("input").disabled = true; } }); });
    var cw = h("div", { class: "field" }, '<span>الشعب (يُبحث عن الأسبوع بالاسم في كل شعبة)</span>'); cw.appendChild(cbox);
    var allB = h("button", { class: "chip" }, "كل الشعب المسموحة"); allB.onclick = function(){ cbox.querySelectorAll("input").forEach(function(x){ if (!x.disabled) x.checked = true; }); loadSecs(); }; cw.appendChild(allB); body.appendChild(cw);
    function chosen(){ return Array.prototype.filter.call(cbox.querySelectorAll("input"), function(x){ return x.checked; }).map(function(x){ return +x.value; }); }
    var secSel = h("select"), sw = h("label", { class: "field" }, '<span>الأسبوع لكل البطاقات</span>'); sw.appendChild(secSel); body.appendChild(sw);
    var visSel = h("select"); [["now","يظهر للطلاب الآن"],["hidden","مخفي"]].forEach(function(x){ visSel.appendChild(h("option", { value: x[0] }, x[1])); }); visSel.value = P.vis || "now";
    var vw = h("label", { class: "field" }, '<span>الظهور</span>'); vw.appendChild(visSel); body.appendChild(vw);
    var withAns = h("label", { class: "check-row" }, '<input type="checkbox"' + (P.withAns ? " checked" : "") + '><span>تضمين الإجابات في الصفحات</span>'); body.appendChild(withAns);
    var forumSel = h("select"), fw = h("label", { class: "field" }, '<span>المنتدى لمواضيع النقاش</span>'); fw.appendChild(forumSel); body.appendChild(fw);
    var secs = [];
    function secOpts(sel, want){ sel.innerHTML = ""; secs.forEach(function(s){ sel.appendChild(h("option", { value: s.section, "data-n": s.name || "" }, esc(s.name || ("القسم " + s.section)))); }); if (want != null) sel.value = String(want); }
    function loadSecs(){ var ids = chosen(); if (!ids.length) return;
      MD.contents(ids[0]).then(function(x){ secs = x;
        var want = P.sectionName ? (secs.filter(function(s){ return normAr(s.name) === normAr(P.sectionName); })[0] || {}).section : null;
        secOpts(secSel, want != null ? want : 1);
        rows.forEach(function(r){ var cur = r.sec.value; secOpts(r.sec, cur || null); r.sec.insertBefore(h("option", { value: "" }, "— نفس الأسبوع العام —"), r.sec.firstChild); r.sec.value = cur || ""; });
        forumSel.innerHTML = ""; secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === "forum") forumSel.appendChild(h("option", { value: m.name }, esc(m.name))); }); }); if (P.forumName) forumSel.value = P.forumName;
      }); }
    cbox.onchange = loadSecs;
    /* البطاقات */
    var lw = h("div", { class: "card", style: "padding:8px" }, '<b>البطاقات</b>'), rows = [];
    var saved = P.items || {};
    items.forEach(function(it){
      var sv = saved[it.key] || {};
      var box = h("div", { style: "border-top:1px solid var(--line);padding:6px 0" });
      var cb = h("label", { class: "check-row", style: "border:0" }, '<input type="checkbox"' + (sv.on === false ? "" : (sv.on || ["goals","full","homework","test","discussion"].indexOf(it.k) > -1 ? " checked" : "")) + '><b>' + esc(it.label) + '</b>');
      var tp = h("select"); UP_TYPES.filter(function(x){ return x[0] !== "resource"; }).forEach(function(x){ tp.appendChild(h("option", { value: x[0] }, x[1])); }); tp.value = sv.type || BATCH_DEF[it.k] || "page";
      var ti = h("input", { value: it.title, style: "width:100%" }), sec = h("select", { style: "width:100%" });
      var op = h("input", { type: "datetime-local" }), du = h("input", { type: "datetime-local" }), cl = h("input", { type: "datetime-local" });
      var det = h("div", { style: "margin-inline-start:28px" });
      function lab(t, el){ var w = h("label", { class: "field" }, '<span>' + t + '</span>'); w.appendChild(el); det.appendChild(w); return w; }
      lab("المكان", tp); lab("العنوان", ti); lab("الأسبوع", sec); var rO = lab("يُفتح في", op), rD = lab("آخر موعد للتسليم", du), rC = lab("يُغلق في", cl);
      function sync(){ det.classList.toggle("hidden", !cb.querySelector("input").checked); rO.classList.toggle("hidden", ["assign","quiz"].indexOf(tp.value) < 0); rC.classList.toggle("hidden", ["assign","quiz"].indexOf(tp.value) < 0); rD.classList.toggle("hidden", tp.value !== "assign"); }
      cb.querySelector("input").onchange = sync; tp.onchange = sync; sync();
      box.appendChild(cb); box.appendChild(det); lw.appendChild(box);
      rows.push({ it: it, cb: cb.querySelector("input"), tp: tp, ti: ti, sec: sec, op: op, du: du, cl: cl, sync: sync });
    });
    body.appendChild(lw);
    loadSecs();
    function applyTpl(tp){ rows.forEach(function(r){ var s = tp.items[r.it.key] || tp.items[r.it.k]; r.cb.checked = !!(s && s.on); if (s && s.type) r.tp.value = s.type; r.sync(); }); if (tp.vis) visSel.value = tp.vis; toast("طُبّق القالب «" + tp.name + "»"); }
    function snapshot(){ var o = {}; rows.forEach(function(r){ o[r.it.key] = { on: r.cb.checked, type: r.tp.value }; o[r.it.k] = o[r.it.k] || o[r.it.key]; }); return o; }
    modal("حزمة رفع: " + (L.meta.lesson || L.name), body, [{ t: "ارفع المحدد", pri: true, fn: function(){
      var ids = chosen(); if (!ids.length){ toast("اختر شعبة"); return false; }
      var sel = rows.filter(function(r){ return r.cb.checked; }); if (!sel.length){ toast("حدّد بطاقة واحدة على الأقل"); return false; }
      var gOpt = secSel.selectedOptions[0];
      var C = { courses: ids, cnames: {}, visible: visSel.value === "hidden" ? 0 : 1, availFrom: null, withAns: withAns.querySelector("input").checked, forumName: forumSel.value || null, attempts: null, maxgrade: 10, assign: (PREF.get("up", {})[ "homework" ] || {}).assign || { online: 1, file: 1, maxfiles: 1 } };
      cs.forEach(function(c){ if (ids.indexOf(c.id) > -1) C.cnames[c.id] = c.name; });
      P = { courses: ids, vis: visSel.value, withAns: C.withAns, forumName: C.forumName, sectionName: gOpt ? gOpt.getAttribute("data-n") : null, items: snapshot() }; PREF.set("batch", P);
      busy(true, "يجهّز الحزمة…");
      Promise.all(sel.map(function(r){
        var o = r.sec.value ? r.sec.selectedOptions[0] : gOpt;
        var it = Object.assign({}, r.it, { type: r.tp.value, title: r.ti.value.trim() || r.it.title, section: o ? +o.value : 1, sectionName: o ? o.getAttribute("data-n") || null : null,
          open: r.op.value ? new Date(r.op.value).getTime() : null, due: r.du.value ? new Date(r.du.value).getTime() : null, close: r.cl.value ? new Date(r.cl.value).getTime() : null });
        return buildJob(L, it, C).then(function(job){ job.id = uid(); return BIG.set("job_" + job.id, job).then(function(){ return job; }); });
      })).then(function(jobs){
        busy(false);
        var steps = [];
        jobs.forEach(function(job){ ids.forEach(function(cid){ steps.push({ type: "upload", label: C.cnames[cid] + ": " + job.title + (job.sectionName ? " ← " + job.sectionName : ""), spec: { jobId: job.id, cid: cid } }); }); });
        TASK.start("حزمة رفع: " + (L.meta.lesson || L.name) + " (" + arNum(jobs.length) + " عناصر × " + arNum(ids.length) + " شعبة)", steps, { done: function(){ MD.clearCache(); if (CUR && CUR.s === "mcourse") SCREENS.mcourse(CUR.a); } });
      }, function(e){ busy(false); alert(e.message); });
    } }, { t: "احفظ كقالب", fn: function(){ var n = prompt("اسم القالب", "حزمتي"); if (!n) return false; tpls = tpls.filter(function(x){ return x.name !== n; }); tpls.push({ name: n, items: snapshot(), vis: visSel.value }); PREF.set("batchTpls", tpls); drawTpls(); toast("حُفظ القالب"); return false; } }, { t: "إلغاء" }]);
  }, function(e){ busy(false); alert(e.message); });
}

/* ---------- المنتديات: إنشاء منتدى بمواضيعه، أو إضافة مواضيع لمنتدى موجود ---------- */
var FORUM_TYPES = [["general","منتدى عام (مواضيع متعددة)"],["qanda","سؤال وجواب (لا يرى الطالب الردود قبل أن يجيب)"],["single","نقاش واحد بسيط"],["eachuser","كل طالب ينشر موضوعاً واحداً"]];
function topicsEditor(box, topics, L){
  function draw(){
    box.innerHTML = '<b>المواضيع / الأسئلة (' + arNum(topics.length) + ')</b>';
    topics.forEach(function(tp, i){
      var w = h("div", { class: "q", style: "padding:8px" });
      var s = h("input", { value: tp.subject, placeholder: "عنوان الموضوع", style: "width:100%;font-weight:700" }), m = h("textarea", { rows: "3", style: "width:100%", placeholder: "نص الموضوع أو السؤال" }); m.value = tp.message;
      s.oninput = function(){ tp.subject = s.value; }; m.oninput = function(){ tp.message = m.value; };
      w.appendChild(s); w.appendChild(m); w.appendChild(btn("حذف", "", function(){ topics.splice(i, 1); draw(); })); box.appendChild(w);
    });
    var t = h("div", { class: "tools" });
    t.appendChild(btn("أضف موضوعاً", "", function(){ topics.push({ subject: "", message: "" }); draw(); }));
    if (L && L.cards.discussion && L.cards.discussion.data) t.appendChild(btn("من بطاقة النقاش", "", function(){ var sc = L.cards.discussion.data.sections || []; topics.push({ subject: (sc[0] && sc[0].h) || "موضوع للنقاش", message: sc.map(function(x){ return (sc.length > 1 && x.h ? x.h + "\n" : "") + x.b; }).join("\n\n") }); draw(); }));
    t.appendChild(btn("اقترح بالذكاء الاصطناعي", "", function(){
      var ctx = L ? "الدرس: " + (L.meta.lesson || L.name) + (L.cards.summary && L.cards.summary.data ? "\nالملخص: " + L.cards.summary.data.sections.map(function(x){ return x.b; }).join(" ").slice(0, 1500) : "") : prompt("عن أي موضوع؟", "") || "";
      if (!ctx) return;
      busy(true, "يقترح الذكاء الاصطناعي مواضيع…");
      aiCall([{ text: ctx + "\nاقترح ٣ مواضيع نقاش قصيرة لمنتدى الموديل لطلاب الصف السابع، كل موضوع سؤال يجيب عنه الطالب في سطرين. أخرج JSON: {\"topics\":[{\"subject\":\"عنوان قصير\",\"message\":\"نص السؤال\"}]}" }], { temp: 0.7 }).then(function(r){
        busy(false); var l = (r.topics || []).map(function(x){ return { subject: clean(x.subject), message: clean(x.message) }; }).filter(function(x){ return x.subject || x.message; });
        if (!l.length){ toast("لم تصل اقتراحات"); return; }
        approve("مواضيع مقترحة", esc(l.map(function(x){ return "• " + x.subject + ": " + x.message; }).join("\n")), function(){ l.forEach(function(x){ topics.push(x); }); draw(); });
      }, function(e){ busy(false); alert(e.message); });
    }));
    box.appendChild(t);
  }
  draw();
}
function coursePicker(cs, pre, onchange){
  var cbox = h("div");
  cs.forEach(function(c){ var r = h("label", { class: "check-row" }, '<input type="checkbox" value="' + c.id + '"' + (pre.indexOf(c.id) > -1 ? " checked" : "") + '><span>' + esc(c.name) + ' <span class="mut cap"></span></span>'); cbox.appendChild(r);
    MD.canEdit(c.id).then(function(ok){ var sp = r.querySelector(".cap"); sp.textContent = ok ? "● صلاحية تحرير" : "● بلا صلاحية"; sp.style.color = ok ? "#1d6b3a" : "#b3261e"; if (!ok){ r.querySelector("input").checked = false; r.querySelector("input").disabled = true; } }); });
  var all = h("button", { class: "chip" }, "كل الشعب المسموحة"); all.onclick = function(){ cbox.querySelectorAll("input").forEach(function(x){ if (!x.disabled) x.checked = true; }); if (onchange) onchange(); }; cbox.appendChild(all);
  if (onchange) cbox.onchange = onchange;
  cbox.chosen = function(){ return Array.prototype.filter.call(cbox.querySelectorAll("input"), function(x){ return x.checked; }).map(function(x){ return +x.value; }); };
  return cbox;
}
function addTopics(cid, forumName, topics, step){
  return MD.contents(cid, true).then(function(secs){
    var f = null; secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === "forum" && normAr(m.name) === normAr(forumName) && (!f || m.id > f.id)) f = m; }); });
    if (!f) throw new Error("لا يوجد منتدى باسم «" + forumName + "» في هذه الشعبة");
    var done = (step && step.topicsDone) || 0, c = Promise.resolve();
    topics.forEach(function(tp, i){ if (i < done) return; c = c.then(function(){ if (step) step.note = "موضوع " + arNum(i + 1) + " من " + arNum(topics.length);
      return MD.ws("mod_forum_add_discussion", { forumid: f.instance, subject: tp.subject || ("موضوع " + (i + 1)), message: (tp.message || tp.subject).replace(/\n/g, "<br>") }, true).then(function(){ if (step) step.topicsDone = i + 1; }); }); });
    return c.then(function(){ return arNum(topics.length) + " مواضيع"; });
  });
}
STEPX.forumnew = function(spec, step){
  return BIG.get("job_" + spec.jobId).then(function(job){
    if (!job) throw new Error("بيانات العملية غير موجودة");
    var cid = spec.cid;
    return (step.created ? Promise.resolve() : MD.contents(cid, true).then(function(secs){
      var tgt = secByName(secs, job.sectionName, job.sectionName ? null : job.section);
      if (!tgt) throw new Error("لا يوجد قسم باسم «" + job.sectionName + "» في هذه الشعبة");
      var pre = step.tried ? findCm2(cid, job.name, "forum") : Promise.resolve(null);
      return pre.then(function(ex){
        if (ex) return;
        step.tried = true;
        var single = job.ftype === "single" && job.topics[0];
        return mdAddModule(cid, tgt.section, "forum", { name: job.name, intro: single ? (single.message || single.subject).replace(/\n/g, "<br>") : (job.intro || "").replace(/\n/g, "<br>"), visible: job.visible, set: { type: job.ftype } });
      }).then(function(){ return findCm2(cid, job.name, "forum"); }).then(function(cm){
        if (!cm) throw new Error("لم أجد المنتدى بعد إنشائه");
        step.created = true;
        if (cm._sec.id !== tgt.id) return MD.cmAction(cid, cm.id, "move", tgt.id);
      });
    })).then(function(){
      if (job.ftype === "single" || !job.topics.length) return "أُنشئ المنتدى";
      return addTopics(cid, job.name, job.topics, step).then(function(n){ return "أُنشئ المنتدى + " + n; });
    });
  });
};
STEPX.forumtopics = function(spec, step){
  return BIG.get("job_" + spec.jobId).then(function(job){ if (!job) throw new Error("بيانات العملية غير موجودة"); return addTopics(spec.cid, job.name, job.topics, step); });
};
function openForum(o){
  o = o || {};
  if (!MD.logged()){ toast("سجّل الدخول إلى الموديل أولاً"); go("moodle"); return; }
  var L = o.lessonId ? lessonById(o.lessonId) : null;
  busy(true, "جارٍ جلب مقرراتك…");
  MD.courses().then(function(cs){
    busy(false);
    var P = PREF.get("forumNew", {}), body = h("div");
    function fld(t, el){ var w = h("label", { class: "field" }, '<span>' + t + '</span>'); w.appendChild(el); body.appendChild(w); return el; }
    var name = fld("اسم المنتدى", h("input", { value: L ? "نقاش: " + (L.meta.lesson || L.name) : "" }));
    var type = fld("نوع المنتدى", h("select")); FORUM_TYPES.forEach(function(x){ type.appendChild(h("option", { value: x[0] }, x[1])); }); type.value = P.type || "general";
    var intro = fld("وصف المنتدى (اختياري)", h("textarea", { rows: "2" }));
    var pre = o.cid ? [o.cid] : (P.courses || []).filter(function(id){ return cs.some(function(c){ return c.id === id; }); }); if (!pre.length && cs.length) pre = [cs[0].id];
    var secSel = h("select");
    var cp = coursePicker(cs, pre, function(){ load(); }); var cw = h("div", { class: "field" }, '<span>الشعب</span>'); cw.appendChild(cp); body.appendChild(cw);
    fld("الأسبوع (بالاسم في كل شعبة)", secSel);
    function load(){ var ids = cp.chosen(); if (!ids.length) return; MD.contents(ids[0]).then(function(secs){ secSel.innerHTML = ""; secs.forEach(function(s){ secSel.appendChild(h("option", { value: s.section, "data-n": s.name || "" }, esc(s.name || ("القسم " + s.section)))); });
      var want = o.sectionName || P.sectionName; var hit = want ? secs.filter(function(s){ return normAr(s.name) === normAr(want); })[0] : null; secSel.value = String(hit ? hit.section : (o.section != null ? o.section : 1)); }); }
    load();
    var topics = [];
    if (L && L.cards.discussion && L.cards.discussion.data){ var sc = L.cards.discussion.data.sections || []; topics.push({ subject: (sc[0] && sc[0].h) || "موضوع للنقاش", message: sc.map(function(x){ return x.b; }).join("\n\n") }); }
    var tb = h("div", { class: "card", style: "padding:8px" }); body.appendChild(tb); topicsEditor(tb, topics, L);
    var note = h("p", { class: "mut" }); body.appendChild(note);
    type.onchange = function(){ note.textContent = type.value === "single" ? "في النقاش الواحد البسيط يُستعمل الموضوع الأول فقط سؤالاً للنقاش." : type.value === "qanda" ? "كل موضوع سؤالٌ يجيب عنه الطالب قبل أن يرى إجابات زملائه." : ""; }; type.onchange();
    modal("منتدى جديد", body, [{ t: "أنشئ", pri: true, fn: function(){
      var ids = cp.chosen(); if (!ids.length){ toast("اختر شعبة"); return false; }
      if (!name.value.trim()){ toast("اكتب اسم المنتدى"); return false; }
      var tps = topics.filter(function(x){ return (x.subject || "").trim() || (x.message || "").trim(); });
      if (type.value === "single" && !tps.length){ toast("أضف سؤال النقاش"); return false; }
      var opt = secSel.selectedOptions[0];
      var job = { id: uid(), name: name.value.trim(), ftype: type.value, intro: intro.value, topics: tps, section: opt ? +opt.value : 1, sectionName: opt ? opt.getAttribute("data-n") || null : null, visible: 1 };
      PREF.set("forumNew", { type: job.ftype, courses: ids, sectionName: job.sectionName });
      BIG.set("job_" + job.id, job).then(function(){
        TASK.start("منتدى: " + job.name, ids.map(function(cid){ return { type: "forumnew", label: (cs.filter(function(c){ return c.id === cid; })[0] || {}).name + ": " + job.name, spec: { jobId: job.id, cid: cid } }; }), { done: function(){ MD.clearCache(); if (CUR && CUR.s === "mcourse") SCREENS.mcourse(CUR.a); } });
      });
    } }, { t: "إلغاء" }]);
  }, function(e){ busy(false); alert(e.message); });
}
function openTopics(cid, md){
  MD.courses().then(function(cs){
    var body = h("div"), topics = [];
    body.appendChild(h("p", { class: "mut" }, "تُضاف المواضيع إلى «" + md.name + "». ويمكن تعميمها على الشعب الأخرى التي فيها منتدى بالاسم نفسه."));
    var tb = h("div", { class: "card", style: "padding:8px" }); body.appendChild(tb); topicsEditor(tb, topics, null);
    var cp = coursePicker(cs, [cid]); var cw = h("div", { class: "field" }, '<span>الشعب</span>'); cw.appendChild(cp); body.appendChild(cw);
    cs.forEach(function(c, i){ MD.contents(c.id).then(function(secs){ var has = secs.some(function(s){ return (s.modules || []).some(function(m){ return m.modname === "forum" && normAr(m.name) === normAr(md.name); }); }); var sp = cp.querySelectorAll(".check-row")[i].querySelector("span"); sp.appendChild(h("span", { style: "color:" + (has ? "#1d6b3a" : "#b3261e") + ";font-size:12px" }, has ? " ✓ فيها المنتدى" : " ✗ ليس فيها")); if (!has) cp.querySelectorAll("input")[i].checked = false; }); });
    modal("أضف مواضيع: " + md.name, body, [{ t: "أضف", pri: true, fn: function(){
      var tps = topics.filter(function(x){ return (x.subject || "").trim() || (x.message || "").trim(); }); if (!tps.length){ toast("أضف موضوعاً"); return false; }
      var ids = cp.chosen(); if (!ids.length){ toast("اختر شعبة"); return false; }
      var job = { id: uid(), name: md.name, topics: tps };
      BIG.set("job_" + job.id, job).then(function(){ TASK.start("مواضيع في «" + md.name + "»", ids.map(function(c){ return { type: "forumtopics", label: (cs.filter(function(x){ return x.id === c; })[0] || {}).name, spec: { jobId: job.id, cid: c } }; }), { done: function(){ MD.clearCache(); } }); });
    } }, { t: "إلغاء" }]);
  });
}
/* أزرار المنتدى في شاشة الشعبة */
(function(){
  var _mx = modExtras;
  modExtras = function(md, c, s, bd){
    _mx(md, c, s, bd);
    if (md.modname === "forum"){ var tools = bd.lastChild && bd.lastChild.classList && bd.lastChild.classList.contains("row") ? bd.lastChild : null; var b = btn("أضف مواضيع", "pri", function(){ openTopics(+(CUR && CUR.a) || 0, md); }); if (tools) tools.insertBefore(b, tools.firstChild); else bd.appendChild(b); }
  };
  var _up = chooseUploadSource;
  chooseUploadSource = function(cid, section, sectionName){
    _up(cid, section, sectionName);
    var t = h("div", { class: "tools" });
    t.appendChild(btn("منتدى جديد هنا", "", function(){ closeTop(); openForum({ cid: cid, section: section, sectionName: sectionName }); }));
    var last = LESSONS.slice().sort(function(a, b){ return b.created - a.created; }).filter(function(L){ return batchItems(L).length; });
    last.slice(0, 3).forEach(function(L){ t.appendChild(btn("حزمة من «" + (L.meta.lesson || L.name) + "»", "", function(){ closeTop(); PREF.set("batch", Object.assign(PREF.get("batch", {}), { sectionName: sectionName, courses: [cid] })); openBatch(L, cid); })); });
    var ov = document.querySelectorAll("body > .busy.show:not(#busy):not(.task) > .card"), host = ov[ov.length - 1];
    if (host) host.insertBefore(t, host.children[1] || null);
  };
})();
/* زر الحزمة والمنتدى في شاشة الدرس */
(function(){
  var _l = SCREENS.lesson;
  SCREENS.lesson = function(id){
    _l(id);
    var L = lessonById(id); if (!L || !batchItems(L).length) return;
    var c = h("div", { class: "card", style: "padding:10px" });
    var r = h("div", { class: "row", style: "flex-wrap:wrap" });
    r.appendChild(btn("حزمة رفع إلى الموديل (عدة بطاقات مرة واحدة)", "acc", function(){ openBatch(L); }));
    r.appendChild(btn("منتدى نقاش من هذا الدرس", "", function(){ openForum({ lessonId: L.id }); }));
    c.appendChild(r);
    var m = $("main"); m.insertBefore(c, m.children[1] || null);
  };
})();
/* مداخل سجل الطلاب */
(function(){
  var _h = SCREENS.home;
  SCREENS.home = function(){ _h(); var r = Array.prototype.filter.call(document.querySelectorAll("#main .card"), function(x){ return /الطلاب والموديل/.test(x.textContent); })[0]; if (r){ var row = r.querySelector(".row"); row.insertBefore(btn("سجل الطلاب", "pri", function(){ go("registry"); }), row.children[2] || null); } };
  var _m = SCREENS.moodle;
  SCREENS.moodle = function(){ _m(); if (!MD.logged()) return; var hd = $("main").querySelector(".card .tools"); if (hd){ hd.insertBefore(btn("سجل الطلاب", "pri", function(){ go("registry"); }), hd.children[2] || null); hd.appendChild(btn("منتدى جديد", "", function(){ openForum({}); })); } };
})();
if (CUR && CUR.s === "home") SCREENS.home();
