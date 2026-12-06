/* ===== الإصدار ٨ (أ): الحفظ والتحديث الخفيف، ما الجديد، تذكرني، الإشعارات في الخلفية، عرض الصفحات والملفات، عرض النشاط داخل التطبيق ===== */

/* ---------- خزنة مشفّرة (على الهاتف بمفتاح أمان أندرويد) ---------- */
var SECRET = {
  native: function(){ return !!(window.MTA && MTA.secretPut); },
  put: function(k, v){ if (this.native()) { MTA.secretPut(k, v == null ? "" : String(v)); return Promise.resolve(); } try { sessionStorage.setItem("sec_" + k, v); } catch(e){} return Promise.resolve(); },
  get: function(k, auth, reason){ if (this.native()) return NET.call("secretGet", [k, !!auth, reason || "فتح البيانات المحمية"]).then(function(r){ if (r && r.error) throw new Error(r.error); return r ? r.value : null; }); try { return Promise.resolve(sessionStorage.getItem("sec_" + k)); } catch(e){ return Promise.resolve(null); } },
  del: function(k){ if (this.native()) { MTA.secretDel(k); return; } try { sessionStorage.removeItem("sec_" + k); } catch(e){} },
  append: function(k, obj){ if (this.native()) { MTA.secretAppend(k, JSON.stringify(obj)); return; } var a = []; try { a = JSON.parse(sessionStorage.getItem("sec_" + k) || "[]"); } catch(e){} a.push(obj); try { sessionStorage.setItem("sec_" + k, JSON.stringify(a)); } catch(e){} }
};

/* ---------- تذكرني: تجديد جلسة الصفحات بصمت ---------- */
(function(){
  var _login = MD.login;
  MD.login = function(url, user, pass){
    return _login(url, user, pass).then(function(r){ if (PREF.get("remember", true)) SECRET.put("mpass", pass); bgSync(); return r; });
  };
  var _logout = MD.logout;
  MD.logout = function(){ SECRET.del("mpass"); if (window.MTA && MTA.bgDisable) MTA.bgDisable(); return _logout(); };
})();
/* نعيد تعريف طلب كلمة المرور ليستعمل المحفوظة أولاً */
(function(){
  var st0 = MD.st;
  var origPage = MD.page;
  MD.silentLogin = function(){
    return SECRET.get("mpass", false).then(function(p){
      if (!p) throw new Error("no-saved");
      var s = st0();
      return NET.req({ url: MD.base() + "/login/index.php" }).then(function(r){
        var lt = (/name="logintoken" value="([^"]*)"/.exec(r.text) || [])[1] || "";
        return NET.req({ method: "POST", url: MD.base() + "/login/index.php", form: [["username", s.user], ["password", p], ["logintoken", lt], ["anchor", ""]], noRetry: true });
      }).then(function(r){ if (/\/login\/index\.php/.test(r.url)) throw new Error("فشل الدخول بكلمة المرور المحفوظة"); });
    });
  };
})();
/* ربط الدخول الصامت بدورة الجلسة في moodle.js: عند انتهاء الجلسة نجرّب الحفظ قبل السؤال */
(function(){
  var _req = NET.req;
  var silentBusy = null;
  NET.req = function(spec){
    return _req(spec).then(function(r){
      if (MD.logged() && r && r.url && /\/login\/index\.php/.test(r.url) && !/\/login\/index\.php/.test(spec.url) && spec.method !== "POST" && !spec._silent){
        silentBusy = silentBusy || MD.silentLogin().then(function(){ silentBusy = null; }, function(){ silentBusy = null; throw new Error("x"); });
        return silentBusy.then(function(){ return _req(Object.assign({}, spec, { _silent: true })); }, function(){ return r; });
      }
      return r;
    });
  };
})();

