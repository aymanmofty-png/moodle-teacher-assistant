/* ===== الموديل (الإصدار المحسّن): القسم بالاسم، الطريقة البديلة، الصلاحيات، الرفع بخطوات، شاشة المقرر، الاختيار المتعدد ===== */

/* ---------- تصحيح الرابط تلقائياً ---------- */
MD.normUrl = function(u){
  u = String(u || "").trim(); if (!u) return u;
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  u = u.replace(/[?#].*$/, "");
  u = u.replace(/\/(login|my|course|mod|user|admin|webservice|lib|theme|grade|calendar|message|blocks|local|question|report|enrol|cohort|badges|auth|draftfile\.php|pluginfile\.php|index\.php)(\/.*)?$/i, "");
  return u.replace(/\/+$/, "");
};
(function(){ var _l = MD.login; MD.login = function(url, u, p){ return _l(MD.normUrl(url), String(u).trim(), p); }; })();

/* ---------- الصلاحيات والطريقة البديلة ---------- */
var CANEDIT = {};
MD.canEdit = function(cid){
  if (CANEDIT[cid] != null) return Promise.resolve(CANEDIT[cid]);
  return MD.page("/course/modedit.php?add=label&type=&course=" + cid + "&section=0&return=0&sr=0").then(function(r){ CANEDIT[cid] = /_qf__mod_label_mod_form/.test(r.text); return CANEDIT[cid]; }, function(){ return false; });
};
function legacy(path){
  return MD.ensureWeb().then(function(){ return NET.req({ url: MD.base() + path + (path.indexOf("?") > -1 ? "&" : "?") + "sesskey=" + MD.sesskey(), noRetry: true }); })
    .then(function(r){
      var doc = new DOMParser().parseFromString(r.text, "text/html"), err = doc.querySelector(".errorbox .errormessage, .errorbox, [data-rel=\"fatalerror\"]");
      if (err && !/course\/view\.php/.test(r.url)) throw new Error(clean(err.textContent).slice(0, 220));
      return r;
    });
}
MD.cmAction = function(cid, cmid, action, sectionid){
  var map = { hide: "cm_hide", show: "cm_show", del: "cm_delete", move: "cm_move" }, args = { action: map[action], courseid: cid, ids: [cmid] };
  if (action === "move") args.targetsectionid = sectionid;
  return MD.ajax("core_courseformat_update_course", args).then(function(){ return ""; }, function(e1){
    diag({ kind: "ajaxfail", action: action, err: e1.message });
    var p = action === "hide" ? legacy("/course/mod.php?hide=" + cmid) : action === "show" ? legacy("/course/mod.php?show=" + cmid) : action === "del" ? legacy("/course/mod.php?delete=" + cmid + "&confirm=1") :
      legacy("/course/mod.php?copy=" + cmid).then(function(){ return legacy("/course/mod.php?movetosection=" + sectionid); });
    return p.then(function(){ return "نُفّذ بالطريقة البديلة"; }, function(e2){ throw new Error((e2.message || "") + (e1.message ? " | " + e1.message : "")); });
  });
};
MD.sectionDelete = function(cid, sid){
  return MD.ajax("core_courseformat_update_course", { action: "section_delete", courseid: cid, ids: [sid] }).then(function(){ return ""; }, function(e1){
    diag({ kind: "ajaxfail", action: "section_delete", err: e1.message });
    return legacy("/course/editsection.php?id=" + sid + "&delete=1&confirm=1").then(function(){ return "نُفّذ بالطريقة البديلة"; });
  });
};
function findCm2(cid, name, modname){
  return MD.contents(cid, true).then(function(secs){ var best = null;
    secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === modname && m.name === name && (!best || m.id > best.id)){ best = m; best._sec = s; } }); });
    return best; });
}
function secByName(secs, name, num){
  var t = null, n = normAr(name || "");
  if (n) secs.forEach(function(s){ if (!t && normAr(s.name) === n) t = s; });
  if (!t && !n && num != null) secs.forEach(function(s){ if (s.section === num) t = s; });
  return t;
}

