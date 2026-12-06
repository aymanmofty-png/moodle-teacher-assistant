/* ===== الربط بالموديل: الدخول، المقررات، الرفع، التعديل، التقارير، التصحيح ===== */
var MD = (function(){
  var st = DB.get("moodle", null), web = false, sk = "", courses = null, contents = {};
  function save(){ DB.set("moodle", st); }
  function base(){ return st ? st.url.replace(/\/+$/, "") : ""; }
  function abs(p){ return /^https?:/.test(p) ? p : base() + (p[0] === "/" ? "" : "/") + p; }
  function flat(o, pre, out){
    out = out || [];
    if (o === null || o === undefined) return out;
    if (Array.isArray(o)) o.forEach(function(v, i){ flat(v, pre + "[" + i + "]", out); });
    else if (typeof o === "object") Object.keys(o).forEach(function(k){ flat(o[k], pre ? pre + "[" + k + "]" : k, out); });
    else out.push([pre, typeof o === "boolean" ? (o ? 1 : 0) : o]);
    return out;
  }
  function ws(fn, params, noRetry){
    if (!st || !st.token) return Promise.reject(new Error("سجّل الدخول إلى الموديل أولاً"));
    return NET.req({ method: "POST", noRetry: !!noRetry, headers: /autologin/.test(fn) ? { "User-Agent": "Mozilla/5.0 (Linux; Android 14) MoodleMobile 4.4" } : {}, url: base() + "/webservice/rest/server.php?moodlewsrestformat=json", form: [["wstoken", st.token], ["wsfunction", fn]].concat(flat(params || {}, "")) })
      .then(function(r){
        var j; try { j = JSON.parse(r.text); } catch(e){ throw new Error("ردّ غير مفهوم من الموديل (" + r.status + ")"); }
        if (j && j.exception){
          if (/invalidtoken|accessexception/.test(j.errorcode || "")) { if (j.errorcode === "invalidtoken"){ st.token = ""; save(); } }
          throw new Error((j.message || j.errorcode) + " [" + fn + "]");
        }
        return j;
      });
  }
  function getTokenAndInfo(url, user, pass){
    st = { url: url.replace(/\/+$/, ""), user: user };
    return NET.req({ method: "POST", url: base() + "/login/token.php", form: [["username", user], ["password", pass], ["service", "moodle_mobile_app"]] }).then(function(r){
      var j; try { j = JSON.parse(r.text); } catch(e){ throw new Error("تعذّر الوصول إلى الموديل. تأكد من الرابط والإنترنت."); }
      if (!j.token) throw new Error(j.error || "اسم المستخدم أو كلمة المرور غير صحيحة");
      st.token = j.token; st.privatetoken = j.privatetoken || "";
      return ws("core_webservice_get_site_info", {});
    }).then(function(i){ st.userid = i.userid; st.fullname = i.fullname; st.site = i.sitename; st.release = i.release; save(); });
  }
  function webLogin(user, pass){
    return NET.req({ url: base() + "/login/index.php" }).then(function(r){
      var lt = (/name="logintoken" value="([^"]*)"/.exec(r.text) || [])[1] || "";
      return NET.req({ method: "POST", url: base() + "/login/index.php", form: [["username", user], ["password", pass], ["logintoken", lt], ["anchor", ""]] });
    }).then(function(r){
      if (/\/login\/index\.php/.test(r.url) && /loginerrors|alert-danger|id="loginerrormessage"/.test(r.text)) throw new Error("لم ينجح الدخول إلى صفحات الموديل");
      grabSesskey(r.text); web = true;
    });
  }
  function grabSesskey(t){ var m = /"sesskey":"([^"]+)"/.exec(t || "") || /name="sesskey" value="([^"]+)"/.exec(t || ""); if (m) sk = m[1]; return sk; }
  function autoLogin(){
    if (!st.privatetoken) return Promise.reject(new Error("no-private"));
    return ws("tool_mobile_get_autologin_key", { privatetoken: st.privatetoken }).then(function(k){
      return NET.req({ url: k.autologinurl + "?userid=" + st.userid + "&key=" + encodeURIComponent(k.key) + "&urltogo=" + encodeURIComponent(base() + "/my/") });
    }).then(function(r){ if (/\/login\/index\.php/.test(r.url)) throw new Error("autologin"); grabSesskey(r.text); web = true; });
  }
  function askPassword(){
    return new Promise(function(res, rej){
      var b = h("div"), p = h("input", { type: "password", placeholder: "كلمة المرور", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:10px" });
      b.appendChild(h("p", { class: "mut" }, "انتهت جلسة صفحات الموديل. أدخل كلمة المرور لإكمال العملية (لا تُحفظ)."));
      b.appendChild(p);
      modal("الدخول إلى الموديل", b, [{ t: "دخول", pri: true, fn: function(){ var v = p.value; if (!v) return false; busy(true, "جارٍ الدخول…"); webLogin(st.user, v).then(function(){ busy(false); res(); }, function(e){ busy(false); rej(e); }); } }, { t: "إلغاء", fn: function(){ rej(new Error("أُلغي الدخول")); } }]);
      setTimeout(function(){ p.focus(); }, 200);
    });
  }
  function ensureWeb(){
    return NET.req({ url: base() + "/my/" }).then(function(r){
      if (!/\/login\/index\.php/.test(r.url)){ grabSesskey(r.text); web = true; return; }
      web = false;
      return autoLogin().catch(function(){ return (window.MD && MD.silentLogin ? MD.silentLogin().then(function(){ web = true; }) : Promise.reject()).catch(function(){ return askPassword(); }); });
    });
  }
  function page(path){ return ensureWeb().then(function(){ return NET.req({ url: abs(path) }); }).then(function(r){
    if (/\/login\/index\.php/.test(r.url)) { web = false; return ensureWeb().then(function(){ return NET.req({ url: abs(path) }); }); }
    return r; }).then(function(r){ grabSesskey(r.text); return r; }); }
  function harvest(r, pick){
    var doc = new DOMParser().parseFromString(r.text, "text/html"), forms = Array.prototype.slice.call(doc.forms), f = null;
    for (var i=0;i<forms.length;i++) if (pick(forms[i])){ f = forms[i]; break; }
    if (!f){ var em = doc.querySelector(".errorbox, .alert-danger, #notice"); throw new Error(em ? clean(em.textContent).slice(0, 300) : "لم أجد النموذج المطلوب في صفحة الموديل"); }
    var fields = [], labels = {};
    Array.prototype.forEach.call(f.elements, function(el){
      if (!el.name || el.disabled) return;
      var t = (el.type || "").toLowerCase();
      if (["submit","button","image","reset","file"].indexOf(t) > -1) return;
      if ((t === "checkbox" || t === "radio") && !el.checked) return;
      if (el.tagName === "SELECT"){
        if (el.multiple) Array.prototype.forEach.call(el.options, function(o){ if (o.selected) fields.push([el.name, o.value]); });
        else { var o = el.options[el.selectedIndex] || el.options[0]; if (o) fields.push([el.name, o.value]); }
        return;
      }
      fields.push([el.name, el.value]);
    });
    Array.prototype.forEach.call(doc.querySelectorAll("label[for]"), function(l){ var el = doc.getElementById(l.getAttribute("for")); if (el && el.name) labels[el.name.replace(/\[(day|month|year|hour|minute|enabled|number|timeunit)\]$/, "")] = clean(l.textContent); });
    return { action: new URL(f.getAttribute("action") || r.url, r.url).href, fields: fields, doc: doc, form: f, labels: labels, url: r.url };
  }
  function setF(F, name, val){ F.fields = F.fields.filter(function(p){ return p[0] !== name; }); if (val !== null && val !== undefined) F.fields.push([name, String(val)]); }
  function getF(F, name){ for (var i=F.fields.length-1;i>=0;i--) if (F.fields[i][0] === name) return F.fields[i][1]; return null; }
  function setDate(F, name, d){
    if (!d){ setF(F, name + "[enabled]", null); return; }
    d = new Date(d); var mi = Math.round(d.getMinutes() / 5) * 5; if (mi === 60){ d.setHours(d.getHours() + 1); mi = 0; }
    setF(F, name + "[enabled]", 1); setF(F, name + "[day]", d.getDate()); setF(F, name + "[month]", d.getMonth() + 1); setF(F, name + "[year]", d.getFullYear()); setF(F, name + "[hour]", d.getHours()); setF(F, name + "[minute]", mi);
  }
  function getDate(F, name){
    if (getF(F, name + "[year]") === null) return undefined;
    if (getF(F, name + "[enabled]") === null && F.doc.querySelector('[name="' + name + '[enabled]"]')) return null;
    return new Date(+getF(F, name + "[year]"), +getF(F, name + "[month]") - 1, +getF(F, name + "[day]"), +(getF(F, name + "[hour]") || 0), +(getF(F, name + "[minute]") || 0));
  }
  function submit(F, btnName){
    var pairs = F.fields.slice(); if (btnName){ var b = F.form.querySelector('[name="' + btnName + '"]'); pairs.push([btnName, b ? (b.value || "1") : "1"]); }
    return NET.req({ method: "POST", url: F.action, form: pairs, noRetry: true }).then(function(r){
      var doc = new DOMParser().parseFromString(r.text, "text/html");
      var errs = Array.prototype.map.call(doc.querySelectorAll(".invalid-feedback, .form-control-feedback, span.error"), function(e){ return clean(e.textContent); }).filter(Boolean);
      if (errs.length && F.form.id && doc.getElementById(F.form.id)) throw new Error("رفض الموديل الحفظ: " + errs.slice(0, 3).join(" | "));
      var ex = doc.querySelector(".errorbox .errormessage, .alert-danger");
      if (ex && /error|خطأ/i.test(r.text.slice(0, 20000)) && !errs.length && /errorbox/.test(r.text)) throw new Error(clean(ex.textContent).slice(0, 300));
      return r;
    });
  }
  function upload(blob, name){
    return blobToB64(blob).then(function(b64){
      return NET.req({ method: "POST", url: base() + "/webservice/upload.php", multipart: [{ name: "token", value: st.token }, { name: "filearea", value: "draft" }, { name: "itemid", value: "0" }, { name: "file_1", filename: name, mime: blob.type || "application/octet-stream", b64: b64 }] });
    }).then(function(r){ var j = JSON.parse(r.text); if (!Array.isArray(j) || !j[0] || !j[0].itemid) throw new Error("تعذّر رفع الملف: " + ((j && (j.error || j.message)) || r.text.slice(0, 200))); return j[0].itemid; });
  }
  function ajax(method, args){
    return ensureWeb().then(function(){
      return NET.req({ method: "POST", url: base() + "/lib/ajax/service.php?sesskey=" + sk + "&info=" + method, json: [{ index: 0, methodname: method, args: args }] });
    }).then(function(r){ var j = JSON.parse(r.text); if (!j[0] || j[0].error) throw new Error((j[0] && j[0].exception && j[0].exception.message) || "رفض الموديل العملية"); return j[0].data; });
  }
  function myCourses(force){
    if (courses && !force) return Promise.resolve(courses);
    return ws("core_enrol_get_users_courses", { userid: st.userid }).then(function(c){ courses = c.map(function(x){ return { id: x.id, name: x.fullname, short: x.shortname }; }); return courses; });
  }
  function getContents(cid, force){
    if (contents[cid] && !force) return Promise.resolve(contents[cid]);
    return ws("core_course_get_contents", { courseid: cid }).then(function(s){ contents[cid] = s; return s; });
  }
  function findCm(cid, name, modname, section){
    return getContents(cid, true).then(function(secs){ var best = null;
      secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === modname && m.name === name && (section == null || s.section == section) && (!best || m.id > best.id)) best = m; }); });
      return best; });
  }
  return {
    st: function(){ return st; }, logged: function(){ return !!(st && st.token); }, base: base, ws: ws, ajax: ajax, page: page, harvest: harvest, setF: setF, getF: getF, setDate: setDate, getDate: getDate, submit: submit, upload: upload,
    login: function(url, user, pass){ return getTokenAndInfo(url, user, pass).then(function(){ return webLogin(user, pass).catch(function(){}); }); },
    logout: function(){ st = null; DB.set("moodle", null); courses = null; contents = {}; web = false; },
    courses: myCourses, contents: getContents, findCm: findCm, sesskey: function(){ return sk; }, ensureWeb: ensureWeb,
    flat: function(params){ return flat(params || {}, ""); },
    clearCache: function(){ contents = {}; courses = null; }
  };
})();