/* ---------- حفظ بيانات الموديل على الهاتف + تحديث خفيف ---------- */
var MCACHE = { courses: null, contents: {}, staleAll: 0 };
(function(){
  var _courses = MD.courses, _contents = MD.contents, _clear = MD.clearCache;
  function fresh(c){ return c && c.t > MCACHE.staleAll; }
  MD.courses = function(force){
    if (!force && fresh(MCACHE.courses)) return Promise.resolve(MCACHE.courses.data);
    var p = force ? Promise.resolve(null) : BIG.get("mc_courses").catch(function(){ return null; });
    return p.then(function(c){ if (fresh(c)){ MCACHE.courses = c; return c.data; }
      return _courses(true).then(function(d){ MCACHE.courses = { t: Date.now(), data: d }; BIG.set("mc_courses", MCACHE.courses); return d; }); });
  };
  MD.contents = function(cid, force){
    if (!force && fresh(MCACHE.contents[cid])) return Promise.resolve(MCACHE.contents[cid].data);
    var p = force ? Promise.resolve(null) : BIG.get("mc_c" + cid).catch(function(){ return null; });
    return p.then(function(c){ if (fresh(c)){ MCACHE.contents[cid] = c; return c.data; }
      return _contents(cid, true).then(function(d){ MCACHE.contents[cid] = { t: Date.now(), data: d }; BIG.set("mc_c" + cid, MCACHE.contents[cid]); return d; }); });
  };
  MD.cacheTime = function(cid){ var c = MCACHE.contents[cid]; return c ? c.t : 0; };
  MD.clearCache = function(cid){ _clear(); if (cid){ delete MCACHE.contents[cid]; BIG.del("mc_c" + cid); } else { MCACHE.staleAll = Date.now(); MCACHE.contents = {}; MCACHE.courses = null; } };
  MD.updatesSince = function(cid, since){ return MD.ws("core_course_get_updates_since", { courseid: cid, since: Math.floor(since / 1000) }).then(function(r){ return (r.instances || []).filter(function(i){ return (i.updates || []).length; }); }); };
})();
function ago(t){ var m = Math.round((Date.now() - t) / 60000); return m < 1 ? "الآن" : m < 60 ? "قبل " + arNum(m) + " دقيقة" : m < 1440 ? "قبل " + arNum(Math.round(m / 60)) + " ساعة" : "قبل " + arNum(Math.round(m / 1440)) + " يوم"; }
/* شريط «آخر تحديث» وفحص خفيف في شاشة الشعبة */
function cacheStrip(hd, cid){
  var t = MD.cacheTime(cid); if (!t) return;
  var info = h("div", { class: "mut", style: "font-size:13px;margin-top:4px" }, "آخر تحديث " + ago(t));
  hd.appendChild(info);
  MD.updatesSince(cid, t - 1000).then(function(u){
    if (!u.length){ info.textContent = "محدّث ✓ – آخر تحديث " + ago(t); return; }
    var a = h("div", { class: "alert", style: "margin-top:8px" }, "يوجد تحديث في هذه الشعبة (" + arNum(u.length) + ") ");
    a.appendChild(btn("حدّث", "pri", function(){ SCREENS.mcourse._force = cid; SCREENS.mcourse(cid); }));
    hd.appendChild(a);
  }).catch(function(){});
}
/* بعد عملياتنا: تحديث الشعبة المعنية فقط */
(function(){
  var _start = TASK.start;
  TASK.start = function(title, steps, opts){
    opts = opts || {};
    var cids = {}; steps.forEach(function(s){ if (s.spec && s.spec.cid) cids[s.spec.cid] = 1; });
    var done = opts.done;
    opts.done = function(o){ Object.keys(cids).forEach(function(c){ MD.clearCache(+c); }); if (done) done(o); };
    return _start(title, steps, opts);
  };
})();

