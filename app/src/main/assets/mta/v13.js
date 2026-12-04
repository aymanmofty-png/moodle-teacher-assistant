/* ===== v13: الامتحانات من تقرير الموقع، المنتديات الموحدة، تحديث التصحيح، لوحة الإنجاز،
   تسليط الضوء، رفع الكود، سكورم محمي، استيراد المكالمات ===== */

/* ---------- مساعدات التصحيح (تُستدعى من v11b) ---------- */
function suggKey(aid){ return "sg_" + aid; }
var SUGG_MEM = {};
function suggLoad(aid){ if (SUGG_MEM[aid]) return Promise.resolve(SUGG_MEM[aid]); return BIG.get(suggKey(aid)).then(function(m){ SUGG_MEM[aid] = m || {}; return SUGG_MEM[aid]; }, function(){ return {}; }); }
function suggSave(aid, uid, s){ var m = SUGG_MEM[aid] = SUGG_MEM[aid] || {}; m[uid] = { g: s.g, fb: s.fb, why: s.why }; BIG.set(suggKey(aid), m); }
function suggClear(aid, uid){ var m = SUGG_MEM[aid]; if (m && m[uid]){ delete m[uid]; BIG.set(suggKey(aid), m); } }
/* تحديث ذاكرة متابعة الواجبات بعد حفظ درجة، لتظهر صحيحة في قائمة الأسابيع ولوحة الإنجاز */
function atrackSetGrade(cid, aid, uid, grade){
  BIG.get("cv_at" + cid).then(function(c){ if (!c || !c.data) return; c.data.G[aid + ":" + uid] = +grade; return BIG.set("cv_at" + cid, c); }).catch(function(){});
}

/* ---------- زر «← الأسابيع» في شاشتي التصحيح والمنتديات ---------- */
function weeksBackBtn(cid){ return btn("→ الأسابيع الأخرى", "", function(){ weekPicker(cid, CUR && CUR.s === "mforumall" ? "forum" : "grade"); }); }
(function(){
  var _mg = SCREENS.mgrade;
  SCREENS.mgrade = function(arg){ _mg(arg); var cid = arg.courseid || arg.cid; if (!cid) return; var tok = CUR; (function add(n){ if (CUR !== tok) return; var hd = $("main").querySelector(".card"); if (!hd || !document.getElementById("gNote")){ if (n < 60) setTimeout(function(){ add(n + 1); }, 200); return; } if (!hd.querySelector(".weeksBk")){ var b = btn("→ الأسابيع", "", function(){ weekPicker(cid, "grade"); }); b.classList.add("weeksBk"); b.style.marginTop = "6px"; hd.appendChild(b); } })(0); };
})();

/* =========================================================
   ١. المنتديات: شاشة ردّ موحّدة (كل المشاركات في صفحة واحدة)
   ========================================================= */