/* ---------- إنشاء الأنشطة ---------- */
function availJson(o){
  var c = [], showc = [];
  if (o.availFrom){ c.push({ type: "date", d: ">=", t: Math.floor(new Date(o.availFrom).getTime() / 1000) }); showc.push(false); }
  if (o.group){ c.push({ type: "group", id: +o.group }); showc.push(false); }
  return c.length ? JSON.stringify({ op: "&", c: c, showc: showc }) : null;
}
function mdAddModule(cid, section, modname, o){
  var qf = "_qf__mod_" + modname + "_mod_form";
  return MD.page("/course/modedit.php?add=" + modname + "&type=&course=" + cid + "&section=" + section + "&return=0&sr=0").then(function(r){
    var F = MD.harvest(r, function(f){ return !!f.querySelector('input[name="' + qf + '"]'); });
    if (o.name != null) MD.setF(F, "name", o.name);
    if (o.intro != null){ MD.setF(F, "introeditor[text]", o.intro); MD.setF(F, "introeditor[format]", 1); if (o.introItem) MD.setF(F, "introeditor[itemid]", o.introItem); }
    Object.keys(o.set || {}).forEach(function(k){ MD.setF(F, k, o.set[k]); });
    Object.keys(o.dates || {}).forEach(function(k){ MD.setDate(F, k, o.dates[k]); });
    if (o.visible != null) MD.setF(F, "visible", o.visible);
    var av = availJson(o); if (av) MD.setF(F, "availabilityconditionsjson", av);
    return MD.submit(F, "submitbutton2");
  });
}
function mdQuizCategory(cmid){
  return MD.page("/mod/quiz/edit.php?cmid=" + cmid).then(function(r){
    var m = /question\.php\?[^"'<>]*?category=(\d+)/.exec(r.text) || /[?&;]category=(\d+)/.exec(r.text) || /name="category" value="(\d+)/.exec(r.text);
    if (!m) throw new Error("لم أجد بنك أسئلة الاختبار");
    return m[1];
  });
}
function mdAddQuestion(cid, cmid, cat, q, i){
  var type = q.type === "tf" ? "truefalse" : q.type === "open" ? "essay" : "multichoice";
  var ret = "/mod/quiz/edit.php?cmid=" + cmid + "&addonpage=0";
  var url = "/question/bank/editquestion/question.php?courseid=" + cid + "&cmid=" + cmid + "&category=" + cat + "&qtype=" + type + "&returnurl=" + encodeURIComponent(ret) + "&appendqnumstring=addquestion";
  return MD.page(url).then(function(r){
    var F = MD.harvest(r, function(f){ return !!f.querySelector('input[name="_qf__qtype_' + type + '_edit_form"]'); });
    var qtext = "<p>" + esc(q.q).replace(/\n/g, "<br>") + "</p>";
    MD.setF(F, "name", (arNum(i+1) + " " + q.q).slice(0, 60));
    MD.setF(F, "questiontext[text]", qtext); MD.setF(F, "questiontext[format]", 1);
    if (q.e) MD.setF(F, "generalfeedback[text]", "<p>" + esc(q.e) + "</p>");
    if (type === "multichoice"){
      var sel = F.doc.querySelector('select[name="fraction[0]"]'), one = "1.0", zero = "0.0";
      if (sel){ Array.prototype.forEach.call(sel.options, function(o){ if (Math.abs(parseFloat(o.value) - 1) < 1e-6) one = o.value; if (Math.abs(parseFloat(o.value)) < 1e-9) zero = o.value; }); }
      MD.setF(F, "single", 1);
      for (var k=0;k<10;k++){
        if (MD.getF(F, "answer[" + k + "][text]") === null && k >= q.o.length) continue;
        MD.setF(F, "answer[" + k + "][text]", k < q.o.length ? "<p>" + esc(q.o[k]) + "</p>" : "");
        MD.setF(F, "answer[" + k + "][format]", 1);
        MD.setF(F, "fraction[" + k + "]", k === q.a ? one : zero);
      }
      if (q.o.length > 5) MD.setF(F, "noanswers", q.o.length);
    } else if (type === "truefalse"){
      MD.setF(F, "correctanswer", q.a ? 1 : 0);
    } else {
      if (q.ans) MD.setF(F, "graderinfo[text]", "<p>" + esc(q.ans) + "</p>");
    }
    return MD.submit(F, "submitbutton");
  }).then(function(r){ if (!/mod\/quiz\/edit\.php/.test(r.url)) throw new Error("لم يُحفظ السؤال " + arNum(i+1)); });
}

/* ---------- محتوى البطاقات للرفع ---------- */
var UP_TYPES = [["page","صفحة"],["label","نص داخل الأسبوع"],["forum","موضوع جديد في المنتدى"],["assign","واجب"],["quiz","اختبار"],["scorm","حزمة سكورم"],["resource","ملف من الهاتف"]];
var UP_DEFAULT = { full: "page", split: "page", goals: "page", summary: "page", solutions: "page", discussion: "forum", homework: "assign", prereq: "quiz", test: "quiz", plan: "label", scorm: "scorm", cscorm: "scorm", poster: "label" };
function cardQuestions(L, k){
  var st = L && L.cards[k], d = st && st.data; if (!d) return [];
  if (d.questions) return d.questions;
  if (d.entries){ var q = []; d.entries.forEach(function(e){ q = q.concat(e.qs); }); return q; }
  if (d.parts){ var q2 = []; d.parts.forEach(function(p){ q2 = q2.concat(p.qs); }); return q2; }
  if (d.lesson) return d.lesson.bank.map(function(b){ return { type: "mc", q: b.q, o: b.o, a: b.a, e: b.e }; });
  if (d.items) return d.items.map(function(x){ return { type: "open", q: x.q, ans: x.a }; });
  return [];
}
function cardHTML(L, k, withAns){
  var d = L.cards[k] && L.cards[k].data; if (!d) return "";
  if (d.entries) return planHTML(L, d, PREF.get("planFmt", "cards"), true);
  return moodleHTML(L, [k], withAns);
}
function cscormZip(L, data, o){
  var title = data.title + " – " + (L.meta.lesson || L.name), key = "C_" + uid();
  var files = { "index.html": cscormWrap(data.html, o.pass, title) };
  files["imsmanifest.xml"] = '<?xml version="1.0" encoding="UTF-8"?>\n<manifest identifier="LessonCards_' + key + '" version="1.0" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"><metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata><organizations default="ORG1"><organization identifier="ORG1"><title>' + esc(title) + '</title><item identifier="ITEM1" identifierref="RES1" isvisible="true"><title>' + esc(title) + '</title><adlcp:masteryscore>' + (+o.pass || 60) + '</adlcp:masteryscore></item></organization></organizations><resources><resource identifier="RES1" type="webcontent" adlcp:scormtype="sco" href="index.html"><file href="index.html"/></resource></resources></manifest>\n';
  return makeZip(files);
}

/* ---------- تنفيذ مهمة رفع (تُحفظ في الطابور إن كانت مجدولة) ---------- */
function runUpload(job, lg){
  lg = lg || logBox("الرفع إلى الموديل");
  var fileP = job.fileB64 ? Promise.resolve(b64Blob(job.fileB64, job.fileMime || "application/octet-stream")) : Promise.resolve(null);
  return fileP.then(function(fileBlob){
    var chain = Promise.resolve(), okAll = true;
    job.courses.forEach(function(cid){
      chain = chain.then(function(){
        var cname = (job.cnames && job.cnames[cid]) || ("المقرر " + cid);
        lg.add("… " + cname + ": " + job.title);
        var o = { name: job.title, visible: job.visible, availFrom: job.availFrom, group: job.courses.length === 1 ? job.group : null, dates: {} };
        var p;
        if (job.type === "forum"){
          p = MD.contents(cid).then(function(secs){
            var fid = null, first = null;
            secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname !== "forum") return; if (!first && !/news|إعلانات|الأخبار/i.test(m.name)) first = m; if (job.forumName && m.name === job.forumName) fid = m.instance; }); });
            if (!fid && first) fid = first.instance;
            if (!fid) throw new Error("لا يوجد منتدى نقاش في هذا المقرر");
            var prm = { forumid: fid, subject: job.title, message: job.html };
            if (job.courses.length === 1 && job.group) prm.groupid = +job.group;
            return MD.ws("mod_forum_add_discussion", prm);
          });
        } else if (job.type === "label"){
          var lp = fileBlob ? MD.upload(fileBlob, job.fileName) : Promise.resolve(null);
          p = lp.then(function(item){ o.intro = item ? job.html.replace("@@IMG@@", "@@PLUGINFILE@@/" + encodeURIComponent(job.fileName)) : job.html; if (item) o.introItem = item; o.name = null; return mdAddModule(cid, job.section, "label", o); });
        } else if (job.type === "page"){
          o.intro = ""; o.set = { "page[text]": job.html, "page[format]": 1 };
          p = mdAddModule(cid, job.section, "page", o);
        } else if (job.type === "assign"){
          o.intro = job.html; o.set = { "assignsubmission_onlinetext_enabled": 1, "assignsubmission_file_enabled": 1 };
          if (job.maxgrade) o.set["grade[modgrade_point]"] = job.maxgrade;
          o.dates = { allowsubmissionsfromdate: job.open || null, duedate: job.due || null, cutoffdate: job.close || null, gradingduedate: null };
          p = mdAddModule(cid, job.section, "assign", o);
        } else if (job.type === "quiz"){
          o.intro = job.html || ""; o.dates = { timeopen: job.open || null, timeclose: job.close || null }; o.set = {};
          if (job.timelimit){ o.set["timelimit[enabled]"] = 1; o.set["timelimit[number]"] = job.timelimit; o.set["timelimit[timeunit]"] = 60; }
          if (job.attempts != null) o.set["attempts"] = job.attempts;
          p = mdAddModule(cid, job.section, "quiz", o).then(function(){ return MD.findCm(cid, job.title, "quiz", job.section); }).then(function(cm){
            if (!cm) throw new Error("أُنشئ الاختبار لكن لم أجده لإضافة الأسئلة");
            return mdQuizCategory(cm.id).then(function(cat){
              var c2 = Promise.resolve();
              job.questions.forEach(function(q, i){ c2 = c2.then(function(){ return mdAddQuestion(cid, cm.id, cat, q, i).then(function(){ lg.add("   سؤال " + arNum(i+1) + " ✓", true); }); }); });
              return c2;
            });
          });
        } else if (job.type === "scorm" || job.type === "resource"){
          if (!fileBlob) p = Promise.reject(new Error("لا يوجد ملف"));
          else p = MD.upload(fileBlob, job.fileName).then(function(item){
            o.intro = job.html || "";
            o.set = job.type === "scorm" ? { packagefile: item, scormtype: "local" } : { files: item };
            return mdAddModule(cid, job.section, job.type, o);
          });
        } else p = Promise.reject(new Error("نوع غير معروف"));
        return p.then(function(){ lg.add("✓ تم في " + cname, true); }, function(e){ okAll = false; lg.add("✗ " + cname + ": " + e.message, false); });
      });
    });
    return chain.then(function(){ lg.add(okAll ? "انتهى الرفع بنجاح." : "انتهى مع أخطاء، راجعها أعلاه.", okAll); MD.clearCache(); return okAll; });
  });
}