/* ---------- ما الجديد ---------- */
var NEWS = { items: DB.get("news", []), save: function(){ DB.set("news", NEWS.items.slice(-150)); } };
function checkNews(silent){
  if (!MD.logged()) return Promise.resolve([]);
  var last = PREF.get("newsAt", Date.now() - 2 * 86400000), now = Date.now();
  return MD.courses().then(function(cs){
    return Promise.all(cs.map(function(c){
      return MD.updatesSince(c.id, last).then(function(u){
        if (!u.length) return [];
        var old = MCACHE.contents[c.id] ? MCACHE.contents[c.id].data : null;
        return MD.contents(c.id, true).then(function(secs){
          var mods = {}, out = [];
          secs.forEach(function(s){ (s.modules || []).forEach(function(m){ mods[m.id] = { m: m, s: s }; }); });
          var oldIds = {}; if (old) old.forEach(function(s){ (s.modules || []).forEach(function(m){ oldIds[m.id] = 1; }); });
          var oldSec = {}; if (old) old.forEach(function(s){ oldSec[s.id] = 1; });
          if (old) secs.forEach(function(s){ if (!oldSec[s.id]) out.push({ kind: "section", text: "أُضيف قسم جديد: «" + (s.name || s.section) + "»", cid: c.id, sid: s.id }); });
          u.forEach(function(i){
            var x = mods[i.id]; if (!x) return;
            var m = x.m, names = {}; (i.updates || []).forEach(function(z){ names[z.name] = (z.itemids || []).length; });
            if (old && !oldIds[m.id]) out.push({ kind: "new", text: "أُضيف «" + m.name + "» في «" + (x.s.name || "") + "»", cid: c.id, cmid: m.id, sid: x.s.id });
            if (names.usersubmissions) out.push({ kind: "sub", text: "سلّم " + arNum(names.usersubmissions) + " طالب «" + m.name + "»", cid: c.id, cmid: m.id, inst: m.instance, name: m.name });
            if (names.userattempts) out.push({ kind: "att", text: "حلّ " + arNum(names.userattempts) + " طالب «" + m.name + "»", cid: c.id, cmid: m.id });
            if (names.discussions || names.posts) out.push({ kind: "forum", text: "مشاركات جديدة في «" + m.name + "»", cid: c.id, cmid: m.id });
            if (!old && names.contentfiles) out.push({ kind: "new", text: "تحديث محتوى «" + m.name + "»", cid: c.id, cmid: m.id, sid: x.s.id });
          });
          return out.map(function(o){ o.course = c.name; o.at = now; o.id = uid(); return o; });
        });
      }).catch(function(){ return []; });
    }));
  }).then(function(lists){
    var items = [].concat.apply([], lists);
    PREF.set("newsAt", now);
    NEWS.items = NEWS.items.concat(items); NEWS.save();
    bgSync();
    return items;
  });
}
function newsBox(){
  var unseen = NEWS.items.filter(function(x){ return !x.seen; });
  var box = h("div", { class: "card", id: "newsBox", style: "border-inline-start:5px solid #c9862b" });
  var det = h("details"); if (PREF.get("newsOpen", false)) det.open = true;
  det.innerHTML = '<summary style="cursor:pointer;font-weight:700;list-style:none">ما الجديد' + (unseen.length ? ' (' + arNum(unseen.length) + ')' : '') + ' <span style="font-weight:400">▾</span></summary>';
  det.addEventListener("toggle", function(){ PREF.set("newsOpen", det.open); });
  box.appendChild(det);
  var list = h("div", { style: "margin-top:6px" }); det.appendChild(list);
  if (!unseen.length) list.appendChild(h("div", { class: "mut" }, "لا جديد منذ آخر زيارة."));
  var byC = {}; unseen.forEach(function(x){ (byC[x.course] = byC[x.course] || []).push(x); });
  Object.keys(byC).forEach(function(cn){
    list.appendChild(h("div", { style: "font-weight:700;margin-top:6px;color:var(--pri)" }, esc(cn)));
    byC[cn].forEach(function(x){
      var it = h("button", { class: "list-item", style: "width:100%;text-align:start;padding:8px" }, '<div class="grow">' + esc(x.text) + ' <span class="mut">' + ago(x.at) + '</span></div>');
      it.onclick = function(){ x.seen = true; NEWS.save();
        if (x.kind === "sub") go("mgrade", { courseid: x.cid, cmid: x.cmid, instance: x.inst, name: x.name });
        else if (x.kind === "att") go("mreport", { courses: [x.cid], cmids: [x.cmid] });
        else { if (x.sid) PREF.set("selSec_" + x.cid, x.sid); go("mcourse", x.cid); } };
      list.appendChild(it);
    });
  });
  var seenL = NEWS.items.filter(function(x){ return x.seen; }).slice(-60).reverse();
  if (seenL.length){
    var dd = h("details", { style: "margin-top:8px" }, '<summary class="mut">السابق (' + arNum(seenL.length) + ')</summary>');
    seenL.forEach(function(x){ var it = h("div", { class: "mut", style: "font-size:13.5px;padding:4px 0;border-bottom:1px dashed var(--line)" }, esc(x.course) + ": " + esc(x.text) + " • " + ago(x.at)); dd.appendChild(it); });
    box.appendChild(dd);
  }
  var t = h("div", { class: "tools" });
  t.appendChild(btn("افحص الآن", "", function(){ busy(true, "يفحص الجديد…"); checkNews().then(function(){ busy(false); var nb = newsBox(); box.replaceWith(nb); }, function(){ busy(false); }); }));
  if (unseen.length) t.appendChild(btn("علّمها كمقروءة", "", function(){ NEWS.items.forEach(function(x){ x.seen = true; }); NEWS.save(); var nb = newsBox(); box.replaceWith(nb); }));
  box.appendChild(t);
  return box;
}
(function(){
  var _m = SCREENS.moodle;
  SCREENS.moodle = function(){
    _m();
    if (!MD.logged()){
      var b = $("main").querySelector(".card .btn.pri.wide");
      if (b){ var r = h("label", { class: "check-row" }, '<input type="checkbox"' + (PREF.get("remember", true) ? " checked" : "") + '><span>تذكرني (تُحفظ كلمة المرور مشفّرة على هاتفك لتجديد الجلسة دون سؤال)</span>'); r.querySelector("input").onchange = function(){ PREF.set("remember", this.checked); }; b.parentNode.insertBefore(r, b); }
      return;
    }
    var m = $("main"), nb = newsBox(); m.insertBefore(nb, m.children[1] || null);
    var last = PREF.get("newsCheckAt", 0);
    if (Date.now() - last > 120000){
      PREF.set("newsCheckAt", Date.now());
      checkNews().then(function(items){ var cur = $("newsBox"); if (cur && CUR && CUR.s === "moodle"){ cur.replaceWith(newsBox()); if (items.length) toast("ما الجديد: " + arNum(items.length) + " عنصر"); } });
    }
    var bx = h("div", { class: "card" }, '<h2>الإشعارات في الخلفية</h2>');
    var r = h("label", { class: "check-row" }, '<input type="checkbox"' + (PREF.get("bgOn", true) ? " checked" : "") + '><span>افحص الجديد كل ساعة وأرسل إشعاراً للهاتف</span>');
    r.querySelector("input").onchange = function(){ PREF.set("bgOn", this.checked); bgSync(); };
    bx.appendChild(r); m.appendChild(bx);
  };
})();
/* إعداد الفحص الدوري في الخلفية (يعمل من أندرويد حتى والتطبيق مغلق) */
function bgSync(){
  if (!(window.MTA && MTA.bgConfig) || !MD.logged()) return;
  if (!PREF.get("bgOn", true)){ MTA.bgDisable(); return; }
  MD.courses().then(function(cs){
    MTA.bgConfig(JSON.stringify({ url: MD.base(), token: MD.st().token, since: Math.floor(PREF.get("newsAt", Date.now()) / 1000), courses: cs.map(function(c){ return { id: c.id, name: c.name }; }), minutes: 60 }));
  });
}
setTimeout(bgSync, 5000);