AREA.mforumall = "";
function forumAwaitKey(cmid){ return "fwait_" + cmid; }
SCREENS.mforumall = function(a){
  var cid = a.cid, cmid = a.cmid, token = CUR;
  $("ttl").textContent = "الرد على المنتدى";
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">جارٍ تحميل مشاركات الطلاب…</p></div>';
  if (!MD.logged()){ m.innerHTML = '<div class="alert">سجّل الدخول إلى الموديل أولاً</div>'; return; }
  var me = MD.st().userid;
  forumsLoad(cid).then(function(fs){
    var mine = fs.filter(function(f){ return f.cmid === cmid; }); if (!mine.length) mine = fs;
    var ds = []; mine.forEach(function(f){ (f.ds || []).forEach(function(d){ ds.push({ fid: f.id, fname: f.name, cmid: f.cmid, did: d.discussion, name: d.name }); }); });
    if (!ds.length){ m.innerHTML = '<div class="card">لا توجد نقاشات في هذا المنتدى بعد.</div>'; return; }
    /* نجلب مشاركات كل نقاش */
    var items = [], done = 0;
    m.querySelector(".mut").textContent = "يقرأ النقاشات (٠ من " + arNum(ds.length) + ")…";
    var ci = 0;
    function next(){
      if (CUR !== token) return;
      if (ci >= ds.length){ render(); return; }
      var d = ds[ci++];
      MD.ws("mod_forum_get_discussion_posts", { discussionid: d.did, sortby: "created", sortdirection: "ASC" }).then(function(r){
        var posts = r.posts || [];
        var repliedParents = {}; posts.forEach(function(p){ if (p.author && p.author.id === me && p.parentid) repliedParents[p.parentid] = true; });
        posts.forEach(function(p){
          var isStudent = !(p.author && p.author.id === me);
          if (!isStudent) return;
          items.push({ d: d, p: p, replied: !!repliedParents[p.id], el: null, mine: posts.filter(function(x){ return x.author && x.author.id === me && x.parentid === p.id; }) });
        });
      }, function(){}).then(function(){ done++; var mu = m.querySelector(".mut"); if (mu) mu.textContent = "يقرأ النقاشات (" + arNum(done) + " من " + arNum(ds.length) + ")…"; next(); });
    }
    next();

    function render(){
      if (CUR !== token) return;
      FSEEN = FSEEN || {}; ds.forEach(function(d){ FSEEN[d.did] = Math.floor(Date.now() / 1000); }); DB.set("fseen", FSEEN);
      var waiting = items.filter(function(x){ return !x.replied; });
      m.innerHTML = "";
      var hd = h("div", { class: "card" }, '<h2>الرد على المنتدى</h2><div class="mut">' + esc(ds[0].fname) + ' • ' + arNum(items.length) + ' مشاركة طالب</div>' +
        '<div class="stat"><div><b style="color:#9a5b00">' + arNum(waiting.length) + '</b><span>تنتظر ردّك</span></div><div><b style="color:#1d6b3a">' + arNum(items.length - waiting.length) + '</b><span>رددتَ عليها</span></div></div>');
      m.appendChild(hd);
      var tools = h("div", { class: "tools" });
      tools.appendChild(weeksBackBtn(cid));
      tools.appendChild(btn("افتح في الموقع", "", function(){ openInApp(MD.base() + "/mod/forum/view.php?id=" + cmid); }));
      hd.appendChild(tools);
      var sb = h("input", { placeholder: "بحث باسم الطالب…", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:6px" }); hd.appendChild(sb);
      var chips = h("div", { class: "row", style: "flex-wrap:wrap;margin-top:6px" }); hd.appendChild(chips);
      var list = h("div"); m.appendChild(list);
      var filt = waiting.length ? "wait" : "all", q = "";
      sb.oninput = function(){ q = this.value.trim(); draw(); };
      function draw(){
        chips.innerHTML = "";
        [["wait", "تنتظر ردّك"], ["all", "الكل"]].forEach(function(k){ var n = items.filter(function(x){ return k[0] === "all" || !x.replied; }).length; var b = h("button", { class: "chip" + (filt === k[0] ? " on" : "") }, k[1] + " " + arNum(n)); b.onclick = function(){ filt = k[0]; draw(); }; chips.appendChild(b); });
        list.innerHTML = "";
        var shown = items.filter(function(x){ return (filt === "all" || !x.replied) && (!q || ((x.p.author && x.p.author.fullname) || "").indexOf(q) > -1); });
        if (!shown.length){ list.appendChild(h("div", { class: "card mut" }, "لا شيء هنا 🎉")); return; }
        var curDisc = null;
        shown.forEach(function(x){
          if (x.d.did !== curDisc){ curDisc = x.d.did; list.appendChild(h("div", { class: "mut", style: "font-weight:700;margin:10px 4px 2px;border-bottom:1px solid var(--line)" }, "💬 " + esc(x.d.name))); }
          list.appendChild(card(x));
        });
      }
      function card(x){
        if (x.el) return x.el;
        var p = x.p;
        var c = h("div", { class: "q", style: "background:" + (x.replied ? "#eef8f1" : "#fff8e6") + ";border:1.5px solid " + (x.replied ? "#b9e0c5" : "#f2d48a") });
        var tag = h("span", { class: "tag" }, x.replied ? "رددتَ ✓" : "تنتظر ردّك");
        var tt = h("div", { class: "qt" }, esc((p.author && p.author.fullname) || "") + " "); tt.appendChild(tag); c.appendChild(tt);
        c.appendChild(h("div", { style: "line-height:1.8;background:#fff;border-radius:8px;padding:6px;margin:4px 0" }, htmlSafe(p.message || "")));
        var ta = h("textarea", { rows: "2", placeholder: "اكتب ردّك…", style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:6px" });
        var stt = h("div", { class: "mut", style: "font-size:12.5px;margin-top:4px" }, x.replied ? "لديك رد سابق على هذه المشاركة" : "");
        var row = h("div", { class: "row", style: "margin-top:6px;flex-wrap:wrap" });
        row.appendChild(btn("رد وانتقل ↓", "pri", function(){ sendReply(x, ta, stt, true); }));
        row.appendChild(btn("رد", "", function(){ sendReply(x, ta, stt, false); }));
        row.appendChild(btn("اقتراح ذكي", "", function(){ busy(true, "يكتب اقتراحاً…"); aiCall([{ text: "موضوع نقاش: " + x.d.name + "\nمشاركة طالب (دون اسمه): " + htmlText(p.message || "") + "\nاكتب رد معلم قصيراً مشجعاً يصحّح الخطأ إن وُجد ويحفّز التفكير، بالعربية الفصحى البسيطة. أخرج JSON: {\"text\":\"الرد\"}" }], { temp: 0.6 }).then(function(r){ busy(false); ta.value = clean(r.text || ""); }, function(e){ busy(false); alert(e.message); }); }));
        c.appendChild(ta); c.appendChild(row); c.appendChild(stt);
        x.el = c; x.el.ta = ta; x.el.stt = stt; x.el.tag = tag; x.el.c = c;
        return c;
      }
      function sendReply(x, ta, stt, goNext){
        var txt = ta.value.trim(); if (!txt){ toast("اكتب ردّاً"); return; }
        stt.textContent = "يُرفع في الخلفية…"; ta.disabled = true;
        /* يُحفظ ويُرفع في الخلفية مع إعادة المحاولة التلقائية */
        TASK.start("رد منتدى: " + ((x.p.author && x.p.author.fullname) || ""), [{ type: "freply", label: (x.p.author && x.p.author.fullname) || "رد", spec: { postid: x.p.id, subject: "رد: " + (x.d.name || ""), message: esc(txt).replace(/\n/g, "<br>") } }], { done: function(o){
          if (o.steps[0].status === "ok"){ x.replied = true; if (x.el){ x.el.tag.textContent = "رددتَ ✓"; x.el.c.style.background = "#eef8f1"; x.el.c.style.borderColor = "#b9e0c5"; stt.textContent = "تم الرد ✓"; } var st = m.querySelector(".stat"); }
          else { ta.disabled = false; stt.textContent = "فشل الرفع، سيعيد المحاولة من شريط العمليات"; }
        } });
        if (goNext){ var cards = list.querySelectorAll(".q"); var cur = x.el; var found = false; for (var i = 0; i < cards.length; i++){ if (found){ var t2 = cards[i].querySelector("textarea"); if (t2 && !t2.disabled){ t2.focus(); t2.scrollIntoView({ block: "center" }); break; } } if (cards[i] === cur) found = true; } }
      }
      draw();
    }
  }).catch(function(e){ if (CUR === token) m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
};
STEPX.freply = function(s){ return MD.ws("mod_forum_add_discussion_post", { postid: s.postid, subject: s.subject, message: s.message }, true).then(function(){ return "أُرسل الرد"; }); };

/* قائمة الأسابيع للتصحيح: تفتح من الذاكرة فوراً ثم تحدّث الأرقام حيّاً من الموقع */
(function(){
  var _wp = weekPicker;
  weekPicker = function(cid, kind){
    if (kind !== "forum"){
      _wp(cid, kind);
      if (kind === "grade"){
        var tok = (weekPicker._t = (weekPicker._t || 0) + 1);
        atrackLoad(cid).then(function(d){ return BIG.set("cv_at" + cid, { t: Date.now(), data: d }); }).then(function(){
          if (weekPicker._t !== tok) return;
          var boxes = document.querySelectorAll("body > .busy.show:not(#busy):not(.task)");
          var open = boxes[boxes.length - 1];
          if (open && /اختر الأسبوع/.test(open.textContent || "")){ closeTop(); _wp(cid, "grade"); }
        }).catch(function(){});
      }
      return;
    }
    MD.contents(cid).then(function(secs){
      var withM = secs.filter(function(s){ return (s.modules || []).some(function(mm){ return mm.modname === "forum"; }); });
      if (!withM.length){ toast("لا توجد منتديات في هذه الشعبة"); return; }
      BIG.get("cv_fo" + cid).then(function(c){ return c && c.data; }).catch(function(){ return null; }).then(function(FO){
        var b = h("div");
        withM.reverse().forEach(function(s){
          var ms = (s.modules || []).filter(function(mm){ return mm.modname === "forum"; });
          var d = h("details", { style: "border:1px solid var(--line);border-radius:12px;padding:4px 10px;margin:6px 0" }, '<summary>' + esc(s.name || "") + ' <span class="mut" style="font-weight:400">(' + arNum(ms.length) + ')</span></summary>');
          if (s.id === PREF.get("selSec_" + cid)) d.open = true;
          ms.forEach(function(md){
            var info = "";
            if (FO){ var f = FO.filter(function(x){ return x.cmid === md.id; })[0]; if (f){ var neu = (f.ds || []).filter(function(x){ return x.timemodified > (FSEEN[x.discussion] || 0); }).length, rep = (f.ds || []).filter(function(x){ return x.numreplies > 0; }).length; info = neu ? '<span class="tag" style="background:#fff3cd;color:#633806">جديد: ' + arNum(neu) + '</span>' : rep ? '<span class="tag">فيه ردود</span>' : '<span class="tag" style="opacity:.7">لا ردود</span>'; } }
            var it = h("button", { class: "list-item", style: "width:100%;text-align:start" }, '<div class="grow"><b>' + esc(md.name) + '</b>' + info + '</div>');
            it.onclick = function(){ closeTop(); go("mforumall", { cid: cid, cmid: md.id }); };
            d.appendChild(it);
          });
          b.appendChild(d);
        });
        modal("الرد على المنتديات: اختر الأسبوع", b, [{ t: "إغلاق" }]);
      });
    }, function(e){ toast(e.message || "تعذّر فتح المنتديات"); });
  };
})();

/* =========================================================
   ٢. لوحة الإنجاز: إطارات، ٣ طلاب في الصف
   ========================================================= */
achieveImg = function(cname, g){
  var S2 = MS();
  var cells = g.l.map(function(u){ return '<div style="background:#fff;border:2px solid ' + S2.soft + ';border-radius:14px;padding:12px 8px;text-align:center;font-weight:800;color:' + S2.ink + ';display:flex;align-items:center;justify-content:center;min-height:70px;word-break:break-word;font-size:20px;line-height:1.35">⭐ ' + esc(u.fullname) + '</div>'; }).join("");
  var html = '<div dir="rtl" style="font-family:Tahoma,Arial;background:' + S2.soft + ';padding:34px;width:1000px;box-sizing:border-box">' +
    '<div style="background:' + S2.pri + ';color:#fff;border-radius:22px;padding:24px;text-align:center;margin-bottom:22px"><div style="font-size:50px">🏆</div><div style="font-size:40px;font-weight:bold">لوحة الشرف</div><div style="font-size:27px;margin-top:6px">' + esc(g.t) + '</div><div style="font-size:21px;opacity:.85;margin-top:4px">' + esc(cname) + '</div></div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">' + cells + '</div>' +
    '<div style="text-align:center;font-size:25px;color:' + S2.acc + ';font-weight:bold;margin-top:22px">بارك الله فيكم، وإلى مزيد من التميز 👏</div>' +
    '<div style="background:' + S2.ink + ';color:#fff;border-radius:14px;padding:12px;text-align:center;font-size:21px;margin-top:16px">المعلم / أ. أيمن المفتي</div></div>';
  htmlImage(html, "لوحة_الإنجاز.png", "لوحة الإنجاز");
};

/* =========================================================
   ٣. تسليط الضوء على أسبوع (أو إزالته) من بطاقة القسم
   ========================================================= */
STEPX.markSec = function(s){ return legacy("/course/view.php?id=" + s.cid + "&marker=" + s.marker).then(function(){ return s.marker ? "سُلّط الضوء" : "أُزيل"; }); };
function toggleHighlight(cid, sectionNum, on){
  busy(true, on ? "يسلّط الضوء…" : "يزيل التمييز…");
  legacy("/course/view.php?id=" + cid + "&marker=" + (on ? sectionNum : 0)).then(function(){ busy(false); MD.clearCache && MD.clearCache(); toast(on ? "سُلّط الضوء على الأسبوع ✓ (الموديل يسمح بأسبوع واحد مميّز)" : "أُزيل التمييز"); if (CUR && CUR.s === "mcourse") SCREENS.mcourse(cid); }, function(e){ busy(false); alert(e.message); });
}
/* زر التمييز مُحقَن مباشرة في بطاقة كل قسم ضمن moodle2.js (toggleHighlight) */

/* =========================================================
   ٤. رفع كود البطاقة مباشرة إلى الموديل (صفحة/واجب/منتدى/اختبار)
   ========================================================= */
function uploadCodeToMoodle(code, title){
  if (!MD.logged()){ toast("سجّل الدخول إلى الموديل أولاً"); return; }
  MD.courses().then(function(cs){
    cs = cs.filter(function(c){ return !EXAM_RE.test(c.name); });
    var tSel = h("select", { class: "btn sm" }, '<option value="page">صفحة</option><option value="assign">واجب</option><option value="forum">منتدى</option>');
    var cWrap = h("div", { style: "margin-top:8px" });
    cs.forEach(function(c){ var l = h("label", { class: "check-row" }, '<input type="checkbox" value="' + c.id + '" data-n="' + esc(c.name) + '"><b>' + esc(c.name) + '</b>'); cWrap.appendChild(l); });
    if (cWrap.querySelectorAll("input").length === 1) cWrap.querySelector("input").checked = true;
    var titleIn = h("input", { value: title || "نشاط", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:6px" });
    var body = h("div", null);
    body.appendChild(h("div", { class: "field" }, '<span>النوع</span>')); body.lastChild.appendChild(tSel);
    body.appendChild(h("p", { class: "mut", style: "margin:4px 0" }, "العنوان:")); body.appendChild(titleIn);
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "الشعب:")); body.appendChild(cWrap);
    body.appendChild(h("p", { class: "mut", style: "font-size:12.5px;margin-top:6px" }, "الكود المنسّق يوضع كمحتوى الصفحة أو وصف الواجب/المنتدى. للاختبار: انسخ الكود يدوياً في وصف الاختبار (أسئلته تُنشأ من بطاقة الاختبار)."));
    modal("ارفع الكود إلى الموديل", body, [{ t: "ارفع", pri: true, fn: function(){
      var sel = [].slice.call(cWrap.querySelectorAll("input:checked")).map(function(i){ return { id: +i.value, name: i.dataset.n }; });
      if (!sel.length){ toast("اختر شعبة"); return false; }
      var mod = tSel.value, nm = titleIn.value || "نشاط";
      var steps = sel.map(function(c){ return { type: "codeup", label: c.name, spec: { cid: c.id, mod: mod, name: nm, code: code } }; });
      TASK.start("رفع الكود: " + nm, steps, { done: function(){ MD.clearCache && MD.clearCache(); } });
    } }, { t: "إلغاء" }]);
  });
}
STEPX.codeup = function(s){
  var sec = 0;
  var o = { intro: s.code, visible: 1, set: {} };
  if (s.mod === "page") return mdAddModule(s.cid, sec, "page", { name: s.name, content: s.code, visible: 1, set: {} }).then(function(){ return "رُفعت الصفحة"; });
  if (s.mod === "forum") return mdAddModule(s.cid, sec, "forum", { name: s.name, intro: s.code, visible: 1, set: {} }).then(function(){ return "رُفع المنتدى"; });
  return mdAddModule(s.cid, sec, "assign", { name: s.name, intro: s.code, visible: 1, set: {} }).then(function(){ return "رُفع الواجب"; });
};
(function(){
  if (typeof copyMenu !== "function") return;
  var _cm = copyMenu;
  copyMenu = function(code, title){
    var plain = htmlText(code), short = (title || plain.split("\n")[0] || "").slice(0, 90);
    modal("انسخ أو ارفع…", h("div", null, '<p class="mut">انسخه ليديك، أو ارفعه مباشرة إلى شعبك.</p>'), [
      { t: "⤴ ارفع إلى الموديل", pri: true, fn: function(){ uploadCodeToMoodle(code, title); } },
      { t: "انسخ الكود المنسّق", fn: function(){ copyText(code); } },
      { t: "انسخ العنوان (نص)", fn: function(){ copyText(short); } },
      { t: "انسخ نصاً عادياً", fn: function(){ copyText(plain); } }]);
  };
})();

/* =========================================================
   ٥. سكورم HTML محمي: بلا رقم هاتف، اسم معلم، كلمة سر، تاريخ انتهاء
   ========================================================= */
function xorEnc(str, key){
  var out = [], k = key || "mta";
  for (var i = 0; i < str.length; i++){ out.push(str.charCodeAt(i) ^ k.charCodeAt(i % k.length)); }
  return out;
}
/* يغلّف صفحة الدرس: المحتوى مشفّر، يُفكّ وقت التشغيل فقط، مع قفل الاسم والانتهاء ومنع النسخ */
scormStandalone = function(html, title){
  var teacher = (typeof SCORM_TEACHER !== "undefined" && SCORM_TEACHER) || PREF.get("teacherName", "المعلم أيمن المفتي");
  var pass = (typeof SCORM_PASS !== "undefined") ? SCORM_PASS : "";
  var exp = (typeof SCORM_EXP !== "undefined") ? SCORM_EXP : 0;
  var stub = '<script>(function(){var D={};window.API={LMSInitialize:function(){return"true"},LMSFinish:function(){return"true"},LMSGetValue:function(k){return D[k]||(k==="cmi.core.student_name"?(localStorage.getItem("stuName")||""):"")},LMSSetValue:function(k,v){D[k]=String(v);return"true"},LMSCommit:function(){return"true"},LMSGetLastError:function(){return"0"},LMSGetErrorString:function(){return""},LMSGetDiagnostic:function(){return""}};window.API_1484_11={Initialize:function(){return"true"},Terminate:function(){return"true"},GetValue:function(k){return D[k]||""},SetValue:function(k,v){D[k]=String(v);return"true"},Commit:function(){return"true"},GetLastError:function(){return"0"},GetErrorString:function(){return""},GetDiagnostic:function(){return""}};window.__SD=D;})();<\/script>';
  var inner = html.replace(/<head>/i, "<head>" + stub);
  var marker = "إعداد " + teacher;
  /* نحقن توقيع المعلم داخل المحتوى، ونتحقق منه عند التشغيل */
  inner = inner.replace(/<\/body>/i, '<div style="text-align:center;padding:14px;color:#888;font:13px Tahoma" id="__sig">' + esc(marker) + '</div></body>');
  var key = "MTA" + (pass || "") + (title || "");
  var enc = xorEnc(inner, key);
  var guardCss = "<style>*{-webkit-user-select:none!important;user-select:none!important}</style>";
  var loader = [
'<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title || "درس") + '</title>' + guardCss + '</head><body style="margin:0;background:#0b0826;color:#fff;font-family:Tahoma">',
'<div id="g" style="min-height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;padding:20px;text-align:center"><div style="font-size:40px">📘</div><div id="msg" style="margin:12px;font-size:18px">جارٍ فتح الدرس…</div></div>',
'<script>',
'var ENC=' + JSON.stringify(enc) + ';',
'var PASS=' + JSON.stringify(pass || "") + ';',
'var EXP=' + (exp ? exp : 0) + ';',
'var TITLE=' + JSON.stringify(title || "") + ';',
'var SIG=' + JSON.stringify(marker) + ';',
'function dec(k){var o="";for(var i=0;i<ENC.length;i++){o+=String.fromCharCode(ENC[i]^k.charCodeAt(i%k.length));}return o;}',
'function boot(){',
'  if(EXP&&Date.now()>EXP){document.getElementById("msg").textContent="انتهت صلاحية هذا الدرس.";return;}',
'  var k="MTA"+PASS+TITLE;var html=dec(k);',
'  if(html.indexOf(SIG)<0){document.getElementById("msg").textContent="الملف تالف أو معدّل.";return;}',
'  document.open();document.write(html);document.close();',
'  document.addEventListener("contextmenu",function(e){e.preventDefault();});',
'}',
'(function(){',
'  if(PASS){var t=prompt("أدخل كلمة سر الدرس:");if(t!==PASS){document.getElementById("msg").textContent="كلمة السر غير صحيحة.";return;}}',
'  boot();',
'})();',
'<\/script></body></html>'
  ].join("\n");
  return loader;
};
/* نافذة مشاركة HTML: اسم المعلم + كلمة السر + تاريخ الانتهاء، بلا رقم هاتف */
var SCORM_TEACHER, SCORM_PASS, SCORM_EXP;
shareScormHtml = function(L, k, mode){
  var nameIn = h("input", { value: PREF.get("teacherName", "المعلم أيمن المفتي"), style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" });
  var passIn = h("input", { placeholder: "اتركها فارغة لفتح الدرس بلا كلمة سر", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:6px" });
  var expChk = h("input", { type: "checkbox" });
  var expIn = h("input", { type: "date", style: "border:1px solid var(--line);border-radius:10px;padding:6px;margin-top:4px" });
  var body = h("div", null);
  body.appendChild(h("p", { class: "mut", style: "margin:2px 0" }, "اسم المعلم (يُقفل داخل الملف):")); body.appendChild(nameIn);
  body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "كلمة السر (اختيارية):")); body.appendChild(passIn);
  var el = h("label", { class: "check-row", style: "margin-top:8px" }); el.appendChild(expChk); el.appendChild(h("b", null, "تاريخ انتهاء")); body.appendChild(el); body.appendChild(expIn);
  body.appendChild(h("p", { class: "mut", style: "font-size:12.5px;margin-top:8px" }, "الدرس يفتح للطالب مباشرة. المحتوى مشفّر لا يُقرأ بمحرر، والتعديل يُعطّل الملف. من يعرف كلمة السر يستطيع فتحه، وخبير قد ينسخ ما يظهر على الشاشة."));
  modal("إنشاء ملف الدرس (HTML)", body, [{ t: mode === "link" ? "أنشئ الرابط" : "أنشئ الملف", pri: true, fn: function(){
    SCORM_TEACHER = nameIn.value.trim() || "المعلم أيمن المفتي";
    if (nameIn.value.trim()) PREF.set("teacherName", nameIn.value.trim());
    SCORM_PASS = passIn.value;
    SCORM_EXP = (expChk.checked && expIn.value) ? new Date(expIn.value + "T23:59:59").getTime() : 0;
    try {
      var x = scormHtmlFor(L, k), name = safeFile(x.title) + ".html";
      if (mode === "file"){ fileDialog(new Blob([x.html], { type: "text/html" }), name, "صفحة الدرس للطلاب"); toast((SCORM_PASS ? "أرسل كلمة السر للطلاب منفصلة عن الملف. " : "") + "يفتحه الطالب بـ Chrome إن لم يُفتح مباشرة", 5000); }
      else shareScormLink(x);
    } finally { SCORM_TEACHER = SCORM_PASS = undefined; SCORM_EXP = 0; }
  } }, { t: "إلغاء" }]);
};
function shareScormLink(x){
  var key = PREF.get("pubKey", "");
  if (!key){ var kk = prompt("الرابط المباشر يحتاج إعداد الخادم مرة واحدة (مخزن KV باسم PAGES وسرّ PUB_KEY). اكتب كلمة PUB_KEY إن جهّزتها:", ""); if (!kk) return; PREF.set("pubKey", kk); key = kk; }
  busy(true, "يرفع الصفحة…");
  NET.req({ method: "POST", url: DEFAULT_SERVER + "/pub", json: { key: key, html: x.html, title: x.title }, noRetry: true }).then(function(r){
    busy(false); var j = {}; try { j = JSON.parse(r.text); } catch(e){}
    if (j.url){ modal("🔗 رابط الدرس للطلاب", h("div", null, '<input readonly dir="ltr" style="width:100%;padding:8px" value="' + esc(j.url) + '">'), [{ t: "انسخ", pri: true, fn: function(){ copyText(j.url); } }, { t: "واتساب", fn: function(){ MTA.openUrl("https://wa.me/?text=" + encodeURIComponent("📚 " + x.title + "\n" + j.url)); } }]); return; }
    if (j.error === "setup") alert("الخادم لم يُجهَّز بعد. استعمل «ملف HTML» الآن.");
    else if (j.error === "key"){ PREF.set("pubKey", ""); alert("كلمة PUB_KEY غير صحيحة."); }
    else alert("تعذّر الرفع: " + (j.error || r.status));
  }, function(e){ busy(false); alert(e.message); });
}

/* =========================================================
   ٦. شاشة الامتحانات الشهرية من تقرير الموقع
   ========================================================= */
var EX_ST = { done: ["أتمّ", "#1d6b3a", "#e8f5ec"], started: ["بدأ ولم يُتمّ", "#9a5b00", "#fff4dc"], none: ["لم يحاول", "#b3261e", "#fde8e6"] };
function examReportUrl(cid){
  return MD.page("/course/view.php?id=" + cid).then(function(r){
    var d = new DOMParser().parseFromString(r.text, "text/html");
    var a = [].slice.call(d.querySelectorAll("a")).filter(function(x){ return /متابعة الامتحانات/.test(x.textContent || ""); })[0];
    if (!a) throw new Error("لم أجد صفحة «متابعة الامتحانات الشهرية» في هذه الشعبة. استخدم «صفحة الموقع».");
    return new URL(a.getAttribute("href"), MD.base() + "/course/").href;
  });
}
function examSelectForm(url){
  return MD.page(url).then(function(r){
    var F = MD.harvest(r, function(f){ return [].slice.call(f.querySelectorAll("select")).some(function(s){ return [].slice.call(s.options).some(function(o){ return /اختبار|الشهر/.test(o.textContent || ""); }); }); });
    var selEl = [].slice.call(F.form.querySelectorAll("select")).filter(function(s){ return [].slice.call(s.options).some(function(o){ return /اختبار|الشهر/.test(o.textContent || ""); }); })[0];
    var opts = [].slice.call(selEl.options).filter(function(o){ return o.value && !/^اختر/.test(clean(o.textContent)); }).map(function(o){ return { v: o.value, t: clean(o.textContent) }; });
    var subBtn = F.form.querySelector('button[type=submit],input[type=submit]');
    return { F: F, selName: selEl.name, opts: opts, subName: subBtn ? subBtn.name : null, url: r.url };
  });
}
function parseStudentTable(doc){
  var tables = [].slice.call(doc.querySelectorAll("table"));
  var tbl = null;
  tables.forEach(function(t){ var hr = t.querySelector("thead tr") || t.querySelector("tr"); if (hr && /رقم الطالب|المحاولات|الحالة/.test(hr.textContent || "")) tbl = t; });
  if (!tbl) return null;
  var hrow = tbl.querySelector("thead tr") || tbl.querySelector("tr");
  var heads = [].slice.call(hrow.children).map(function(th){ return clean(th.textContent); });
  function col(re){ for (var i = 0; i < heads.length; i++) if (re.test(heads[i])) return i; return -1; }
  var ci = { name: col(/الطالب|^الاسم/), id: col(/رقم الطالب|^رقم/), att: col(/المحاولات/), status: col(/الحالة/), grade: col(/الدرجة النهائية|^الدرجة/), pct: col(/نسبة/), date: col(/تاريخ/) };
  var body = tbl.querySelector("tbody") || tbl;
  var trs = [].slice.call(body.querySelectorAll("tr")).filter(function(tr){ return tr !== hrow && tr.children.length >= 2; });
  var rows = [];
  trs.forEach(function(tr){
    var cells = [].slice.call(tr.children).map(function(td){ return clean(td.textContent); });
    var name = ci.name > -1 ? cells[ci.name] : cells[0];
    if (!name || /الإجمالي|المجموع/.test(name)) return;
    var stTxt = ci.status > -1 ? cells[ci.status] : "";
    var att = ci.att > -1 ? digits(cells[ci.att]) : "";
    var cat = /مكتمل|أكمل|أتمّ|أتم/.test(stTxt) ? "done" : /لم يحاول|لم يحل/.test(stTxt) ? "none" : (+att > 0 ? "started" : "none");
    var o = { name: name, id: ci.id > -1 ? digits(cells[ci.id]) : "", att: att, status: stTxt, cat: cat, grade: ci.grade > -1 ? cells[ci.grade] : "", pct: ci.pct > -1 ? cells[ci.pct] : "", date: ci.date > -1 ? cells[ci.date] : "", extra: {} };
    heads.forEach(function(hh, i){ if ([ci.name, ci.id, ci.att, ci.status, ci.grade, ci.pct, ci.date].indexOf(i) < 0 && hh) o.extra[hh] = cells[i]; });
    rows.push(o);
  });
  return { heads: heads, rows: rows };
}
function examDetails(detailUrl){
  var all = [], seen = {};
  function fetchPage(u, depth){
    if (seen[u] || depth > 25) return Promise.resolve();
    seen[u] = 1;
    return MD.page(u).then(function(r){
      var doc = new DOMParser().parseFromString(r.text, "text/html");
      var t = parseStudentTable(doc);
      if (t) all = all.concat(t.rows);
      var links = [].slice.call(doc.querySelectorAll(".paging a, nav.pagination a, .pagination a")).map(function(a){ return new URL(a.getAttribute("href"), r.url).href; }).filter(function(h2){ return /page=/.test(h2) && !seen[h2]; });
      var uniq = []; links.forEach(function(l){ if (uniq.indexOf(l) < 0) uniq.push(l); });
      var c = Promise.resolve(); uniq.forEach(function(l){ c = c.then(function(){ return fetchPage(l, depth + 1); }); });
      return c;
    });
  }
  return fetchPage(detailUrl, 0).then(function(){ return all; });
}
function examRunReport(cid, examV){
  var urlP = examReportUrlCache[cid] ? Promise.resolve(examReportUrlCache[cid]) : examReportUrl(cid).then(function(u){ examReportUrlCache[cid] = u; return u; });
  return urlP.then(function(url){ return examSelectForm(url); }).then(function(S){
    MD.setF(S.F, S.selName, examV);
    return MD.submit(S.F, S.subName).then(function(r){
      var doc = new DOMParser().parseFromString(r.text, "text/html");
      var det = [].slice.call(doc.querySelectorAll("a")).filter(function(a){ return /عرض التفاصيل|تفاصيل الطلبة/.test(a.textContent || ""); })[0];
      if (!det){ var t = parseStudentTable(doc); if (t && t.rows.length) return t.rows; throw new Error("لم أجد تفاصيل الطلبة في التقرير"); }
      return examDetails(new URL(det.getAttribute("href"), r.url).href);
    });
  });
}
var examReportUrlCache = {};
SCREENS.mexams = function(cid){
  if (!cid){ MD.courses().then(function(cs){ cs = cs.filter(function(c){ return !EXAM_RE.test(c.name); }); if (cs.length === 1) go("mexams", cs[0].id); else { var b = h("div"); cs.forEach(function(c){ var it = h("button", { class: "list-item", style: "width:100%;text-align:start" }, '<b>' + esc(c.name) + '</b>'); it.onclick = function(){ go("mexams", c.id); }; b.appendChild(it); }); $("main").innerHTML = ""; $("ttl").textContent = "الامتحانات الشهرية"; var cc = h("div", { class: "card" }, '<h2>اختر الشعبة</h2>'); cc.appendChild(b); $("main").appendChild(cc); } }); return; }
  $("ttl").textContent = "الامتحانات الشهرية";
  logView("core_course_view_course", { courseid: cid });
  var m = $("main"); m.innerHTML = '<div class="card"><p class="mut">يفتح تقرير المتابعة من الموقع…</p></div>';
  var token = CUR;
  examReportUrl(cid).then(function(url){
    examReportUrlCache[cid] = url;
    return examSelectForm(url);
  }).then(function(S){
    if (CUR !== token) return;
    drawExamHome(cid, S.opts);
  }, function(e){
    if (CUR !== token) return;
    m.innerHTML = "";
    var cc = h("div", { class: "card" }, '<div class="alert">' + esc(e.message) + '</div>');
    cc.appendChild(btn("صفحة الموقع", "pri", function(){ siteExamReport(cid); }));
    m.appendChild(cc);
  });
};
function drawExamHome(cid, opts){
  var m = $("main"); m.innerHTML = "";
  var hd = h("div", { class: "card" }, '<h2>📝 الامتحانات الشهرية</h2><p class="mut">اختر الاختبار المركزي لعرض نتائج شعبتك.</p>');
  m.appendChild(hd);
  var sel = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:9px" });
  var last = PREF.get("exLastV_" + cid, "");
  opts.forEach(function(o){ var op = h("option", { value: o.v }, o.t); if (o.v === last) op.selected = true; sel.appendChild(op); });
  hd.appendChild(sel);
  var tools = h("div", { class: "tools" });
  tools.appendChild(btn("اعرض النتائج", "pri", function(){ loadExam(cid, sel.value, sel.options[sel.selectedIndex].textContent, false); }));
  tools.appendChild(btn("حدّث من الموقع", "", function(){ loadExam(cid, sel.value, sel.options[sel.selectedIndex].textContent, true); }));
  tools.appendChild(btn("صفحة الموقع", "", function(){ siteExamReport(cid); }));
  hd.appendChild(tools);
  var out = h("div", { id: "exOut" }); m.appendChild(out);
  /* يفتح آخر اختبار محفوظ فوراً */
  if (last){ BIG.get("cv_exr_" + cid + "_" + last).then(function(c){ if (c && c.data) drawExamRes(cid, last, c.data, c.t); }); }
}
function loadExam(cid, v, label, force){
  PREF.set("exLastV_" + cid, v);
  var out = $("exOut") || $("main");
  if (!force){ BIG.get("cv_exr_" + cid + "_" + v).then(function(c){ if (c && c.data){ drawExamRes(cid, v, c.data, c.t); } else fetchExam(); }).catch(fetchExam); }
  else fetchExam();
  function fetchExam(){
    out.innerHTML = '<div class="card mut">يُنشئ التقرير ويقرأ تفاصيل الطلبة…</div>';
    var token = CUR;
    examRunReport(cid, v).then(function(rows){
      if (CUR !== token) return;
      BIG.set("cv_exr_" + cid + "_" + v, { t: Date.now(), data: { label: label, rows: rows } });
      drawExamRes(cid, v, { label: label, rows: rows }, Date.now());
    }, function(e){ if (CUR === token) out.innerHTML = '<div class="alert">' + esc(e.message) + ' — جرّب «صفحة الموقع».</div>'; });
  }
}
function drawExamRes(cid, v, data, t){
  var out = $("exOut"); if (!out) return;
  var rows = data.rows || [];
  rows.forEach(function(r){ if (!r.cat) r.cat = "none"; });
  var done = rows.filter(function(r){ return r.cat === "done"; }), started = rows.filter(function(r){ return r.cat === "started"; }), none = rows.filter(function(r){ return r.cat === "none"; });
  /* ربط الهواتف */
  rows.forEach(function(r){ if (!r.phones){ var ph = PHONEDIR.find({ id: r.id, name: r.name }); r.phones = ph; } });
  out.innerHTML = "";
  var hd = h("div", { class: "card" }, '<div class="mut">' + esc(data.label || "") + ' • آخر تحديث ' + ago(t) + '</div>' +
    '<div class="stat"><div><b style="color:#1d6b3a">' + arNum(done.length) + '</b><span>أتمّوا</span></div><div><b style="color:#9a5b00">' + arNum(started.length) + '</b><span>بدؤوا ولم يُتمّوا</span></div><div><b style="color:#b3261e">' + arNum(none.length) + '</b><span>لم يحاولوا</span></div><div><b>' + arNum(rows.length) + '</b><span>الطلبة</span></div></div>');
  out.appendChild(hd);
  var pct = rows.length ? Math.round(done.length * 100 / rows.length) : 0;
  hd.appendChild(h("div", { style: "height:10px;border-radius:6px;background:#eee;overflow:hidden;margin-top:6px" }, '<div style="height:100%;width:' + pct + '%;background:#1d6b3a"></div>'));
  /* أزرار */
  var tools = h("div", { class: "tools" });
  var notDone = none.concat(started);
  tools.appendChild(btn("راسل من لم يُتمّ (" + arNum(notDone.length) + ")", "pri", function(){ msgExam(notDone, "متابعة الامتحان: " + data.label); }));
  tools.appendChild(btn("راسل من لم يحاول (" + arNum(none.length) + ")", "", function(){ msgExam(none, "متابعة الامتحان: " + data.label); }));
  tools.appendChild(btn("📞 اتصل بالتالي", "", function(){ importCallsFromExam(none.concat(started), data.label, true); }));
  tools.appendChild(btn("➕ أضف للمكالمات", "", function(){ importCallsFromExam(none.concat(started), data.label, false); }));
  tools.appendChild(btn("أعد كلمات مرور من لم يحاول", "", function(){ pwExam(none); }));
  hd.appendChild(tools);
  var tools2 = h("div", { class: "tools" });
  ["xlsx", "pdf", "image"].forEach(function(f){ tools2.appendChild(btn({ xlsx: "Excel", pdf: "PDF", image: "صورة" }[f], "", function(){ exportExam(f, data, rows); })); });
  hd.appendChild(tools2);
  /* القوائم حسب الحالة */
  [["لم يحاولوا", none, "none"], ["بدؤوا ولم يُتمّوا", started, "started"], ["أتمّوا", done, "done"]].forEach(function(grp){
    if (!grp[1].length) return;
    var st = EX_ST[grp[2]];
    var d = h("details", { style: "border:1px solid var(--line);border-radius:12px;margin:8px 0;padding:4px 10px" }, '<summary style="color:' + st[1] + ';font-weight:700">' + grp[0] + ' (' + arNum(grp[1].length) + ')</summary>');
    if (grp[2] !== "done") d.open = true;
    grp[1].forEach(function(r){
      var it = h("div", { class: "list-item", style: "background:" + st[2] });
      var info = [r.id ? "#" + arNum(r.id) : "", r.grade && r.grade !== "—" ? "الدرجة " + arNum(r.grade) : "", r.pct && r.pct !== "—" ? arNum(r.pct) : "", r.date && r.date !== "—" ? arNum(r.date) : ""].filter(Boolean).join(" • ");
      it.appendChild(h("div", { class: "grow" }, '<b>' + esc(r.name) + '</b><span class="mut">' + esc(info) + '</span>'));
      if (r.phones && r.phones.length){ it.appendChild(btn("📞", "", function(){ callOne(r); })); it.appendChild(btn("💬", "", function(){ msgExam([r], data.label); })); }
      else it.appendChild(h("span", { class: "mut", style: "font-size:12px" }, "لا رقم"));
      d.appendChild(it);
    });
    out.appendChild(d);
  });
  function callOne(r){ if (window.MTA && MTA.openUrl) MTA.openUrl("tel:" + r.phones[0]); importCallsFromExam([r], data.label, false); }
}
function examPeople(list){ return list.map(function(r){ return { name: r.name, id: r.id, uid: null, phone: (r.phones || []).join(" , ") }; }); }
function msgExam(list, title){ var ppl = examPeople(list).filter(function(p){ return p.phone; }); if (!ppl.length){ toast("لا توجد أرقام لهؤلاء الطلاب"); return; } openMessages(ppl, title, { tplKey: "exMsg", tplDef: "السلام عليكم، الطالب {الاسم الأول} لم يُكمل الاختبار الشهري بعد. نرجو حثّه على حلّه قبل انتهاء الموعد. شكراً لتعاونكم." }); }
function pwExam(list){ if (typeof STEPX.pwd !== "function"){ toast("ميزة كلمات المرور غير متاحة"); return; } if (!confirm("إعادة تعيين كلمات مرور " + arNum(list.length) + " طالباً لم يحاولوا؟")) return; TASK.start("كلمات مرور (امتحان)", list.map(function(r){ return { type: "pwd", label: r.name, spec: { id: r.id, name: r.name } }; }), { done: function(){} }); }
function importCallsFromExam(list, label, startCall){
  var withPh = list.filter(function(r){ return r.phones && r.phones.length; });
  if (!withPh.length){ toast("لا توجد أرقام لهؤلاء الطلاب"); return; }
  var name = "متابعة امتحان: " + String(label || "").slice(0, 30);
  var cols = ["الاسم", "رقم الطالب", "الهاتف", "الحالة"];
  var rows = withPh.map(function(r){ return [r.name, r.id || "", (r.phones || [])[0] || "", (EX_ST[r.cat] || EX_ST.none)[0]]; });
  var map = { name: 0, id: 1, phone: 2 };
  var exist = CLASSES.filter(function(c){ return c.name === name; })[0];
  if (exist){ exist.cols = cols; exist.rows = rows; exist.map = map; exist.at = Date.now(); saveClasses(); go("calls", "k" + exist.id); }
  else { var cls = { id: uid(), name: name, cols: cols, rows: rows, map: map, created: Date.now(), at: Date.now(), src: "امتحانات" }; CLASSES.push(cls); saveClasses(); go("calls", "k" + cls.id); }
  toast((startCall ? "ابدأ الاتصال بالتالي. " : "") + "حُفظت القائمة في «كشف: " + name + "»", 4000);
}
function exportExam(fmt, data, rows){
  var cols = ["الطالب", "رقم الطالب", "المحاولات", "الحالة", "الدرجة", "النسبة", "التاريخ"];
  var exrows = rows.map(function(r, i){ return { __id: "e" + i, "الطالب": r.name, "رقم الطالب": arNum(r.id || ""), "المحاولات": arNum(r.att || ""), "الحالة": r.status || EX_ST[r.cat][0], "الدرجة": arNum(r.grade || "—"), "النسبة": arNum(r.pct || "—"), "التاريخ": arNum(r.date || "—") }; });
  exportTable(fmt, "متابعة الامتحان: " + (data.label || ""), new Date().toLocaleDateString("ar"), cols, exrows, function(r){ var rr = rows[+r.__id.slice(1)]; return rr.cat === "done" ? "green" : rr.cat === "started" ? "yellow" : "red"; }, []);
}

/* =========================================================
   ٨. تقرير الامتحانات الشهرية ضمن شاشة التقارير
   ========================================================= */
(function(){
  if (typeof SCREENS.mreports !== "function") return;
  var _r = SCREENS.mreports;
  SCREENS.mreports = function(){
    _r();
    var token = CUR;
    setTimeout(function(){ if (CUR !== token) return; var first = $("main").querySelector(".card"); if (!first || first.querySelector(".exRep")) return;
      var c = h("div", { class: "card" }, '<h2>متابعة الامتحانات الشهرية</h2><p class="mut">نتائج الاختبارات المركزية لشعبتك: من أتمّ ومن لم يحاول، مع المراسلة والتصدير.</p>');
      c.classList.add("exRep");
      c.appendChild(btn("افتح متابعة الامتحانات", "pri", function(){ go("mexams"); }));
      $("main").insertBefore(c, $("main").children[1] || null);
    }, 200);
  };
})();