/* ---------- إنشاء نشاط في شعبة واحدة ---------- */
function createIn(job, cid, secnum, fileBlob, step){
  var o = { name: job.title, visible: job.visible, availFrom: job.availFrom, group: job.courses.length === 1 ? job.group : null, dates: {} };
  if (job.type === "forum"){
    return MD.contents(cid).then(function(secs){
      var fid = null, first = null;
      secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname !== "forum") return; if (!first && !/news|إعلانات|الأخبار/i.test(m.name)) first = m; if (job.forumName && m.name === job.forumName) fid = m.instance; }); });
      if (!fid && first) fid = first.instance;
      if (!fid) throw new Error("لا يوجد منتدى نقاش في هذه الشعبة");
      var prm = { forumid: fid, subject: job.title, message: job.html };
      if (job.courses.length === 1 && job.group) prm.groupid = +job.group;
      return MD.ws("mod_forum_add_discussion", prm, true);
    });
  }
  if (job.type === "label"){
    var lp = fileBlob ? MD.upload(fileBlob, job.fileName) : Promise.resolve(null);
    return lp.then(function(item){ o.intro = item ? job.html.replace("@@IMG@@", "@@PLUGINFILE@@/" + encodeURIComponent(job.fileName)) : job.html; if (item) o.introItem = item; o.name = null; return mdAddModule(cid, secnum, "label", o); });
  }
  if (job.type === "page"){ o.intro = ""; o.set = { "page[text]": job.html, "page[format]": 1 }; return mdAddModule(cid, secnum, "page", o); }
  if (job.type === "assign"){
    var A = job.assign || { online: 1, file: 1 };
    o.intro = job.html;
    o.set = { "assignsubmission_onlinetext_enabled": A.online ? 1 : 0, "assignsubmission_file_enabled": A.file ? 1 : 0, "submissiondrafts": A.drafts ? 1 : 0 };
    if (A.file){ o.set["assignsubmission_file_maxfiles"] = A.maxfiles || 1; o.set["assignsubmission_file_maxsizebytes"] = A.maxsize || 0; o.set["assignsubmission_file_filetypes[filetypes]"] = A.types || ""; }
    if (A.online && A.words){ o.set["assignsubmission_onlinetext_wordlimit_enabled"] = 1; o.set["assignsubmission_onlinetext_wordlimit"] = A.words; }
    if (job.maxgrade) o.set["grade[modgrade_point]"] = job.maxgrade;
    o.dates = { allowsubmissionsfromdate: job.open || null, duedate: job.due || null, cutoffdate: job.close || null, gradingduedate: null };
    return mdAddModule(cid, secnum, "assign", o);
  }
  if (job.type === "quiz"){
    o.intro = job.html || ""; o.dates = { timeopen: job.open || null, timeclose: job.close || null }; o.set = {};
    if (job.timelimit){ o.set["timelimit[enabled]"] = 1; o.set["timelimit[number]"] = job.timelimit; o.set["timelimit[timeunit]"] = 60; }
    if (job.attempts != null) o.set["attempts"] = job.attempts;
    return mdAddModule(cid, secnum, "quiz", o).then(function(){ return addQuizQuestions(job, cid, step); });
  }
  if (job.type === "scorm" || job.type === "resource"){
    if (!fileBlob) return Promise.reject(new Error("لا يوجد ملف"));
    return MD.upload(fileBlob, job.fileName).then(function(item){
      o.intro = job.html || ""; o.set = job.type === "scorm" ? { packagefile: item, scormtype: "local" } : { files: item };
      return mdAddModule(cid, secnum, job.type, o);
    });
  }
  return Promise.reject(new Error("نوع غير معروف"));
}
function addQuizQuestions(job, cid, step){
  return findCm2(cid, job.title, "quiz").then(function(cm){
    if (!cm) throw new Error("أُنشئ الاختبار لكن لم أجده لإضافة الأسئلة");
    return mdQuizCategory(cm.id).then(function(cat){
      var c = Promise.resolve(), done = 0;
      job.questions.forEach(function(q, i){ c = c.then(function(){ if (step) step.note = "سؤال " + arNum(i+1) + " من " + arNum(job.questions.length); return mdAddQuestion(cid, cm.id, cat, q, i).then(function(){ done++; }); }); });
      return c.then(function(){ return arNum(done) + " أسئلة"; });
    });
  });
}
/* شعبة واحدة: القسم بالاسم، منع إنشاء أقسام، التحقق من المكان، الحماية من التكرار */
function uploadOne(job, cid, fileBlob, step){
  var modname = job.type === "resource" ? "resource" : job.type;
  return MD.contents(cid, true).then(function(secs){
    var tgt = secByName(secs, job.sectionName, job.sectionName ? null : job.section);
    if (!tgt && job.sectionName && cid === job.courses[0]) tgt = secByName(secs, "", job.section);
    if (!tgt) throw new Error("لا يوجد قسم باسم «" + (job.sectionName || job.section) + "» في هذه الشعبة، فلم يُرفع إليها شيء.");
    var named = ["page","assign","quiz","scorm","resource"].indexOf(job.type) > -1;
    var pre = step && step.tried && named ? findCm2(cid, job.title, modname) : Promise.resolve(null);
    return pre.then(function(existing){
      if (existing){ step.note = "كان قد أُنشئ في محاولة سابقة"; return null; }
      if (step) step.tried = true;
      return createIn(job, cid, tgt.section, fileBlob, step);
    }).then(function(note){
      note = typeof note === "string" ? note : (step && step.note) || "";
      if (!named) return note;
      return findCm2(cid, job.title, modname).then(function(cm){
        if (!cm) throw new Error("لم أجد النشاط بعد إنشائه، تحقق من المقرر");
        var where = "وُضع في «" + (tgt.name || tgt.section) + "»";
        if (cm._sec.id !== tgt.id){
          diag({ kind: "misplaced", title: job.title, created: cm._sec.name, want: tgt.name });
          return MD.cmAction(cid, cm.id, "move", tgt.id).then(function(){ return findCm2(cid, job.title, modname); }).then(function(cm2){
            if (!cm2 || cm2._sec.id !== tgt.id) throw new Error("أُنشئ في «" + cm._sec.name + "» وتعذّر نقله إلى «" + tgt.name + "»");
            return (note ? note + " • " : "") + "أنشأه الموديل في «" + cm._sec.name + "» فنُقل إلى «" + (tgt.name || tgt.section) + "»";
          });
        }
        return (note ? note + " • " : "") + where;
      });
    });
  });
}
STEPX.upload = function(spec, step){
  return BIG.get("job_" + spec.jobId).then(function(job){
    if (!job) throw new Error("بيانات العملية غير موجودة");
    var blob = job.fileB64 ? b64Blob(job.fileB64, job.fileMime || "application/octet-stream") : null;
    return uploadOne(job, spec.cid, blob, step);
  });
};
function startUpload(job){
  job.id = job.id || uid();
  return BIG.set("job_" + job.id, job).then(function(){
    var steps = job.courses.map(function(cid){ return { type: "upload", label: ((job.cnames && job.cnames[cid]) || ("المقرر " + cid)) + ": " + (job.title || "نص") + (job.sectionName ? " ← " + job.sectionName : ""), spec: { jobId: job.id, cid: cid } }; });
    return TASK.start("رفع: " + (job.title || (UP_TYPES.filter(function(x){ return x[0] === job.type; })[0] || [])[1] || ""), steps, { done: function(){ MD.clearCache(); if (CUR && CUR.s === "mcourse") SCREENS.mcourse(CUR.a); } });
  });
}
runUpload = function(job){ return startUpload(job); };