/* ---------- عرض الصفحات والملفات، وفتح الأنشطة داخل التطبيق ---------- */
var EXT_MIME = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", html: "text/html", htm: "text/html", txt: "text/plain",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", mp4: "video/mp4", mp3: "audio/mpeg", zip: "application/zip" };
function mimeOf(name, m){ var e = (String(name).split(".").pop() || "").toLowerCase(); return (m && m !== "application/octet-stream" && m !== "document/unknown") ? m : (EXT_MIME[e] || m || "application/octet-stream"); }
function tok(u){ return u + (u.indexOf("?") > -1 ? "&" : "?") + "token=" + MD.st().token; }
/* محتوى صفحة الموديل منسّقاً: يُستبدل مسار كل صورة برابطها مع مفتاح الدخول */
function pageContent(md){
  var files = (md.contents || []).filter(function(f){ return f.type === "file"; }), main = files.filter(function(f){ return f.filename === "index.html"; })[0] || files[0];
  if (!main) return Promise.reject(new Error("الصفحة بلا محتوى"));
  return NET.req({ url: tok(main.fileurl) }).then(function(r){
    var html = r.text || "";
    files.forEach(function(f){ if (f === main) return; html = html.split('src="' + f.filename + '"').join('src="' + tok(f.fileurl) + '"').split("src='" + f.filename + "'").join("src='" + tok(f.fileurl) + "'").split('href="' + f.filename + '"').join('href="' + tok(f.fileurl) + '"'); });
    return html;
  });
}
function htmlText(html){ var d = new DOMParser().parseFromString(html, "text/html"); d.querySelectorAll("script,style").forEach(function(x){ x.remove(); }); d.querySelectorAll("br,p,div,li,tr,h1,h2,h3,h4,h5,h6").forEach(function(x){ x.insertAdjacentText("afterend", "\n"); }); return clean(d.body.textContent || ""); }
function showHtml(title, html){
  var fr = h("iframe", { style: "width:100%;height:70vh;border:1px solid var(--line);border-radius:10px;background:#fff", sandbox: "allow-popups" });
  fr.srcdoc = '<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:Tahoma,sans-serif;line-height:1.8;padding:8px}img{max-width:100%;height:auto}table{max-width:100%}</style></head><body>' + html + '</body></html>';
  var b = h("div"); b.appendChild(fr);
  modal(title, b, [{ t: "إغلاق" }]);
}
function lessonFromText(text, name){
  go("upload");
  setTimeout(function(){ var d = document.querySelector("#main details"); if (d) d.open = true; var ta = $("pTxt"); if (ta){ ta.value = text; } toast("اضغط «اقرأ الملف واعرض البطاقات»"); }, 100);
}
function openInApp(url){
  if (!(window.MTA && MTA.openBrowser)){ window.open(url, "_blank"); return; }
  var s = MD.st();
  (s.privatetoken ? MD.ws("tool_mobile_get_autologin_key", { privatetoken: s.privatetoken }).then(function(k){ return k.autologinurl + "?userid=" + s.userid + "&key=" + encodeURIComponent(k.key) + "&urltogo=" + encodeURIComponent(url); }) : Promise.reject())
    .then(function(u){ MTA.openBrowser(u); }, function(){ MTA.openBrowser(url); });
}
/* أزرار العرض تحت كل نشاط حسب نوعه */
function modExtras(md, c, s, bd){
  var cname = c.name, sname = s.name;
  var tools = h("div", { class: "row", style: "margin:-4px 0 8px;margin-inline-start:30px;font-size:13.5px;flex-wrap:wrap" });
  var view = md.url || (MD.base() + "/mod/" + md.modname + "/view.php?id=" + md.id);
  if (md.modname === "page"){
    tools.appendChild(btn("عرض الصفحة", "pri", function(){ busy(true, "يفتح الصفحة…"); pageContent(md).then(function(html){ busy(false); showHtml(md.name, html); }, function(e){ busy(false); alert(e.message); }); }));
    tools.appendChild(btn("أنشئ درساً منها", "", function(){ busy(true, "يجلب نص الصفحة…"); pageContent(md).then(function(html){ busy(false); lessonFromText(htmlText(html), md.name); }, function(e){ busy(false); alert(e.message); }); }));
    tools.appendChild(btn("حفظ في مكتبتي", "", function(){ pageContent(md).then(function(html){ return LIB.add(md.name + ".html", "text/html", btoa(unescape(encodeURIComponent(html))), { course: cname, section: sname }); }).then(function(){ toast("حُفظت الصفحة في مكتبتي"); }, function(e){ alert(e.message); }); }));
  } else if (md.modname === "resource" || md.modname === "folder"){
    (md.contents || []).filter(function(f){ return f.type === "file" && f.fileurl; }).forEach(function(f){
      f.mimetype = mimeOf(f.filename, f.mimetype);
      var line = h("div", { class: "row", style: "width:100%;flex-wrap:wrap" }, '<span class="mut">📄 ' + esc(f.filename) + ' (' + arNum(Math.max(1, Math.round((f.filesize || 0) / 1024))) + ' ك.ب)</span>');
      line.appendChild(btn("عرض", "pri", function(){ LIB.fromMoodle(f, { course: cname, section: sname, view: true }); }));
      line.appendChild(btn("حفظ في مكتبتي", "", function(){ LIB.fromMoodle(f, { course: cname, section: sname }); }));
      tools.appendChild(line);
    });
  } else if (md.modname === "url"){
    var u = (md.contents || [])[0]; if (u && u.fileurl) tools.appendChild(btn("فتح الرابط", "pri", function(){ openLink(u.fileurl); }));
  } else if (md.modname !== "label"){
    tools.appendChild(btn("عرض النشاط", "", function(){ openInApp(view); }));
  }
  if (tools.children.length) bd.appendChild(tools);
}
/* العارض: HTML وأنواع Office وفتح في تطبيق آخر */
(function(){
  var _p = SCREENS.pdfv;
  SCREENS.pdfv = function(arg){
    var item = LIB.meta().filter(function(x){ return x.id === arg.id; })[0]; if (!item){ back(); return; }
    item.mime = mimeOf(item.name, item.mime);
    if (/pdf|image/.test(item.mime)) return _p(arg);
    $("ttl").textContent = item.name; var m = $("main"); m.innerHTML = "";
    var t = h("div", { class: "tools" }); m.appendChild(t);
    BIG.get("lib_" + item.id).then(function(x){
      if (/html|text\/plain/.test(item.mime)){
        var html = decodeURIComponent(escape(atob(x.b64)));
        if (/plain/.test(item.mime)) html = "<pre style='white-space:pre-wrap'>" + esc(html) + "</pre>";
        var fr = h("iframe", { style: "width:100%;height:75vh;border:1px solid var(--line);border-radius:10px;background:#fff", sandbox: "" });
        fr.srcdoc = '<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:Tahoma,sans-serif;line-height:1.8}img{max-width:100%}</style></head><body>' + html + '</body></html>';
        t.appendChild(btn("أنشئ درساً منه", "pri", function(){ lessonFromText(htmlText(html), item.name); }));
        m.appendChild(fr);
      } else m.appendChild(h("p", { class: "mut" }, "يُفتح هذا الملف في تطبيق مناسب على هاتفك."));
      t.appendChild(btn("افتح في تطبيق آخر", /html|plain/.test(item.mime) ? "" : "pri", function(){ if (window.MTA && MTA.openFile) MTA.openFile(item.name, item.mime, x.b64); else LIB.blobOf(item).then(function(b){ fileDialog(b, item.name, item.name); }); }));
      t.appendChild(btn("مشاركة", "", function(){ LIB.blobOf(item).then(function(b){ fileDialog(b, item.name, item.name); }); }));
    });
  };
  /* أنشئ درساً من مكتبتي: لملفات HTML نمرّر النص */
  var _lfl = lessonFromLib;
  lessonFromLib = function(item){
    if (/html|plain/.test(mimeOf(item.name, item.mime))) return BIG.get("lib_" + item.id).then(function(x){ var html = decodeURIComponent(escape(atob(x.b64))); lessonFromText(/plain/.test(item.mime) ? html : htmlText(html), item.name); });
    return _lfl(item);
  };
})();