/* ---------- الطابور المجدول ---------- */
function mqueue(){ return DB.get("mqueue", []); }
function runDueQueue(){
  var q = mqueue(), now = Date.now(), due = q.filter(function(j){ return j.at <= now; });
  if (!due.length || !MD.logged()) return;
  DB.set("mqueue", q.filter(function(j){ return j.at > now; }));
  toast("يُنفَّذ الرفع المجدول الآن (" + arNum(due.length) + ")", 3000);
  var lg = logBox("الرفع المجدول"), c = Promise.resolve();
  due.forEach(function(j){ c = c.then(function(){ return runUpload(j, lg); }); });
}
setInterval(runDueQueue, 60000); setTimeout(runDueQueue, 4000);

/* ---------- نافذة الرفع ---------- */
function dtVal(d){ if (!d) return ""; d = new Date(d); var p = function(x){ return (x < 10 ? "0" : "") + x; }; return d.getFullYear() + "-" + p(d.getMonth()+1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()); }
function openUpload(src){
  if (!MD.logged()){ toast("سجّل الدخول إلى الموديل أولاً"); go("moodle"); return; }
  var L = src.lessonId ? lessonById(src.lessonId) : null, k = src.k, d = L && L.cards[k] && L.cards[k].data, def = cardDef(k || "") || {};
  busy(true, "جارٍ جلب مقرراتك…");
  MD.courses().then(function(cs){
    busy(false);
    var body = h("div"), P = PREF.get("up", {}), saved = P[k || "_"] || {};
    var f = { type: src.type || saved.type || UP_DEFAULT[k] || "page" };
    function field(label, el){ var w = h("label", { class: "field" }, '<span>' + label + '</span>'); w.appendChild(el); body.appendChild(w); return el; }
    var tSel = h("select"); UP_TYPES.forEach(function(t){ tSel.appendChild(h("option", { value: t[0] }, t[1])); }); tSel.value = f.type;
    field("مكان الرفع (نوع النشاط)", tSel);
    var title = h("input", { value: saved.titleTpl ? saved.titleTpl.replace("{الدرس}", L ? (L.meta.lesson || L.name) : "") : (def.t ? def.t + (L ? " – " + (L.meta.lesson || L.name) : "") : "") });
    field("العنوان", title);
    var cbox = h("div"), selC = src.courseid ? [src.courseid] : (P.courses || []).filter(function(id){ return cs.some(function(c){ return c.id === id; }); });
    if (!selC.length && cs.length) selC = [cs[0].id];
    cs.forEach(function(c){ var r = h("label", { class: "check-row" }, '<input type="checkbox" value="' + c.id + '"' + (selC.indexOf(c.id) > -1 ? " checked" : "") + '><span>' + esc(c.name) + '</span>'); cbox.appendChild(r); });
    var cw = h("div", { class: "field" }, '<span>الشعب (المقررات)</span>'); cw.appendChild(cbox);
    var allB = h("button", { class: "chip" }, "كل الشعب"); allB.onclick = function(){ cbox.querySelectorAll("input").forEach(function(x){ x.checked = true; }); loadSecs(); };
    cw.appendChild(allB); body.appendChild(cw);
    var secSel = field("الأسبوع", h("select")), grpSel = field("مجموعة (اختياري، لشعبة واحدة)", h("select")), forumSel = field("المنتدى", h("select"));
    function chosen(){ return Array.prototype.filter.call(cbox.querySelectorAll("input"), function(x){ return x.checked; }).map(function(x){ return +x.value; }); }
    function loadSecs(){
      var ids = chosen(); if (!ids.length) return;
      MD.contents(ids[0]).then(function(secs){
        var cur = src.section != null ? src.section : (saved.section != null ? saved.section : 1);
        secSel.innerHTML = ""; secs.forEach(function(s){ secSel.appendChild(h("option", { value: s.section }, esc(s.name || ("الأسبوع " + s.section)))); }); secSel.value = String(cur);
        forumSel.innerHTML = ""; secs.forEach(function(s){ (s.modules || []).forEach(function(m){ if (m.modname === "forum") forumSel.appendChild(h("option", { value: m.name }, esc(m.name))); }); });
        if (saved.forumName) forumSel.value = saved.forumName;
      });
      grpSel.innerHTML = '<option value="">— كل الطلاب —</option>';
      if (ids.length === 1) MD.ws("core_group_get_course_groups", { courseid: ids[0] }).then(function(gs){ gs.forEach(function(g){ grpSel.appendChild(h("option", { value: g.id }, esc(g.name))); }); }).catch(function(){});
    }
    cbox.onchange = loadSecs; loadSecs();
    var withAns = h("label", { class: "check-row" }, '<input type="checkbox"' + (saved.withAns ? " checked" : "") + '><span>تضمين الإجابات</span>'); body.appendChild(withAns);
    var timing = h("div", { class: "card", style: "padding:10px;margin:8px 0" }, '<b>المواعيد</b>');
    var visSel = h("select"); [["now","يظهر للطلاب الآن"],["from","يظهر من موعد"],["hidden","مخفي"]].forEach(function(x){ visSel.appendChild(h("option", { value: x[0] }, x[1])); }); visSel.value = saved.vis || "now";
    var fromIn = h("input", { type: "datetime-local" }), openIn = h("input", { type: "datetime-local" }), dueIn = h("input", { type: "datetime-local" }), closeIn = h("input", { type: "datetime-local" });
    var tl = h("input", { type: "number", min: "0", value: saved.timelimit || "" }), att = h("select"); [["0","غير محدود"],["1","١"],["2","٢"],["3","٣"]].forEach(function(x){ att.appendChild(h("option", { value: x[0] }, x[1])); }); att.value = saved.attempts != null ? String(saved.attempts) : "1";
    var mg = h("input", { type: "number", min: "1", value: saved.maxgrade || 10 });
    function row(lab, el, cls){ var w = h("label", { class: "field " + (cls || "") }, '<span>' + lab + '</span>'); w.appendChild(el); timing.appendChild(w); return w; }
    row("الظهور", visSel); var rFrom = row("يظهر من", fromIn);
    var rOpen = row("يُفتح في", openIn), rDue = row("آخر موعد للتسليم", dueIn), rClose = row("يُغلق في", closeIn), rTl = row("مدة الاختبار بالدقائق (فارغ = بلا حد)", tl), rAtt = row("عدد المحاولات", att), rMg = row("الدرجة القصوى", mg);
    var sug = h("button", { class: "chip" }, "اقترح المواعيد"); timing.appendChild(sug);
    body.appendChild(timing);
    var fileIn = h("input", { type: "file" }), rFile = field("الملف", fileIn);
    var whenSel = h("select"); [["now","ارفع الآن"],["later","ارفع في موعد محدد (من هاتفي)"]].forEach(function(x){ whenSel.appendChild(h("option", { value: x[0] }, x[1])); });
    var atIn = h("input", { type: "datetime-local" });
    field("متى يُنفَّذ الرفع", whenSel); var rAt = field("موعد تنفيذ الرفع", atIn).parentNode;
    function sync(){
      var t = tSel.value;
      forumSel.parentNode.classList.toggle("hidden", t !== "forum");
      withAns.classList.toggle("hidden", ["page","label","forum"].indexOf(t) < 0 || !d);
      rFrom.classList.toggle("hidden", visSel.value !== "from");
      [rOpen, rClose].forEach(function(x){ x.classList.toggle("hidden", ["assign","quiz"].indexOf(t) < 0); });
      [rDue, rMg].forEach(function(x){ x.classList.toggle("hidden", t !== "assign"); });
      [rTl, rAtt].forEach(function(x){ x.classList.toggle("hidden", t !== "quiz"); });
      rFile.parentNode.classList.toggle("hidden", !(t === "resource" || (t === "scorm" && !d)));
      rAt.classList.toggle("hidden", whenSel.value !== "later");
      timing.classList.toggle("hidden", t === "forum");
    }
    [tSel, visSel, whenSel].forEach(function(x){ x.onchange = sync; }); sync();
    sug.onclick = function(){
      var plan = L && L.cards.plan && L.cards.plan.data ? L.cards.plan.data.entries.map(function(e){ return e.day + ": " + e.title + (e.kind !== "lesson" ? " (" + e.kind + ")" : ""); }).join("\n") : "";
      var now = new Date();
      busy(true, "يقترح الذكاء الاصطناعي المواعيد…");
      aiCall([{ text: "اليوم " + now.toLocaleDateString("ar", { weekday: "long" }) + " " + dtVal(now) + ". أيام الدوام من السبت إلى الخميس.\nالنشاط: " + (UP_TYPES.filter(function(x){ return x[0] === tSel.value; })[0] || [])[1] + " بعنوان «" + title.value + "»." + (plan ? "\nالخطة الأسبوعية:\n" + plan : "") +
        '\nاقترح مواعيد مناسبة للطلاب. أخرج JSON بالشكل: {"from":"YYYY-MM-DDTHH:MM أو null (موعد الظهور)","open":"... أو null","due":"... أو null","close":"... أو null","explain":"سبب قصير"}' }], { temp: 0.3 }).then(function(r){
        busy(false);
        var lines = [["from","يظهر من"],["open","يُفتح"],["due","آخر موعد"],["close","يُغلق"]].filter(function(x){ return r[x[0]]; }).map(function(x){ return x[1] + ": " + String(r[x[0]]).replace("T", " "); }).join("\n");
        approve("مواعيد مقترحة", esc(clean(r.explain) || "") + "\n\n" + esc(lines), function(){
          if (r.from){ visSel.value = "from"; fromIn.value = String(r.from).slice(0, 16); }
          if (r.open) openIn.value = String(r.open).slice(0, 16); if (r.due) dueIn.value = String(r.due).slice(0, 16); if (r.close) closeIn.value = String(r.close).slice(0, 16); sync();
        });
      }, function(e){ busy(false); alert(e.message); });
    };
    modal("رفع إلى الموديل" + (def.t ? ": " + def.t : ""), body, [{ t: "تنفيذ", pri: true, fn: function(){
      var ids = chosen(); if (!ids.length){ toast("اختر شعبة واحدة على الأقل"); return false; }
      if (!title.value.trim() && tSel.value !== "label"){ toast("اكتب العنوان"); return false; }
      var t = tSel.value, job = { type: t, title: title.value.trim(), courses: ids, section: +secSel.value || 0, group: grpSel.value || null, forumName: forumSel.value || null,
        cnames: {}, visible: visSel.value === "hidden" ? 0 : 1, availFrom: visSel.value === "from" && fromIn.value ? new Date(fromIn.value).getTime() : null,
        open: openIn.value ? new Date(openIn.value).getTime() : null, due: dueIn.value ? new Date(dueIn.value).getTime() : null, close: closeIn.value ? new Date(closeIn.value).getTime() : null,
        timelimit: +tl.value || 0, attempts: +att.value, maxgrade: +mg.value || 10 };
      cs.forEach(function(c){ if (ids.indexOf(c.id) > -1) job.cnames[c.id] = c.name; });
      var ans = withAns.querySelector("input").checked;
      var pr = Promise.resolve();
      if (t === "quiz"){ job.questions = cardQuestions(L, k); if (!job.questions.length){ toast("لا توجد أسئلة في هذه البطاقة"); return false; } }
      else if (t === "scorm" && d){
        var blob = k === "cscorm" ? cscormZip(L, d, L.cards[k].opts || {}) : makeZip(packageFiles(d.lesson, L.cards[k].opts || {}));
        job.fileName = "scorm_" + safeFile(title.value) + ".zip"; job.fileMime = "application/zip";
        pr = blobToB64(blob).then(function(b){ job.fileB64 = b; });
      } else if (t === "scorm" || t === "resource"){
        var fl = fileIn.files[0]; if (!fl){ toast("اختر الملف"); return false; }
        job.fileName = fl.name; job.fileMime = fl.type; pr = blobToB64(fl).then(function(b){ job.fileB64 = b; });
      } else if (k === "poster" && d){
        var cv = drawPoster(L, d, (L.cards.poster.opts || {}).tpl || "sky", (L.cards.poster.opts || {}).size || "sq");
        job.fileName = "poster_" + uid() + ".png"; job.fileMime = "image/png"; job.fileB64 = cv.toDataURL("image/png").split(",")[1];
        job.html = '<p style="text-align:center"><img src="@@IMG@@" alt="' + esc(title.value) + '" style="max-width:100%;height:auto"></p>';
      }
      if (!job.html) job.html = d ? (t === "assign" ? moodleHTML(L, [k], false) : t === "quiz" ? "" : cardHTML(L, k, ans)) : (src.html || "");
      P[k || "_"] = { type: t, section: job.section, vis: visSel.value, withAns: ans, timelimit: job.timelimit, attempts: job.attempts, maxgrade: job.maxgrade, forumName: job.forumName };
      P.courses = ids; PREF.set("up", P);
      pr.then(function(){
        if (whenSel.value === "later"){
          if (!atIn.value){ toast("حدّد موعد الرفع"); return; }
          job.at = new Date(atIn.value).getTime(); job.id = uid();
          var q = mqueue(); q.push(job); DB.set("mqueue", q);
          if (window.MTA && MTA.scheduleReminder) MTA.scheduleReminder(job.id, String(job.at), "رفع مجدول إلى الموديل", job.title);
          toast("جُدول الرفع. افتح التطبيق عند الموعد إن لم يكن مفتوحاً، وسيصلك تنبيه.", 4500);
        } else runUpload(job);
      });
    } }, { t: "إلغاء" }]);
  }, function(e){ busy(false); alert(e.message); });
}