/* ---------- خطوات الإجراءات على الأنشطة والأقسام ---------- */
STEPX.cmact = function(s){
  if (s.action !== "move") return MD.cmAction(s.cid, s.cmid, s.action);
  return MD.contents(s.cid, true).then(function(secs){
    var t = secByName(secs, s.sectionName, null); if (!t) throw new Error("لا يوجد قسم «" + s.sectionName + "» في هذه الشعبة");
    return MD.cmAction(s.cid, s.cmid, "move", t.id);
  });
};
STEPX.secdel = function(s){ return MD.sectionDelete(s.cid, s.sid); };
var ACT_NAME = { hide: "إخفاء", show: "إظهار", del: "حذف", move: "نقل" };

/* اختيار الشعب الأخرى يدوياً مع بيان وجود الأنشطة فيها */
function bulkTargets(cid, items, cb){
  busy(true, "يبحث في الشعب الأخرى…");
  MD.courses().then(function(cs){
    return Promise.all(cs.map(function(c){ return Promise.all([MD.contents(c.id), MD.canEdit(c.id)]).then(function(r){ return { c: c, secs: r[0], can: r[1] }; }, function(){ return { c: c, secs: [], can: false }; }); }));
  }).then(function(all){
    busy(false);
    var b = h("div", null, '<p class="mut">اختر الشعب التي يُطبَّق عليها الإجراء. الأخضر: لك صلاحية التحرير، الأحمر: بلا صلاحية.</p>'), rows = [];
    all.forEach(function(x){
      var map = {}; items.forEach(function(it){ x.secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === it.modname && m.name === it.name) map[it.id] = m.id; }); }); });
      if (x.c.id === cid) items.forEach(function(it){ map[it.id] = it.id; });
      var found = Object.keys(map).length, me = x.c.id === cid;
      var r = h("label", { class: "check-row", style: "color:" + (x.can ? "#1d6b3a" : "#b3261e") }, '<input type="checkbox"' + ((me || (found === items.length && x.can)) ? " checked" : "") + (x.can && found ? "" : " disabled") + '><span><b>' + esc(x.c.name) + '</b> ' + (me ? "(هذه الشعبة)" : "") + '<br><span class="mut">وُجد ' + arNum(found) + ' من ' + arNum(items.length) + (x.can ? "" : " • بلا صلاحية تحرير") + '</span></span>');
      rows.push({ cb: r.querySelector("input"), x: x, map: map }); b.appendChild(r);
    });
    modal("الشعب", b, [{ t: "متابعة", pri: true, fn: function(){ cb(rows.filter(function(r){ return r.cb.checked; }).map(function(r){ return { cid: r.x.c.id, cname: r.x.c.name, secs: r.x.secs, map: r.map }; })); } }, { t: "إلغاء" }]);
  }, function(e){ busy(false); alert(e.message); });
}
function runBulk(cid, items, action, sectionName){
  bulkTargets(cid, items, function(targets){
    var steps = [];
    targets.forEach(function(t){ items.forEach(function(it){ var cm = t.map[it.id]; if (!cm) return;
      steps.push({ type: "cmact", label: t.cname + ": " + ACT_NAME[action] + " «" + it.name + "»" + (sectionName ? " ← " + sectionName : ""), spec: { cid: t.cid, cmid: cm, action: action, sectionName: sectionName } }); }); });
    if (!steps.length){ toast("لا يوجد ما يُنفّذ"); return; }
    if (action === "del" && !confirm("حذف " + arNum(steps.length) + " نشاطاً نهائياً من الموديل؟")) return;
    TASK.start(ACT_NAME[action] + " " + arNum(items.length) + " نشاط", steps, { done: function(){ MD.clearCache(); if (CUR && CUR.s === "mcourse") SCREENS.mcourse(CUR.a); } });
  });
}
pickTargets = function(cid, md, cb){ bulkTargets(cid, [md], function(list){ cb(list.filter(function(t){ return t.cid !== cid; }).map(function(t){ return { cid: t.cid, cname: t.cname, md: { id: t.map[md.id], name: md.name, modname: md.modname }, secs: t.secs }; })); }); };
modAction = function(cid, s, md, v, secs){
  if (!v) return;
  if (v === "rep"){ go("mreport", { courses: [cid], cmids: [md.id] }); return; }
  if (v === "grade"){ go("mgrade", { courseid: cid, cmid: md.id, instance: md.instance, name: md.name }); return; }
  if (v === "edit"){ editModule(cid, md); return; }
  if (v === "move"){ chooseSection(secs, s, function(t){ runBulk(cid, [md], "move", t.name); }); return; }
  runBulk(cid, [md], v);
};
function chooseSection(secs, cur, cb){
  var b = h("div"), sel = h("select", { style: "width:100%" });
  secs.forEach(function(x){ sel.appendChild(h("option", { value: x.id }, esc(x.name || ("القسم " + x.section)))); }); if (cur) sel.value = String(cur.id);
  b.appendChild(sel);
  modal("انقل إلى", b, [{ t: "متابعة", pri: true, fn: function(){ var t = secs.filter(function(x){ return String(x.id) === sel.value; })[0]; cb(t); } }, { t: "إلغاء" }]);
}