/* ---------- التقارير المحفوظة: إشعار التحديث (لا يُستبدل شيء تلقائياً) ---------- */
var REP_REPLACE = null;
(function(){
  var _rv = SCREENS.rview;
  SCREENS.rview = function(arg){
    _rv(arg);
    /* تقرير جديد طلبه زر «حدّث» لتقرير محفوظ: يحلّ محلّه بالمعرّف نفسه */
    if (!arg.saved && REP_REPLACE){
      var rid = REP_REPLACE; REP_REPLACE = null; arg.saved = rid; arg.savedAt = arg.at;
      BIG.set("rep_" + rid, { view: arg.view, kind: arg.kind, legend: arg.legend, at: arg.at }).then(function(){ DB.set("savedReps", DB.get("savedReps", []).map(function(y){ return y.id === rid ? Object.assign(y, { at: arg.at, n: arg.view.rows.length }) : y; })); toast("حُدّث التقرير المحفوظ"); });
    }
    var cids = {}; (arg.view.rows || []).forEach(function(r){ if (r.__cid) cids[r.__cid] = 1; });
    var ids = Object.keys(cids).map(Number), at = arg.savedAt || arg.at;
    if (!ids.length || !arg.kind || !at) return;
    var m = $("main"), strip = h("div", { class: "mut", style: "font-size:13px;margin:0 4px 6px" }, "بيانات " + ago(at));
    m.insertBefore(strip, m.firstChild);
    if (Date.now() - at < 60000) return;
    Promise.all(ids.map(function(c){ return MD.updatesSince(c, at).catch(function(){ return []; }); })).then(function(l){
      var n = l.reduce(function(a, b){ return a + b.length; }, 0);
      if (!n){ strip.textContent = "محدّث ✓ – بيانات " + ago(at); return; }
      var a = h("div", { class: "alert" }, "يوجد تحديث لهذا التقرير (" + arNum(n) + " نشاطاً تغيّر، " + ago(at) + ") ");
      a.appendChild(btn("حدّث", "pri", function(){ REP_REPLACE = arg.saved || null; runReport(arg.kind, ids); }));
      m.insertBefore(a, strip.nextSibling);
    });
  };
})();