/* ---------- شاشات الموديل ---------- */
SCREENS.moodle = function(){
  $("ttl").textContent = "الموديل";
  var m = $("main"); m.innerHTML = "";
  if (!MD.logged()){
    var c = h("div", { class: "card" }, '<h2>الدخول إلى الموديل</h2><p class="mut">يُدخل اسم المستخدم وكلمة المرور هنا فقط، ويحفظ التطبيق مفتاح دخول لا كلمة السر.</p>');
    var u = h("input", { dir: "ltr", value: PREF.get("mUrl", "https://moodle.unrwa.org/moodle") }), un = h("input", { dir: "ltr", value: PREF.get("mUser", "") }), pw = h("input", { type: "password", dir: "ltr" });
    [["رابط الموديل", u], ["اسم المستخدم", un], ["كلمة المرور", pw]].forEach(function(x){ var w = h("label", { class: "field" }, '<span>' + x[0] + '</span>'); w.appendChild(x[1]); c.appendChild(w); });
    var b = h("button", { class: "btn pri wide" }, "دخول"); c.appendChild(b); m.appendChild(c);
    b.onclick = function(){
      if (!un.value.trim() || !pw.value){ toast("اكتب اسم المستخدم وكلمة المرور"); return; }
      PREF.set("mUrl", u.value.trim()); PREF.set("mUser", un.value.trim());
      busy(true, "جارٍ الدخول إلى الموديل…");
      MD.login(u.value.trim(), un.value.trim(), pw.value).then(function(){ busy(false); pw.value = ""; toast("أهلاً " + MD.st().fullname); SCREENS.moodle(); }, function(e){ busy(false); alert(e.message); });
    };
    return;
  }
  var s = MD.st();
  var hd = h("div", { class: "card" }, '<b>' + esc(s.fullname) + '</b><div class="mut">' + esc(s.site || s.url) + '</div>');
  var t = h("div", { class: "tools" });
  t.appendChild(btn("تقرير الاختبارات والمشاركة", "pri", function(){ go("mreport"); }));
  t.appendChild(btn("تحديث", "", function(){ MD.clearCache(); SCREENS.moodle(); }));
  t.appendChild(btn("الرفع المجدول (" + arNum(mqueue().length) + ")", "", function(){ showQueue(); }));
  t.appendChild(btn("تسجيل الخروج", "", function(){ if (confirm("تسجيل الخروج من الموديل؟")){ MD.logout(); SCREENS.moodle(); } }));
  hd.appendChild(t); m.appendChild(hd);
  var lc = h("div", { class: "card" }, '<h2>مقرراتي وشعبي</h2><p class="mut">جارٍ التحميل…</p>'); m.appendChild(lc);
  var drawC = function(cs){
    lc.innerHTML = '<h2>مقرراتي وشعبي</h2>';
    cs.forEach(function(c){ var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(c.name) + '</b><span class="mut">' + esc(c.short) + '</span></div>'); it.appendChild(btn("فتح", "pri", function(){ go("mcourse", c.id); })); lc.appendChild(it); });
    if (!cs.length) lc.appendChild(h("p", { class: "mut" }, "لا توجد مقررات."));
  };
  var tok0 = CUR;
  MD.courses().then(function(cs){ drawC(cs); if (Date.now() - ((window.MCACHE && MCACHE.courses && MCACHE.courses.t) || 0) > 3 * 3600000) MD.courses(true).then(function(c2){ if (CUR === tok0 && document.body.contains(lc)) drawC(c2); }, function(){}); }, function(e){ lc.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
function showQueue(){
  var q = mqueue(), b = h("div");
  if (!q.length) b.appendChild(h("p", { class: "mut" }, "لا يوجد رفع مجدول."));
  q.forEach(function(j){ var r = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(j.title) + '</b><span class="mut">' + esc(new Date(j.at).toLocaleString("ar")) + '</span></div>');
    r.appendChild(btn("حذف", "", function(){ DB.set("mqueue", mqueue().filter(function(x){ return x.id !== j.id; })); r.remove(); })); b.appendChild(r); });
  modal("الرفع المجدول", b);
}
var MODNAME = { assign: "واجب", quiz: "اختبار", forum: "منتدى", page: "صفحة", label: "نص", resource: "ملف", scorm: "سكورم", url: "رابط", folder: "مجلد", h5pactivity: "H5P", lesson: "درس" };
SCREENS.mcourse = function(cid){
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  Promise.all([MD.courses(), MD.contents(cid, true)]).then(function(r){
    var c = r[0].filter(function(x){ return x.id === cid; })[0] || { name: "المقرر" }, secs = r[1];
    $("ttl").textContent = c.name; m.innerHTML = "";
    var t = h("div", { class: "tools", style: "margin-bottom:10px" });
    t.appendChild(btn("تقرير هذه الشعبة", "pri", function(){ go("mreport", { courses: [cid] }); }));
    t.appendChild(btn("تحديث", "", function(){ SCREENS.mcourse(cid); }));
    m.appendChild(t);
    secs.forEach(function(s){
      var box = h("div", { class: "det" + (PREF.get("openSec_" + cid) == s.section ? " open" : "") });
      box.innerHTML = '<div class="hd"><span class="t">' + esc(s.name || ("القسم " + s.section)) + '</span><span class="st">' + arNum((s.modules || []).length) + '</span></div><div class="bd"></div>';
      var bd = box.querySelector(".bd");
      box.querySelector(".hd").onclick = function(){ var o = !box.classList.contains("open"); document.querySelectorAll("#main .det.open").forEach(function(x){ x.classList.remove("open"); }); if (o){ box.classList.add("open"); PREF.set("openSec_" + cid, s.section); } };
      (s.modules || []).forEach(function(md){
        var row = h("div", { class: "list-item", style: md.visible ? "" : "opacity:.6" }, '<div class="grow"><b>' + esc(md.name) + '</b><span class="mut">' + esc(MODNAME[md.modname] || md.modname) + (md.visible ? "" : " • مخفي") + '</span></div>');
        var act = h("select", { class: "btn sm" }); [["","إجراء…"],["edit","تعديل"],["move","نقل لأسبوع آخر"],[md.visible ? "hide" : "show", md.visible ? "إخفاء" : "إظهار"],["del","حذف"]].concat(md.modname === "quiz" || md.modname === "assign" ? [["rep","متابعة الطلاب"]] : []).concat(md.modname === "assign" ? [["grade","تصحيح"]] : []).forEach(function(x){ act.appendChild(h("option", { value: x[0] }, x[1])); });
        act.onchange = function(){ var v = act.value; act.value = ""; modAction(cid, s, md, v, secs); };
        row.appendChild(act); bd.appendChild(row);
      });
      var up = h("button", { class: "btn sm pri", style: "margin-top:6px" }, "ارفع إلى هذا القسم");
      up.onclick = function(){ chooseUploadSource(cid, s.section); };
      bd.appendChild(up);
      m.appendChild(box);
    });
  }, function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
function chooseUploadSource(cid, section){
  var b = h("div");
  b.appendChild(h("p", { class: "mut" }, "اختر بطاقة من دروسك، أو ارفع ملفاً من الهاتف."));
  LESSONS.forEach(function(L){
    var ready = CARDS.filter(function(d){ return d.fmt !== "local" && L.cards[d.k] && L.cards[d.k].data; });
    if (!ready.length) return;
    b.appendChild(h("b", null, esc(L.name)));
    var w = h("div"); ready.forEach(function(d){ var c = h("button", { class: "chip" }, esc(d.t)); c.onclick = function(){ document.querySelector("body > .busy.show").remove(); openUpload({ lessonId: L.id, k: d.k, courseid: cid, section: section }); }; w.appendChild(c); });
    b.appendChild(w);
  });
  modal("ماذا ترفع؟", b, [{ t: "ملف من الهاتف", pri: true, fn: function(){ openUpload({ courseid: cid, section: section, type: "resource" }); } }, { t: "إلغاء" }]);
}
function otherSame(cid, md){
  return MD.courses().then(function(cs){
    return Promise.all(cs.filter(function(c){ return c.id !== cid; }).map(function(c){ return MD.contents(c.id).then(function(secs){ var f = null; secs.forEach(function(s){ (s.modules || []).forEach(function(x){ if (x.modname === md.modname && x.name === md.name) f = { cid: c.id, cname: c.name, md: x, secs: secs }; }); }); return f; }, function(){ return null; }); }));
  }).then(function(a){ return a.filter(Boolean); });
}
function pickTargets(cid, md, cb){
  otherSame(cid, md).then(function(others){
    if (!others.length){ cb([]); return; }
    var b = h("div", null, '<p class="mut">يوجد النشاط نفسه في شعب أخرى. طبّق عليها أيضاً؟</p>');
    others.forEach(function(o){ b.appendChild(h("label", { class: "check-row" }, '<input type="checkbox" checked data-c="' + o.cid + '"><span>' + esc(o.cname) + '</span>')); });
    modal("تعميم على الشعب", b, [{ t: "متابعة", pri: true, fn: function(){ var ids = Array.prototype.filter.call(b.querySelectorAll("input"), function(x){ return x.checked; }).map(function(x){ return +x.dataset.c; }); cb(others.filter(function(o){ return ids.indexOf(o.cid) > -1; })); } }, { t: "هذه الشعبة فقط", fn: function(){ cb([]); } }]);
  });
}
function modAction(cid, s, md, v, secs){
  if (!v) return;
  if (v === "rep"){ go("mreport", { courses: [cid], cmids: [md.id] }); return; }
  if (v === "grade"){ go("mgrade", { courseid: cid, cmid: md.id, instance: md.instance, name: md.name }); return; }
  if (v === "edit"){ editModule(cid, md); return; }
  var targets = function(list){ return [{ cid: cid, md: md, secs: secs }].concat(list); };
  if (v === "hide" || v === "show"){
    pickTargets(cid, md, function(list){
      var lg = logBox(v === "hide" ? "إخفاء" : "إظهار"), c = Promise.resolve();
      targets(list).forEach(function(t){ c = c.then(function(){ return MD.ajax("core_courseformat_update_course", { action: v === "hide" ? "cm_hide" : "cm_show", courseid: t.cid, ids: [t.md.id] }).then(function(){ lg.add("✓ " + (t.cname || "هذه الشعبة"), true); }, function(e){ lg.add("✗ " + e.message, false); }); }); });
      c.then(function(){ MD.clearCache(); SCREENS.mcourse(cid); });
    });
    return;
  }
  if (v === "move"){
    var b = h("div"), sel = h("select"); secs.forEach(function(x){ sel.appendChild(h("option", { value: x.section }, esc(x.name || ("القسم " + x.section)))); }); sel.value = String(s.section);
    b.appendChild(sel);
    modal("نقل «" + md.name + "» إلى", b, [{ t: "نقل", pri: true, fn: function(){
      var num = +sel.value;
      pickTargets(cid, md, function(list){
        var lg = logBox("نقل"), c = Promise.resolve();
        targets(list).forEach(function(t){ c = c.then(function(){ var ts = t.secs.filter(function(x){ return x.section === num; })[0]; if (!ts){ lg.add("✗ لا يوجد هذا القسم في " + (t.cname || ""), false); return; }
          return MD.ajax("core_courseformat_update_course", { action: "cm_move", courseid: t.cid, ids: [t.md.id], targetsectionid: ts.id }).then(function(){ lg.add("✓ " + (t.cname || "هذه الشعبة"), true); }, function(e){ lg.add("✗ " + e.message, false); }); }); });
        c.then(function(){ MD.clearCache(); SCREENS.mcourse(cid); });
      });
    } }, { t: "إلغاء" }]);
    return;
  }
  if (v === "del"){
    if (!confirm("حذف «" + md.name + "» نهائياً من الموديل؟ يُنقل إلى سلة المحذوفات في المقرر إن كانت مفعّلة.")) return;
    MD.ajax("core_courseformat_update_course", { action: "cm_delete", courseid: cid, ids: [md.id] }).then(function(){ toast("حُذف"); MD.clearCache(); SCREENS.mcourse(cid); }, function(e){ alert(e.message); });
  }
}
/* محرر عام لأي نشاط موجود */
var DATE_NAMES = { allowsubmissionsfromdate: "السماح بالتسليم من", duedate: "آخر موعد للتسليم", cutoffdate: "تاريخ الإغلاق", gradingduedate: "موعد التصحيح", timeopen: "يُفتح الاختبار", timeclose: "يُغلق الاختبار", duedateforum: "موعد المنتدى", cutoffdateforum: "إغلاق المنتدى", timeavailablefrom: "متاح من", timeavailableto: "متاح حتى" };
function editModule(cid, md){
  busy(true, "جارٍ فتح إعدادات النشاط…");
  MD.page("/course/modedit.php?update=" + md.id + "&return=0").then(function(r){
    busy(false);
    var F = MD.harvest(r, function(f){ return !!f.querySelector('input[name^="_qf__mod_"]'); });
    var b = h("div"), changes = { set: {}, dates: {} };
    function inp(label, name, el){ var w = h("label", { class: "field" }, '<span>' + esc(label) + '</span>'); w.appendChild(el); b.appendChild(w); }
    if (MD.getF(F, "name") !== null){ var n = h("input", { value: MD.getF(F, "name") }); n.onchange = function(){ changes.set.name = n.value; }; inp("الاسم", "name", n); }
    if (MD.getF(F, "introeditor[text]") !== null){ var it = h("textarea", { rows: "4" }); it.value = MD.getF(F, "introeditor[text]"); it.onchange = function(){ changes.set["introeditor[text]"] = it.value; }; inp("الوصف (HTML)", "", it); }
    if (MD.getF(F, "page[text]") !== null){ var pt = h("textarea", { rows: "4" }); pt.value = MD.getF(F, "page[text]"); pt.onchange = function(){ changes.set["page[text]"] = pt.value; }; inp("محتوى الصفحة (HTML)", "", pt); }
    var vis = F.doc.querySelector('select[name="visible"]');
    if (vis){ var vs = h("select"); Array.prototype.forEach.call(vis.options, function(o){ vs.appendChild(h("option", { value: o.value }, esc(o.textContent))); }); vs.value = MD.getF(F, "visible"); vs.onchange = function(){ changes.set.visible = vs.value; }; inp("الظهور", "", vs); }
    var dnames = {}; F.fields.forEach(function(p){ var mm = /^([a-z_]+)\[year\]$/.exec(p[0]); if (mm) dnames[mm[1]] = 1; });
    F.doc.querySelectorAll('input[name$="[enabled]"]').forEach(function(e){ var mm = /^([a-z_]+)\[enabled\]$/.exec(e.name); if (mm && F.doc.querySelector('[name="' + mm[1] + '[year]"]')) dnames[mm[1]] = 1; });
    Object.keys(dnames).forEach(function(dn){
      var cur = MD.getDate(F, dn), di = h("input", { type: "datetime-local", value: cur ? dtVal(cur) : "" });
      di.onchange = function(){ changes.dates[dn] = di.value ? new Date(di.value).getTime() : null; };
      inp((DATE_NAMES[dn] || F.labels[dn] || dn) + " (فارغ = معطّل)", "", di);
    });
    if (MD.getF(F, "timelimit[number]") !== null){ var tlim = h("input", { type: "number", value: MD.getF(F, "timelimit[enabled]") ? Math.round(+MD.getF(F, "timelimit[number]") * (+MD.getF(F, "timelimit[timeunit]") || 60) / 60) : "" }); tlim.onchange = function(){ if (+tlim.value){ changes.set["timelimit[enabled]"] = 1; changes.set["timelimit[number]"] = +tlim.value; changes.set["timelimit[timeunit]"] = 60; } else changes.set["timelimit[enabled]"] = null; }; inp("مدة الاختبار بالدقائق", "", tlim); }
    var aib = h("div", { class: "aibar" }, '<div class="mut">أمر حر بالذكاء الاصطناعي على إعدادات هذا النشاط</div>');
    var ai = h("input", { placeholder: "مثال: مدّد التسليم حتى الخميس الساعة ٨ مساءً، اجعل المحاولات ٢" }), ab = h("button", { class: "btn pri sm" }, "نفّذ");
    var ask = h("div", { class: "ask" }); ask.appendChild(ai); ask.appendChild(ab); aib.appendChild(ask); b.appendChild(aib);
    ab.onclick = function(){
      if (!ai.value.trim()) return;
      var flds = F.fields.filter(function(p){ return !/^(sesskey|_qf__|mform_|course$|coursemodule|instance|modulename|module$|add$|update$|return$|sr$|section$|context|pageurl|setmode|showonly|beforemod)/.test(p[0]) && !/\[(itemid|format)\]$/.test(p[0]) && String(p[1]).length < 200; })
        .map(function(p){ return { f: p[0], v: p[1], l: F.labels[p[0].replace(/\[(day|month|year|hour|minute|enabled|number|timeunit)\]$/, "")] || "" }; });
      busy(true, "يفهم الذكاء الاصطناعي أمرك…");
      aiCall([{ text: "حقول نموذج إعدادات نشاط في الموديل (الاسم f والقيمة الحالية v والعنوان l):\n" + JSON.stringify(flds) + "\nاليوم: " + dtVal(new Date()) + "\nأمر المعلم: " + ai.value +
        '\nأخرج JSON بالشكل: {"set":{"اسم الحقل":"القيمة الجديدة"},"dates":{"اسم حقل التاريخ بلا أقواس مثل duedate":"YYYY-MM-DDTHH:MM أو null لتعطيله"},"explain":"شرح قصير بالعربية"} واستعمل أسماء الحقول كما هي حرفياً.' }], { temp: 0.2 }).then(function(res){
        busy(false);
        var set = res.set || {}, dates = res.dates || {};
        var txt = Object.keys(set).map(function(k){ return "• " + (F.labels[k] || k) + " ← " + set[k]; }).concat(Object.keys(dates).map(function(k){ return "• " + (DATE_NAMES[k] || F.labels[k] || k) + " ← " + (dates[k] ? String(dates[k]).replace("T", " ") : "معطّل"); })).join("\n");
        approve("تطبيق التغييرات؟", esc(clean(res.explain) || "") + "\n\n" + esc(txt || "لا تغييرات"), function(){
          Object.keys(set).forEach(function(k){ changes.set[k] = set[k]; });
          Object.keys(dates).forEach(function(k){ changes.dates[k] = dates[k] ? new Date(dates[k]).getTime() : null; });
          toast("اعتُمدت، اضغط «حفظ» لإرسالها للموديل");
        });
      }, function(e){ busy(false); alert(e.message); });
    };
    modal("تعديل: " + md.name, b, [{ t: "حفظ", pri: true, fn: function(){
      if (!Object.keys(changes.set).length && !Object.keys(changes.dates).length){ toast("لا توجد تغييرات"); return false; }
      pickTargets(cid, md, function(list){
        var lg = logBox("حفظ التعديلات"), all = [{ cid: cid, md: md, F: F }].concat(list), c = Promise.resolve();
        all.forEach(function(t){ c = c.then(function(){
          var fp = t.F ? Promise.resolve(t.F) : MD.page("/course/modedit.php?update=" + t.md.id + "&return=0").then(function(r2){ return MD.harvest(r2, function(f){ return !!f.querySelector('input[name^="_qf__mod_"]'); }); });
          return fp.then(function(G){ Object.keys(changes.set).forEach(function(k){ MD.setF(G, k, changes.set[k]); }); Object.keys(changes.dates).forEach(function(k){ MD.setDate(G, k, changes.dates[k]); }); return MD.submit(G, "submitbutton2"); })
            .then(function(){ lg.add("✓ " + (t.cname || "هذه الشعبة"), true); }, function(e){ lg.add("✗ " + (t.cname || "هذه الشعبة") + ": " + e.message, false); });
        }); });
        c.then(function(){ MD.clearCache(); SCREENS.mcourse(cid); });
      });
    } }, { t: "إلغاء" }]);
  }, function(e){ busy(false); alert(e.message); });
}

/* ---------- التقرير: من حلّ ومن لم يحلّ ومن لم يشارك ---------- */
function matchClassRow(u){
  var idd = [digits(u.idnumber), digits(u.username)].filter(function(x){ return x.length >= 5; }), nm = normAr(u.fullname).split(" ");
  var best = null;
  CLASSES.forEach(function(cls){ cls.rows.forEach(function(r){
    var s = stuInfo(cls, r);
    if (idd.length && digits(s.id) && idd.indexOf(digits(s.id)) > -1){ best = s; return; }
    if (best) return;
    var t = normAr(s.full).split(" "), common = nm.filter(function(x){ return t.indexOf(x) > -1; }).length;
    if (t[0] === nm[0] && t[t.length-1] === nm[nm.length-1] && common >= Math.min(3, nm.length)) best = s;
  }); });
  return best;
}
SCREENS.mreport = function(arg){
  arg = arg || {};
  $("ttl").textContent = "تقرير الطلاب";
  var m = $("main"); m.innerHTML = "";
  if (!MD.logged()){ go("moodle", null, true); return; }
  var top = h("div", { class: "card" }, '<h2>الشعب</h2>'); m.appendChild(top);
  var out = h("div"); m.appendChild(out);
  MD.courses().then(function(cs){
    var sel = arg.courses || PREF.get("repCourses", cs.map(function(c){ return c.id; }));
    cs.forEach(function(c){ top.appendChild(h("label", { class: "check-row" }, '<input type="checkbox" value="' + c.id + '"' + (sel.indexOf(c.id) > -1 ? " checked" : "") + '><span>' + esc(c.name) + '</span>')); });
    var b = h("button", { class: "btn pri wide" }, "اجلب التقرير"); top.appendChild(b);
    b.onclick = function(){
      var ids = Array.prototype.filter.call(top.querySelectorAll("input"), function(x){ return x.checked; }).map(function(x){ return +x.value; });
      if (!ids.length){ toast("اختر شعبة"); return; }
      if (!arg.courses) PREF.set("repCourses", ids);
      busy(true, "يجلب التقرير من الموديل…");
      Promise.all(ids.map(function(cid){
        var c = cs.filter(function(x){ return x.id === cid; })[0];
        return Promise.all([MD.ws("core_enrol_get_enrolled_users", { courseid: cid }), MD.ws("gradereport_user_get_grade_items", { courseid: cid }), MD.ws("mod_assign_get_assignments", { courseids: [cid] }).catch(function(){ return { courses: [] }; })])
          .then(function(r){
            var asg = ((r[2].courses || [])[0] || {}).assignments || [];
            return (asg.length ? MD.ws("mod_assign_get_submissions", { assignmentids: asg.map(function(a){ return a.id; }) }).catch(function(){ return { assignments: [] }; }) : Promise.resolve({ assignments: [] }))
              .then(function(sub){ return { c: c, users: r[0], grades: r[1].usergrades || [], asg: asg, subs: sub.assignments || [] }; });
          });
      })).then(function(all){ busy(false); buildReport(all, arg, out); }, function(e){ busy(false); alert(e.message); });
    };
    if (arg.courses) b.onclick();
  });
};
function buildReport(all, arg, out){
  var items = {}, rows = [];
  all.forEach(function(x){ x.grades.forEach(function(ug){ (ug.gradeitems || []).forEach(function(gi){ if (gi.itemmodule === "quiz" || gi.itemmodule === "assign"){ var key = gi.itemmodule + ":" + gi.itemname; items[key] = items[key] || { key: key, name: gi.itemname, mod: gi.itemmodule, cmids: [] }; if (items[key].cmids.indexOf(gi.cmid) < 0) items[key].cmids.push(gi.cmid); } }); }); });
  var itemList = Object.keys(items).map(function(k){ return items[k]; });
  var saved = PREF.get("repItems", null);
  var chosen = arg.cmids ? itemList.filter(function(i){ return i.cmids.some(function(c){ return arg.cmids.indexOf(c) > -1; }); }).map(function(i){ return i.key; })
    : (saved ? saved.filter(function(k){ return items[k]; }) : itemList.filter(function(i){ return i.mod === "quiz"; }).map(function(i){ return i.key; }));
  if (!chosen.length) chosen = itemList.map(function(i){ return i.key; });
  out.innerHTML = "";
  var pick = h("div", { class: "card" }, '<b>الأنشطة في التقرير</b><br>');
  itemList.forEach(function(it){ var c = h("button", { class: "chip" + (chosen.indexOf(it.key) > -1 ? " on" : "") }, esc((it.mod === "quiz" ? "اختبار: " : "واجب: ") + it.name));
    c.onclick = function(){ var i = chosen.indexOf(it.key); if (i > -1) chosen.splice(i, 1); else chosen.push(it.key); c.classList.toggle("on"); if (!arg.cmids) PREF.set("repItems", chosen.slice()); draw(); }; pick.appendChild(c); });
  out.appendChild(pick);
  var area = h("div", { class: "card" }); out.appendChild(area);
  var view, base;
  function compute(){
    rows = [];
    all.forEach(function(x){
      var gmap = {}; x.grades.forEach(function(ug){ gmap[ug.userid] = ug; });
      var smap = {}; x.subs.forEach(function(a){ (a.submissions || []).forEach(function(s){ smap[a.assignmentid + ":" + s.userid] = s.status; }); });
      x.users.filter(function(u){ return (u.roles || []).some(function(r){ return r.shortname === "student"; }); }).forEach(function(u){
        var cr = matchClassRow(u), r = { __id: x.c.id + ":" + u.id, "الاسم": u.fullname, "الشعبة": x.c.name, "الهوية": (cr && cr.id) || u.idnumber || "", "الهاتف": (cr && cr.phone) || u.phone1 || u.phone2 || "",
          "آخر دخول": u.lastcourseaccess ? new Date(u.lastcourseaccess * 1000).toLocaleDateString("ar") : "لم يدخل", __first: (cr && cr.first) || splitName(u.fullname).first, __last: (cr && cr.last) || splitName(u.fullname).last };
        var done = 0, tot = 0;
        chosen.forEach(function(k){ var it = items[k], gi = null; ((gmap[u.id] || {}).gradeitems || []).forEach(function(g){ if (g.itemmodule === it.mod && g.itemname === it.name) gi = g; });
          if (!gi){ r[it.name] = "—"; return; }
          tot++;
          var asgId = null; x.asg.forEach(function(a){ if (a.cmid === gi.cmid) asgId = a.id; });
          var submitted = it.mod === "assign" ? (smap[asgId + ":" + u.id] === "submitted") : false;
          if (gi.graderaw !== null && gi.graderaw !== undefined){ r[it.name] = String(Math.round(gi.graderaw * 100) / 100) + (gi.grademax ? " / " + Math.round(gi.grademax) : ""); done++; }
          else if (submitted){ r[it.name] = "سلّم (لم يُصحَّح)"; done++; }
          else r[it.name] = it.mod === "quiz" ? "لم يحل" : "لم يسلّم";
        });
        r["الحالة"] = (!u.lastcourseaccess && !done) ? "لم يشارك" : (!tot ? "—" : done === tot ? "أنجز الكل" : done === 0 ? "لم ينجز شيئاً" : "أنجز " + done + " من " + tot);
        rows.push(r);
      });
    });
    var cols = ["الاسم","الشعبة","الهوية","الهاتف","آخر دخول"].concat(chosen.map(function(k){ return items[k].name; })).concat(["الحالة"]);
    base = { cols: cols, rows: rows, colors: {}, title: "تقرير الاختبارات والمشاركة" };
    rows.forEach(function(r){ base.colors[r.__id] = r["الحالة"] === "لم يشارك" ? "gray" : r["الحالة"] === "أنجز الكل" ? "green" : r["الحالة"] === "لم ينجز شيئاً" ? "red" : r["الحالة"] === "—" ? "" : "yellow"; });
    view = base;
  }
  var legend = [["green","أنجز الكل"],["yellow","أنجز بعضها"],["red","لم ينجز شيئاً"],["gray","لم يشارك"]];
  function rc(r){ return view.colors[r.__id]; }
  function draw(){
    if (!view || view === base) compute();
    area.innerHTML = "";
    area.appendChild(h("div", { class: "stat" }, '<span>' + arNum(view.rows.length) + ' طالباً</span>' + legend.map(function(l){ return '<span style="background:' + ROWBG[l[0]] + '">' + l[1] + ': ' + arNum(view.rows.filter(function(r){ return view.colors[r.__id] === l[0]; }).length) + '</span>'; }).join("")));
    var t = h("div", { class: "tools" });
    t.appendChild(btn("راسلهم", "pri", function(){ openMessages(view.rows.map(function(r){ return { name: r["الاسم"], first: r.__first, last: r.__last, id: r["الهوية"], phone: r["الهاتف"] }; }), view.title); }));
    ["xlsx","pdf","image"].forEach(function(f){ t.appendChild(btn({ xlsx: "Excel ملوّن", pdf: "PDF", image: "صورة" }[f], "", function(){ exportTable(f, view.title, new Date().toLocaleDateString("ar"), view.cols, view.rows, rc, legend); })); });
    if (view !== base) t.appendChild(btn("إظهار الكل", "", function(){ view = base; draw(); }));
    area.appendChild(t);
    area.appendChild(gridEl(view));
  }
  out.appendChild(opsBar(function(){ return view; }, function(v){ v.colors = Object.assign({}, base.colors, v.colors); view = v; draw(); },
    ["من لم يحل الاختبار الشهري","الطلاب غير المشاركين","من لم ينجز شيئاً مع هواتفهم","رتّبهم حسب الشعبة ثم الاسم","صدّر التقرير Excel ملوّناً"],
    function(){ return "قيم أعمدة الأنشطة: درجة مثل «8 / 10» أو «لم يحل» أو «لم يسلّم» أو «سلّم (لم يُصحَّح)». عمود الحالة: «أنجز الكل» أو «لم ينجز شيئاً» أو «أنجز n من m» أو «لم يشارك»."; },
    function(a, v){ if (a.op === "export") exportTable(a.format, v.title, "", v.cols, v.rows, function(r){ return v.colors[r.__id]; }, legend); if (a.op === "message") area.querySelector(".btn.pri").click(); }));
  draw();
}

/* ---------- تصحيح الواجبات ---------- */
SCREENS.mgrade = function(arg){
  $("ttl").textContent = "تصحيح: " + arg.name;
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ التحميل…</p></div>';
  Promise.all([MD.ws("mod_assign_get_assignments", { courseids: [arg.courseid] }), MD.ws("core_enrol_get_enrolled_users", { courseid: arg.courseid })]).then(function(r){
    var a = (((r[0].courses || [])[0] || {}).assignments || []).filter(function(x){ return x.cmid === arg.cmid; })[0];
    if (!a) throw new Error("لم أجد الواجب");
    var users = r[1].filter(function(u){ return (u.roles || []).some(function(x){ return x.shortname === "student"; }); });
    return Promise.all([MD.ws("mod_assign_get_submissions", { assignmentids: [a.id] }), MD.ws("mod_assign_get_grades", { assignmentids: [a.id] }).catch(function(){ return { assignments: [] }; })]).then(function(s){ return { a: a, users: users, subs: ((s[0].assignments || [])[0] || {}).submissions || [], grades: ((s[1].assignments || [])[0] || {}).grades || [] }; });
  }).then(function(D){
    m.innerHTML = "";
    var intro = clean(new DOMParser().parseFromString(D.a.intro || "", "text/html").body.textContent || "");
    var maxg = D.a.grade > 0 ? D.a.grade : 10;
    m.appendChild(h("div", { class: "card" }, '<b>' + esc(D.a.name) + '</b><div class="mut">الدرجة القصوى: ' + arNum(maxg) + ' • التسليمات: ' + arNum(D.subs.filter(function(x){ return x.status === "submitted"; }).length) + ' من ' + arNum(D.users.length) + '</div>'));
    var tb = h("div", { class: "tools" });
    tb.appendChild(btn("اقترح درجات لكل التسليمات", "pri", function(){ var bs = m.querySelectorAll(".sugg-one"); var i = 0; (function nx(){ if (i >= bs.length) return; bs[i++].onclick(true).then(nx, nx); })(); }));
    m.appendChild(tb);
    D.users.forEach(function(u){
      var s = D.subs.filter(function(x){ return x.userid === u.id; })[0], g = D.grades.filter(function(x){ return x.userid === u.id; })[0];
      var text = "", files = [];
      ((s && s.plugins) || []).forEach(function(p){ (p.editorfields || []).forEach(function(e){ text += clean(new DOMParser().parseFromString(e.text || "", "text/html").body.textContent || ""); }); (p.fileareas || []).forEach(function(fa){ (fa.files || []).forEach(function(f){ files.push(f); }); }); });
      var c = h("div", { class: "q" });
      c.appendChild(h("div", { class: "qt" }, esc(u.fullname) + ' <span class="tag">' + (s && s.status === "submitted" ? "سلّم" : "لم يسلّم") + '</span>'));
      if (text) c.appendChild(h("div", { class: "out", style: "font-size:14px;background:#fff;padding:6px;border-radius:8px" }, esc(text)));
      files.forEach(function(f){ var fb = h("button", { class: "cp", style: "margin:4px" }, "تنزيل: " + esc(f.filename)); fb.onclick = function(){
        NET.req({ url: f.fileurl + (f.fileurl.indexOf("?") > -1 ? "&" : "?") + "token=" + MD.st().token, binary: true, saveAs: { name: f.filename, mime: f.mimetype || "application/octet-stream" } }).then(function(r){ if (r.saved) toast("حُفظ في التنزيلات: " + f.filename, 3500); else if (r.b64) fileDialog(b64Blob(r.b64, f.mimetype), f.filename, "الملف"); }, function(e){ alert(e.message); }); }; c.appendChild(fb); });
      var gi = h("input", { type: "number", step: "0.5", min: "0", max: String(maxg), value: g && g.grade !== null && +g.grade >= 0 ? (+g.grade) : "", style: "width:90px;border:1px solid var(--line);border-radius:8px;padding:6px" });
      var fb2 = h("textarea", { rows: "2", placeholder: "ملاحظة للطالب", style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:6px;margin-top:6px" });
      var row = h("div", { class: "row", style: "margin-top:6px" }, '<span>الدرجة</span>'); row.appendChild(gi);
      var sg = h("button", { class: "btn sm sugg-one" }, "اقترح");
      sg.onclick = function(silent){
        if (!text){ if (silent !== true) toast("لا يوجد نص لتقييمه، صحّح يدوياً"); return Promise.resolve(); }
        if (silent !== true) busy(true, "يقيّم الذكاء الاصطناعي الإجابة…");
        return aiCall([{ text: "نص الواجب:\n" + intro + "\n\nإجابة طالب (دون اسمه):\n" + text + "\n\nالدرجة القصوى " + maxg + ". قيّم الإجابة بإنصاف وبحسب نص الواجب فقط، واكتب ملاحظة قصيرة مشجعة ومفيدة بالعربية.\nأخرج JSON بالشكل: {\"grade\":رقم,\"feedback\":\"ملاحظة\",\"reason\":\"سبب الدرجة باختصار\"}" }], { temp: 0.2 }).then(function(res){
          busy(false);
          var box = h("div", { class: "info" }, 'اقتراح: <b>' + esc(arNum(res.grade)) + '</b> — ' + esc(clean(res.feedback)) + '<div class="mut">' + esc(clean(res.reason)) + '</div>');
          var t = h("div", { class: "tools" });
          t.appendChild(btn("موافق", "pri", function(){ gi.value = Math.max(0, Math.min(maxg, +res.grade || 0)); fb2.value = clean(res.feedback); box.remove(); }));
          t.appendChild(btn("رفض", "", function(){ box.remove(); }));
          box.appendChild(t); c.appendChild(box);
        }, function(e){ busy(false); if (silent !== true) alert(e.message); });
      };
      row.appendChild(sg);
      var sv = h("button", { class: "btn pri sm" }, "حفظ الدرجة");
      sv.onclick = function(){
        if (gi.value === ""){ toast("اكتب الدرجة"); return; }
        busy(true, "يحفظ الدرجة في الموديل…");
        MD.ws("mod_assign_save_grade", { assignmentid: D.a.id, userid: u.id, grade: +gi.value, attemptnumber: -1, addattempt: 0, workflowstate: "", applytoall: 1, plugindata: { assignfeedbackcomments_editor: { text: fb2.value ? "<p>" + esc(fb2.value) + "</p>" : "", format: 1 } } })
          .then(function(){ busy(false); toast("حُفظت درجة " + u.fullname); sv.textContent = "حُفظت ✓"; }, function(e){ busy(false); alert(e.message); });
      };
      row.appendChild(sv);
      c.appendChild(row); c.appendChild(fb2);
      m.appendChild(c);
    });
  }).catch(function(e){ m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