/* ---------- شاشة المقرر المحسّنة ---------- */
var TYPE_COL = { assign: "#c9862b", quiz: "#b0457a", forum: "#2f6f8f", page: "#3f3d9e", label: "#6b6987", resource: "#1d6b3a", scorm: "#7a3fc0", url: "#2f6f8f", folder: "#1d6b3a" };
SCREENS.mcourse = function(cid){
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  var multi = !!(SCREENS.mcourse._multi === cid), picked = {};
  var forced = SCREENS.mcourse._force === cid; SCREENS.mcourse._force = null;
  Promise.all([MD.courses(), MD.contents(cid, forced)]).then(function(r){
    var c = r[0].filter(function(x){ return x.id === cid; })[0] || { name: "المقرر" }, secs = r[1];
    $("ttl").textContent = c.name; m.innerHTML = "";
    var hd = h("div", { class: "card" }, '<b>' + esc(c.name) + '</b>');
    var t = h("div", { class: "tools" });
    t.appendChild(btn("تقرير الشعبة", "pri", function(){ go("mreport", { courses: [cid] }); }));
    t.appendChild(btn("كشف الشعبة", "", function(){ runReport("roster", [cid]); }));
    t.appendChild(btn(multi ? "إنهاء التحديد" : "تحديد متعدد", "", function(){ SCREENS.mcourse._multi = multi ? null : cid; SCREENS.mcourse(cid); }));
    t.appendChild(btn("حذف الأقسام الفارغة", "", function(){ emptySections(cid, secs); }));
    t.appendChild(btn("سجل العمليات", "", function(){ go("ops"); }));
    hd.appendChild(t); m.appendChild(hd);
    if (typeof cacheStrip === "function") cacheStrip(hd, cid);
    MD.canEdit(cid).then(function(ok){ hd.appendChild(h("div", { class: "mut", style: "color:" + (ok ? "#1d6b3a" : "#b3261e") + ";margin-top:6px" }, ok ? "● لك صلاحية التحرير في هذه الشعبة" : "● لا تملك صلاحية التحرير في هذه الشعبة")); });
    var selSec = PREF.get("selSec_" + cid, null);
    secs.forEach(function(s){
      var isSel = selSec === s.id;
      var markOn = PREF.get("marker_" + cid, -1) === s.section;
      var star = s.section > 0 ? (markOn ? '⭐ ' : '<span style="opacity:.3">☆</span> ') : '';
      var box = h("div", { class: "det", style: "border-inline-start:6px solid " + (markOn ? "#e0a420" : isSel ? "#b3261e" : "#3f3d9e") });
      box.innerHTML = '<div class="hd" style="' + (isSel ? "background:#3f3d9e;color:#fff" : "background:#efeefb") + '"><span class="t" style="font-size:16.5px">' + star + esc(s.name || ("القسم " + s.section)) + (markOn ? ' <span style="font-size:12px;background:#f6c343;color:#4a2c00;border-radius:10px;padding:1px 8px">مميّز</span>' : '') + (isSel ? ' <span style="font-size:11px;background:#b3261e;border-radius:10px;padding:1px 7px">مفتوح</span>' : '') + '</span><span class="st">' + arNum((s.modules || []).length) + '</span></div><div class="bd"></div>';
      var bd = box.querySelector(".bd");
      var OPN = (window.OPEN_SECS = window.OPEN_SECS || {})[cid] = (window.OPEN_SECS[cid] || {});
      if (window.EXAM_RE && EXAM_RE.test(s.name || "")){ box.style.borderInlineStartColor = "#c9862b"; box.querySelector(".hd").style.background = isSel ? "#854F0B" : "#FAEEDA"; if (!isSel) box.querySelector(".hd").style.color = "#633806"; }
      box.querySelector(".hd").onclick = function(){ var o = !box.classList.contains("open"); box.classList.toggle("open", o); OPN[s.id] = o ? 1 : 0; if (o && selSec !== s.id){ PREF.set("selSec_" + cid, s.id); SCREENS.mcourse(cid); } };
      if (OPN[s.id] === 1 || (isSel && OPN[s.id] !== 0)) box.classList.add("open");
      (s.modules || []).forEach(function(md){
        var col = TYPE_COL[md.modname] || "#6b6987";
        var row = h("div", { class: "list-item", style: "margin-inline-start:14px;border-inline-start:4px solid " + col + ";" + (md.visible ? "" : "opacity:.65") });
        if (multi){ var cb = h("input", { type: "checkbox", style: "width:22px;height:22px" }); cb.onchange = function(){ if (cb.checked) picked[md.id] = md; else delete picked[md.id]; bar.querySelector("b").textContent = arNum(Object.keys(picked).length) + " محدد"; }; row.appendChild(cb); }
        var info = h("div", { class: "grow" }, '<b style="font-size:14.5px">' + esc(md.name) + '</b><span class="mut"><span style="color:' + col + ';font-weight:700">' + esc(MODNAME[md.modname] || md.modname) + '</span>' + (md.visible ? "" : " • مخفي") + '</span>');
        row.appendChild(info);
        if (!multi){
          var act = h("select", { class: "btn sm" }); [["","إجراء…"],["edit","تعديل"],["move","نقل لأسبوع آخر"],[md.visible ? "hide" : "show", md.visible ? "إخفاء" : "إظهار"],["del","حذف"]].concat(md.modname === "quiz" || md.modname === "assign" ? [["rep","متابعة الطلاب"]] : []).concat(md.modname === "assign" ? [["grade","تصحيح"]] : []).concat([["inapp","عرض في الموديل داخل التطبيق"]]).forEach(function(x){ act.appendChild(h("option", { value: x[0] }, x[1])); });
          act.onchange = function(){ var v = act.value; act.value = ""; if (v === "inapp"){ openInApp(md.url || (MD.base() + "/mod/" + md.modname + "/view.php?id=" + md.id)); return; } modAction(cid, s, md, v, secs); };
          row.appendChild(act);
        }
        bd.appendChild(row);
        if (typeof modExtras === "function") modExtras(md, c, s, bd);
      });
      var up = h("button", { class: "btn sm pri", style: "margin-top:6px" }, "ارفع إلى هذا القسم");
      up.onclick = function(){ chooseUploadSource(cid, s.section, s.name); };
      bd.appendChild(up);
      if (typeof toggleHighlight === "function" && s.section > 0){
        var hlb = h("button", { class: "btn sm" + (markOn ? " acc" : ""), style: "margin-top:6px;margin-inline-start:6px" }, markOn ? "أزل التمييز" : "⭐ ميّز هذا الأسبوع");
        hlb.onclick = function(){ toggleHighlight(cid, s.section, !markOn); };
        bd.appendChild(hlb);
      }
      m.appendChild(box);
    });
    var bar = h("div", { class: (multi ? "" : "hidden"), style: "position:sticky;bottom:0;background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px;box-shadow:0 -4px 14px rgba(0,0,0,.08)" }, '<b>٠ محدد</b>');
    var bt = h("div", { class: "tools" });
    [["move","نقل"],["hide","إخفاء"],["show","إظهار"],["del","حذف"]].forEach(function(a){ bt.appendChild(btn(a[1], a[0] === "move" ? "pri" : "", function(){
      var items = Object.keys(picked).map(function(k){ return picked[k]; }); if (!items.length){ toast("حدّد أنشطة أولاً"); return; }
      if (a[0] === "move") chooseSection(secs, null, function(t){ runBulk(cid, items, "move", t.name); }); else runBulk(cid, items, a[0]);
    })); });
    bar.appendChild(bt); m.appendChild(bar);
    var lu = TASK.lastUnfinished(); if (lu) m.insertBefore(h("div", { class: "alert" }, "عملية لم تكتمل: «" + esc(lu.title) + "»"), m.children[1]), m.children[1].appendChild(btn("استكملها", "pri", function(){ TASK.resume(lu); })), m.children[1].appendChild(btn("تجاهل", "", function(){ TASK.dismiss(lu); this.parentNode.remove(); }));
  }, function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
function emptySections(cid, secs){
  var empty = secs.filter(function(s){ return s.section > 0 && !(s.modules || []).length; });
  if (!empty.length){ toast("لا توجد أقسام فارغة"); return; }
  var b = h("div", null, '<p class="mut">هذه الأقسام فارغة تماماً. حدّد ما تريد حذفه (المحدد مسبقاً: الأقسام الجديدة غير المسمّاة).</p>');
  var cbs = empty.map(function(s){ var r = h("label", { class: "check-row" }, '<input type="checkbox"' + (/قسم جديد|New section|^\s*$/i.test(s.name || "") ? " checked" : "") + '><span>' + esc(s.name || ("القسم " + s.section)) + '</span>'); b.appendChild(r); return { cb: r.querySelector("input"), s: s }; });
  modal("حذف الأقسام الفارغة", b, [{ t: "احذف المحدد", pri: true, fn: function(){
    var sel = cbs.filter(function(x){ return x.cb.checked; }); if (!sel.length){ toast("لم تحدد شيئاً"); return false; }
    TASK.start("حذف " + arNum(sel.length) + " قسم فارغ", sel.map(function(x){ return { type: "secdel", label: "حذف «" + (x.s.name || x.s.section) + "»", spec: { cid: cid, sid: x.s.id } }; }), { done: function(){ MD.clearCache(); SCREENS.mcourse(cid); } });
  } }, { t: "إلغاء" }]);
}

/* ---------- ماذا ترفع: الدروس ثم بطاقاتها ثم الأجزاء ---------- */
chooseUploadSource = function(cid, section, sectionName){
  var b = h("div");
  b.appendChild(h("p", { class: "mut" }, "اختر الدرس، ثم البطاقة التي ترفعها. أو ارفع ملفاً من الهاتف أو من مكتبتي."));
  LESSONS.slice().sort(function(a, c){ return c.created - a.created; }).forEach(function(L){
    var ready = CARDS.filter(function(d){ return d.fmt !== "local" && L.cards[d.k] && L.cards[d.k].data; });
    if (!ready.length) return;
    var det = h("details", { class: "card", style: "padding:8px;margin:6px 0" }, '<summary><b>' + esc(L.name) + '</b> <span class="mut">(' + arNum(ready.length) + ')</span></summary>');
    ready.forEach(function(d){
      var c = h("button", { class: "chip" }, esc(d.t)); c.onclick = function(){ closeTop(); openUpload({ lessonId: L.id, k: d.k, courseid: cid, section: section, sectionName: sectionName }); }; det.appendChild(c);
      if (d.k === "split") L.cards.split.data.parts.forEach(function(p, i){ var pc = h("button", { class: "chip", style: "background:#fff;border:1px dashed #9b98c4" }, "↳ " + esc(p.h)); pc.onclick = function(){ closeTop(); openUpload({ lessonId: L.id, k: "split", part: i, courseid: cid, section: section, sectionName: sectionName }); }; det.appendChild(pc); });
    });
    b.appendChild(det);
  });
  modal("ماذا ترفع؟", b, [{ t: "ملف من الهاتف", pri: true, fn: function(){ openUpload({ courseid: cid, section: section, sectionName: sectionName, type: "resource" }); } },
    { t: "من مكتبتي", fn: function(){ LIB.pick(function(item){ openUpload({ courseid: cid, section: section, sectionName: sectionName, type: "resource", libItem: item }); }); } }, { t: "إلغاء" }]);
};
function closeTop(){ var x = document.querySelectorAll("body > .busy.show:not(#busy):not(.task)"); if (x.length) x[x.length-1].remove(); }

/* ---------- نافذة الرفع المحسّنة ---------- */
openUpload = function(src){
  if (!MD.logged()){ toast("سجّل الدخول إلى الموديل أولاً"); go("moodle"); return; }
  var L = src.lessonId ? lessonById(src.lessonId) : null, k = src.k, def = cardDef(k || "") || {};
  var d = L && L.cards[k] && L.cards[k].data, part = (src.part != null && d && d.parts) ? d.parts[src.part] : null;
  busy(true, "جارٍ جلب مقرراتك…");
  MD.courses().then(function(cs){
    busy(false);
    var body = h("div"), P = PREF.get("up", {}), pk = (k || "_") + (part ? "_part" : ""), saved = P[pk] || P[k || "_"] || {};
    function field(label, el){ var w = h("label", { class: "field" }, '<span>' + label + '</span>'); w.appendChild(el); body.appendChild(w); return el; }
    var tSel = h("select"); UP_TYPES.forEach(function(t){ tSel.appendChild(h("option", { value: t[0] }, t[1])); }); tSel.value = src.type || saved.type || UP_DEFAULT[k] || "page";
    field("مكان الرفع (نوع النشاط)", tSel);
    var defTitle = part ? part.h : (def.t ? def.t + (L ? " – " + (L.meta.lesson || L.name) : "") : (src.libItem ? src.libItem.name.replace(/\.[^.]+$/, "") : ""));
    var title = field("العنوان", h("input", { value: defTitle }));
    var cbox = h("div"), selC = src.courseid ? [src.courseid] : (P.courses || []).filter(function(id){ return cs.some(function(c){ return c.id === id; }); });
    if (!selC.length && cs.length) selC = [cs[0].id];
    cs.forEach(function(c){ var r = h("label", { class: "check-row" }, '<input type="checkbox" value="' + c.id + '"' + (selC.indexOf(c.id) > -1 ? " checked" : "") + '><span>' + esc(c.name) + ' <span class="mut cap"></span></span>'); cbox.appendChild(r);
      MD.canEdit(c.id).then(function(ok){ var sp = r.querySelector(".cap"); sp.textContent = ok ? "● صلاحية تحرير" : "● بلا صلاحية تحرير"; sp.style.color = ok ? "#1d6b3a" : "#b3261e"; if (!ok){ r.querySelector("input").checked = false; r.querySelector("input").disabled = true; } }); });
    var cw = h("div", { class: "field" }, '<span>الشعب</span>'); cw.appendChild(cbox);
    var allB = h("button", { class: "chip" }, "كل الشعب المسموحة"); allB.onclick = function(){ cbox.querySelectorAll("input").forEach(function(x){ if (!x.disabled) x.checked = true; }); loadSecs(); };
    cw.appendChild(allB); body.appendChild(cw);
    var secSel = field("الأسبوع (يُبحث عنه بالاسم في كل شعبة)", h("select")), grpSel = field("مجموعة (اختياري، لشعبة واحدة)", h("select")), forumSel = field("المنتدى", h("select"));
    function chosen(){ return Array.prototype.filter.call(cbox.querySelectorAll("input"), function(x){ return x.checked; }).map(function(x){ return +x.value; }); }
    var secsFirst = [];
    function loadSecs(){
      var ids = chosen(); if (!ids.length) return;
      MD.contents(ids[0]).then(function(secs){
        secsFirst = secs;
        var wantName = src.sectionName || saved.sectionName || null, wantNum = src.section != null ? src.section : (saved.section != null ? saved.section : 1);
        secSel.innerHTML = ""; secs.forEach(function(s){ secSel.appendChild(h("option", { value: s.section, "data-n": s.name || "" }, esc(s.name || ("القسم " + s.section)))); });
        var hit = wantName ? secs.filter(function(s){ return normAr(s.name) === normAr(wantName); })[0] : null; secSel.value = String(hit ? hit.section : wantNum);
        forumSel.innerHTML = ""; secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === "forum") forumSel.appendChild(h("option", { value: m.name }, esc(m.name))); }); });
        if (saved.forumName) forumSel.value = saved.forumName;
      });
      grpSel.innerHTML = '<option value="">— كل الطلاب —</option>';
      if (ids.length === 1) MD.ws("core_group_get_course_groups", { courseid: ids[0] }).then(function(gs){ gs.forEach(function(g){ grpSel.appendChild(h("option", { value: g.id }, esc(g.name))); }); }).catch(function(){});
    }
    cbox.onchange = loadSecs; loadSecs();
    var withAns = h("label", { class: "check-row" }, '<input type="checkbox"' + (saved.withAns ? " checked" : "") + '><span>تضمين الإجابات</span>'); body.appendChild(withAns);
    /* إعدادات تسليم الواجب */
    var A = Object.assign({ online: 1, file: 1, maxfiles: 1, maxsize: 0, types: "", words: 0, drafts: 0 }, saved.assign || {});
    var ab = h("div", { class: "card", style: "padding:10px;margin:8px 0" }, '<b>طريقة تسليم الواجب</b>');
    var aOn = h("label", { class: "check-row" }, '<input type="checkbox"' + (A.online ? " checked" : "") + '><span>نص مباشر (يكتب الطالب إجابته)</span>');
    var aFi = h("label", { class: "check-row" }, '<input type="checkbox"' + (A.file ? " checked" : "") + '><span>رفع ملفات</span>');
    var aMf = h("input", { type: "number", min: "1", max: "20", value: A.maxfiles }), aTy = h("select"), aSz = h("select"), aWd = h("input", { type: "number", min: "0", value: A.words || "" }), aDr = h("label", { class: "check-row" }, '<input type="checkbox"' + (A.drafts ? " checked" : "") + '><span>يلزم الطالب الضغط على زر «تسليم» للاعتماد</span>');
    [["","كل الأنواع"],[".pdf","PDF فقط"],[".jpg,.jpeg,.png","صور فقط"],[".pdf,.jpg,.jpeg,.png","PDF وصور"],[".doc,.docx,.pdf","Word و PDF"]].forEach(function(x){ aTy.appendChild(h("option", { value: x[0] }, x[1])); }); aTy.value = A.types;
    [[0,"حد الموقع"],[1048576,"١ م.ب"],[2097152,"٢ م.ب"],[5242880,"٥ م.ب"],[10485760,"١٠ م.ب"],[20971520,"٢٠ م.ب"]].forEach(function(x){ aSz.appendChild(h("option", { value: x[0] }, x[1])); }); aSz.value = String(A.maxsize);
    [aOn, aFi].forEach(function(x){ ab.appendChild(x); });
    function arow(l, el){ var w = h("label", { class: "field" }, '<span>' + l + '</span>'); w.appendChild(el); ab.appendChild(w); }
    arow("عدد الملفات المسموح", aMf); arow("أنواع الملفات", aTy); arow("الحجم الأقصى للملف", aSz); arow("حد الكلمات للنص المباشر (فارغ = بلا حد)", aWd); ab.appendChild(aDr);
    body.appendChild(ab);
    /* المواعيد */
    var timing = h("div", { class: "card", style: "padding:10px;margin:8px 0" }, '<b>المواعيد</b>');
    var visSel = h("select"); [["now","يظهر للطلاب الآن"],["from","يظهر من موعد"],["hidden","مخفي"]].forEach(function(x){ visSel.appendChild(h("option", { value: x[0] }, x[1])); }); visSel.value = saved.vis || "now";
    var fromIn = h("input", { type: "datetime-local" }), openIn = h("input", { type: "datetime-local" }), dueIn = h("input", { type: "datetime-local" }), closeIn = h("input", { type: "datetime-local" });
    var tl = h("input", { type: "number", min: "0", value: saved.timelimit || "" }), att = h("select"); [["0","غير محدود"],["1","١"],["2","٢"],["3","٣"]].forEach(function(x){ att.appendChild(h("option", { value: x[0] }, x[1])); }); att.value = saved.attempts != null ? String(saved.attempts) : "1";
    var mg = h("input", { type: "number", min: "1", value: saved.maxgrade || 10 });
    function row(lab, el){ var w = h("label", { class: "field" }, '<span>' + lab + '</span>'); w.appendChild(el); timing.appendChild(w); return w; }
    row("الظهور", visSel); var rFrom = row("يظهر من", fromIn);
    var rOpen = row("يُفتح في", openIn), rDue = row("آخر موعد للتسليم", dueIn), rClose = row("يُغلق في", closeIn), rTl = row("مدة الاختبار بالدقائق (فارغ = بلا حد)", tl), rAtt = row("عدد المحاولات", att), rMg = row("الدرجة القصوى", mg);
    var sug = h("button", { class: "chip" }, "اقترح المواعيد"); timing.appendChild(sug); body.appendChild(timing);
    var fileIn = h("input", { type: "file" }), rFile = field("الملف" + (src.libItem ? " (من مكتبتي: " + esc(src.libItem.name) + ")" : ""), fileIn);
    var whenSel = h("select"); [["now","ارفع الآن"],["later","ارفع في موعد محدد (من هاتفي)"]].forEach(function(x){ whenSel.appendChild(h("option", { value: x[0] }, x[1])); });
    var atIn = h("input", { type: "datetime-local" });
    field("متى يُنفَّذ الرفع", whenSel); var rAt = field("موعد تنفيذ الرفع", atIn).parentNode;
    function sync(){
      var t = tSel.value;
      forumSel.parentNode.classList.toggle("hidden", t !== "forum");
      withAns.classList.toggle("hidden", ["page","label","forum"].indexOf(t) < 0 || !d);
      ab.classList.toggle("hidden", t !== "assign");
      rFrom.classList.toggle("hidden", visSel.value !== "from");
      [rOpen, rClose].forEach(function(x){ x.classList.toggle("hidden", ["assign","quiz"].indexOf(t) < 0); });
      [rDue, rMg].forEach(function(x){ x.classList.toggle("hidden", t !== "assign"); });
      [rTl, rAtt].forEach(function(x){ x.classList.toggle("hidden", t !== "quiz"); });
      rFile.parentNode.classList.toggle("hidden", !((t === "resource" && !src.libItem) || (t === "scorm" && !d)));
      rAt.classList.toggle("hidden", whenSel.value !== "later");
      timing.classList.toggle("hidden", t === "forum");
    }
    [tSel, visSel, whenSel].forEach(function(x){ x.onchange = sync; }); sync();
    sug.onclick = function(){
      var plan = L && L.cards.plan && L.cards.plan.data ? L.cards.plan.data.entries.map(function(e){ return e.day + ": " + e.title + (e.kind !== "lesson" ? " (" + e.kind + ")" : ""); }).join("\n") : "";
      var now = new Date(); busy(true, "يقترح الذكاء الاصطناعي المواعيد…");
      aiCall([{ text: "اليوم " + now.toLocaleDateString("ar", { weekday: "long" }) + " " + dtVal(now) + ". أيام الدوام من السبت إلى الخميس.\nالنشاط: " + (UP_TYPES.filter(function(x){ return x[0] === tSel.value; })[0] || [])[1] + " بعنوان «" + title.value + "» في «" + (secSel.selectedOptions[0] ? secSel.selectedOptions[0].textContent : "") + "»." + (plan ? "\nالخطة الأسبوعية:\n" + plan : "") +
        '\nاقترح مواعيد مناسبة للطلاب. أخرج JSON بالشكل: {"from":"YYYY-MM-DDTHH:MM أو null (موعد الظهور)","open":"... أو null","due":"... أو null","close":"... أو null","explain":"سبب قصير"}' }], { temp: 0.3 }).then(function(r){
        busy(false);
        var lines = [["from","يظهر من"],["open","يُفتح"],["due","آخر موعد"],["close","يُغلق"]].filter(function(x){ return r[x[0]]; }).map(function(x){ return x[1] + ": " + String(r[x[0]]).replace("T", " "); }).join("\n");
        approve("مواعيد مقترحة", esc(clean(r.explain) || "") + "\n\n" + esc(lines), function(){
          if (r.from){ visSel.value = "from"; fromIn.value = String(r.from).slice(0, 16); }
          if (r.open) openIn.value = String(r.open).slice(0, 16); if (r.due) dueIn.value = String(r.due).slice(0, 16); if (r.close) closeIn.value = String(r.close).slice(0, 16); sync();
        });
      }, function(e){ busy(false); alert(e.message); });
    };
    modal("رفع إلى الموديل" + (part ? ": " + part.h : def.t ? ": " + def.t : ""), body, [{ t: "تنفيذ", pri: true, fn: function(){
      var ids = chosen(); if (!ids.length){ toast("اختر شعبة واحدة على الأقل"); return false; }
      var t = tSel.value;
      if (!title.value.trim() && t !== "label"){ toast("اكتب العنوان"); return false; }
      var opt = secSel.selectedOptions[0], sName = opt ? opt.getAttribute("data-n") : "";
      var job = { type: t, title: title.value.trim(), courses: ids, section: +secSel.value || 0, sectionName: sName || null, group: grpSel.value || null, forumName: forumSel.value || null, cnames: {},
        visible: visSel.value === "hidden" ? 0 : 1, availFrom: visSel.value === "from" && fromIn.value ? new Date(fromIn.value).getTime() : null,
        open: openIn.value ? new Date(openIn.value).getTime() : null, due: dueIn.value ? new Date(dueIn.value).getTime() : null, close: closeIn.value ? new Date(closeIn.value).getTime() : null,
        timelimit: +tl.value || 0, attempts: +att.value, maxgrade: +mg.value || 10,
        assign: { online: aOn.querySelector("input").checked ? 1 : 0, file: aFi.querySelector("input").checked ? 1 : 0, maxfiles: +aMf.value || 1, maxsize: +aSz.value || 0, types: aTy.value, words: +aWd.value || 0, drafts: aDr.querySelector("input").checked ? 1 : 0 } };
      if (t === "assign" && !job.assign.online && !job.assign.file){ toast("اختر طريقة تسليم واحدة على الأقل"); return false; }
      cs.forEach(function(c){ if (ids.indexOf(c.id) > -1) job.cnames[c.id] = c.name; });
      var ans = withAns.querySelector("input").checked, pr = Promise.resolve();
      var Lx = L;
      if (part){ Lx = Object.assign({}, L, { cards: Object.assign({}, L.cards, { split: { data: { parts: [part] } } }) }); }
      if (t === "quiz"){ job.questions = part ? part.qs : cardQuestions(L, k); if (!job.questions || !job.questions.length){ toast("لا توجد أسئلة في هذه البطاقة"); return false; } }
      else if (t === "scorm" && d && !part){
        var blob = k === "cscorm" ? cscormZip(L, d, L.cards[k].opts || {}) : makeZip(packageFiles(d.lesson, L.cards[k].opts || {}));
        job.fileName = "scorm_" + safeFile(title.value) + ".zip"; job.fileMime = "application/zip"; pr = blobToB64(blob).then(function(b){ job.fileB64 = b; });
      } else if (src.libItem && (t === "resource" || t === "scorm")){
        job.fileName = src.libItem.name; job.fileMime = src.libItem.mime; pr = BIG.get("lib_" + src.libItem.id).then(function(x){ job.fileB64 = x && x.b64; });
      } else if (t === "scorm" || t === "resource"){
        var fl = fileIn.files[0]; if (!fl){ toast("اختر الملف"); return false; }
        job.fileName = fl.name; job.fileMime = fl.type; pr = blobToB64(fl).then(function(b){ job.fileB64 = b; });
      } else if (k === "poster" && d){
        var cv = drawPoster(L, d, (L.cards.poster.opts || {}).tpl || "sky", (L.cards.poster.opts || {}).size || "sq");
        job.fileName = "poster_" + uid() + ".png"; job.fileMime = "image/png"; job.fileB64 = cv.toDataURL("image/png").split(",")[1];
        job.html = '<p style="text-align:center"><img src="@@IMG@@" alt="' + esc(title.value) + '" style="max-width:100%;height:auto"></p>';
      }
      if (!job.html) job.html = d ? (t === "assign" ? moodleHTML(Lx, [k], false) : t === "quiz" ? "" : cardHTML(Lx, k, ans)) : (src.html || "");
      P[pk] = { type: t, section: job.section, sectionName: job.sectionName, vis: visSel.value, withAns: ans, timelimit: job.timelimit, attempts: job.attempts, maxgrade: job.maxgrade, forumName: job.forumName, assign: job.assign };
      P.courses = ids; PREF.set("up", P);
      pr.then(function(){
        if (whenSel.value === "later"){
          if (!atIn.value){ toast("حدّد موعد الرفع"); return; }
          job.at = new Date(atIn.value).getTime(); job.id = uid();
          BIG.set("job_" + job.id, job).then(function(){
            var q = mqueue(); q.push({ id: job.id, at: job.at, title: job.title, big: 1 }); DB.set("mqueue", q);
            if (window.MTA && MTA.scheduleReminder) MTA.scheduleReminder(job.id, String(job.at), "رفع مجدول إلى الموديل", job.title);
            toast("جُدول الرفع. سيصلك تنبيه في موعده.", 4000);
          });
        } else startUpload(job);
      });
    } }, { t: "إلغاء" }]);
  }, function(e){ busy(false); alert(e.message); });
};
/* الطابور المجدول يقرأ المهمة من المخزن الكبير */
runDueQueue = function(){
  var q = mqueue(), now = Date.now(), due = q.filter(function(j){ return j.at <= now; });
  if (!due.length || !MD.logged() || TASK.cur) return;
  DB.set("mqueue", q.filter(function(j){ return j.at > now; }));
  toast("يُنفَّذ الرفع المجدول الآن (" + arNum(due.length) + ")", 3000);
  var c = Promise.resolve();
  due.forEach(function(j){ c = c.then(function(){ return (j.big ? BIG.get("job_" + j.id) : Promise.resolve(j)).then(function(job){ if (job) return startUpload(job); }); }); });
};

/* ---------- الرئيسية للموديل: زر الاستكمال والتقارير ---------- */
(function(){
  var _m = SCREENS.moodle;
  SCREENS.moodle = function(){
    _m();
    if (!MD.logged()){
      var u = document.querySelector('#main input[dir="ltr"]');
      if (u){ u.onchange = function(){ u.value = MD.normUrl(u.value); }; if (/\/login|\/my|index\.php/.test(u.value)) u.value = MD.normUrl(u.value); }
      return;
    }
    var hd = $("main").querySelector(".card .tools");
    if (hd){
      hd.insertBefore(btn("أنواع التقارير", "pri", function(){ go("mreports"); }), hd.children[1]);
      hd.appendChild(btn("مكتبتي", "", function(){ go("library"); }));
      hd.appendChild(btn("سجل العمليات", "", function(){ go("ops"); }));
    }
    var lu = TASK.lastUnfinished();
    if (lu){ var a = h("div", { class: "alert" }, "عملية لم تكتمل: «" + esc(lu.title) + "»"); a.appendChild(btn("استكمل ما تبقى منها", "pri", function(){ TASK.resume(lu); })); a.appendChild(btn("تجاهل", "", function(){ TASK.dismiss(lu); a.remove(); })); $("main").insertBefore(a, $("main").children[1]); }
  };
})();
