/* ===========================================================================
   shell.js — الهيكل الكامل: بوابة تفعيل + أدوار + شريط سفلي + ألوان + لوحات
   يُحمّل أخيراً. يغلّف go() ويضيف التنقّل دون كسر الشاشات القائمة.
   =========================================================================== */
(function(){
  "use strict";
  var P = window.PREF, GO = window.go, S = window.S;
  function pget(k, d){ try { return P.get(k, d); } catch(e){ return d; } }
  function pset(k, v){ try { P.set(k, v); } catch(e){} }
  function role(){ return pget("role", ""); }
  function activated(){ return pget("activated", "") === "1"; }

  /* ---------- ألوان جديدة + تنسيق الشريط ---------- */
  var CSS = [
    ":root{--pri:#0F6E56;--pri2:#148468;--acc:#C9A24A;--navy:#13324A}",
    ".top{background:#0F6E56!important;box-shadow:inset 0 -3px 0 #C9A24A}",
    "html[data-role=manager] .top{background:#1F3A63!important}",
    ".btn.pri{background:linear-gradient(135deg,#0F6E56,#148468)!important;border-color:transparent!important}",
    ".btn.acc{background:linear-gradient(135deg,#C9A24A,#dbb968)!important;border-color:transparent!important;color:#3a2a06!important}",
    ".chip.on{background:#0F6E56!important;color:#fff!important;border-color:transparent!important}",
    "body{padding-bottom:76px!important}",
    "#navBar{position:fixed;left:0;right:0;bottom:0;height:68px;background:#fff;border-top:1px solid #e3e8ee;display:flex;z-index:40;box-shadow:0 -2px 14px rgba(20,30,40,.08)}",
    "#navBar button{flex:1;border:0;background:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:#8a949e;font-family:inherit;font-size:11.5px;font-weight:700;padding:6px 2px}",
    "#navBar button .ni{width:24px;height:24px;display:flex;align-items:center;justify-content:center}",
    "#navBar button.on{color:#0F6E56}",
    "#navBar button.on .pill{background:#E1F5EE}",
    "#navBar button .pill{padding:3px 14px;border-radius:13px}",
    "html[data-theme=dark] #navBar{background:#1f1e3c;border-top-color:#302e55}",
    ".top{display:block!important}",
    ".top .hdctl{display:flex;align-items:center;justify-content:space-between;gap:8px}",
    ".top .hdbrand{display:flex;align-items:center;gap:6px;margin-bottom:7px}",
    ".top .hdbrand .snm{font-size:11.5px;color:#fff;font-weight:600;opacity:.95}",
    "#main .tiles .tile:last-child:nth-child(odd){grid-column:1/-1}",
    ".ov{position:fixed;inset:0;z-index:200;background:#F2F4F7;overflow:auto;display:flex;flex-direction:column}",
    "html[data-theme=dark] .ov{background:#14132a}"
  ].join("\n");
  var st = document.createElement("style"); st.id = "shellCss"; st.textContent = CSS; document.head.appendChild(st);

  /* ---------- أيقونات ---------- */
  function ic(name){
    var m = {
      home:'<svg viewBox="0 0 24 24" width="23" height="23" fill="currentColor"><path d="M11.3 3.3a1 1 0 0 1 1.4 0l7.9 7.2A1 1 0 0 1 20 12h-1v7a1 1 0 0 1-1 1h-4v-6h-4v6H6a1 1 0 0 1-1-1v-7H4a1 1 0 0 1-.6-1.5z"/></svg>',
      chart:'<svg viewBox="0 0 24 24" width="23" height="23" fill="currentColor"><rect x="4" y="11" width="4" height="9" rx="1.2"/><rect x="10" y="4" width="4" height="16" rx="1.2"/><rect x="16" y="14" width="4" height="6" rx="1.2"/></svg>',
      msg:'<svg viewBox="0 0 24 24" width="23" height="23" fill="currentColor"><path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-4 3.3A.6.6 0 0 1 4 20.8V5a1 1 0 0 1 1-1z"/></svg>',
      school:'<svg viewBox="0 0 24 24" width="23" height="23" fill="currentColor"><path d="M12 3.2 1.6 8.4a.6.6 0 0 0 0 1.1L4 10.7v4.6c0 .5.3.9.7 1.2C6.2 17.4 9 18.5 12 18.5s5.8-1.1 7.3-2c.4-.3.7-.7.7-1.2v-4.6l2-1v5.3a1 1 0 1 0 2 0V9.4a.6.6 0 0 0-.3-.9z"/></svg>',
      lock:'<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#5DCAA5" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
    };
    return m[name] || "";
  }

  /* ---------- الشريط السفلي ---------- */
  var TABS = [
    { id: "dash", t: "الرئيسية", i: "home" },
    { id: "repTab", t: "التقارير", i: "chart" },
    { id: "msgTab", t: "الرسائل", i: "msg" },
    { id: "myschool", t: "مدرستي", i: "school" },
    { id: "lessonsHub", t: "دروسي", i: "books", dev: true }
  ];
  function isDev(){ return pget("isDev", "") === "1"; }
  function rebuildNav(){ var n = document.getElementById("navBar"); if (n) n.remove(); buildNav(); updateNav(); }
  function buildNav(){
    if (document.getElementById("navBar")) return;
    var nav = document.createElement("div"); nav.id = "navBar";
    TABS.forEach(function(tb){
      var b = document.createElement("button"); b.setAttribute("data-tab", tb.id);
      b.innerHTML = '<span class="ni pill">' + ic(tb.i) + '</span><span>' + tb.t + '</span>';
      b.onclick = function(){ window.go(tb.id); };
      nav.appendChild(b);
    });
    document.body.appendChild(nav);
  }
  var TABOF = { dash: "dash", repTab: "repTab", admin: "repTab", msgTab: "msgTab", excall: "msgTab", myschool: "myschool", classes: "myschool", studentdb: "myschool", lessonsHub: "lessonsHub", library: "lessonsHub", lesson: "lessonsHub", upload: "lessonsHub", scormEdit: "lessonsHub", pdfv: "lessonsHub", prep: "lessonsHub" };
  var DEVTABS = { lessonsHub: 1 };
  function updateNav(){
    try { enhanceHeader(); } catch(e){}
    var nav = document.getElementById("navBar"); if (!nav) return;
    var cur = (window.CUR && window.CUR.s) || "";
    var active = TABOF[cur] || "";
    var dev = isDev();
    [].forEach.call(nav.children, function(b){ var id = b.getAttribute("data-tab"); b.classList.toggle("on", id === active); if (DEVTABS[id]) b.style.display = dev ? "" : "none"; });
    nav.style.display = (activated() && role()) ? "flex" : "none";
    try { document.documentElement.setAttribute("data-role", role() || ""); } catch(e){}
  }

  /* غلاف go() */
  window.go = function(screen, arg, noPush){ GO(screen, arg, noPush); try { updateNav(); } catch(e){} };

  /* ---------- شاشات التبويبات ---------- */
  function tile(label, sub, color, fn){
    var b = h("button", { class: "tile", style: "background:" + color + ";color:#fff" }, '<b>' + esc(label) + '</b><small>' + esc(sub) + '</small>');
    b.onclick = fn; return b;
  }
  function summaryCard(){
    var s = null; try { s = window.MTAX && MTAX.roleSummary && MTAX.roleSummary(); } catch(e){}
    if (!s) return null;
    function st(v, l, bg, c){ return '<div style="flex:1;background:' + bg + ';border-radius:12px;padding:11px 5px;text-align:center"><b style="font-size:20px;font-weight:800;color:' + c + '">' + v + '</b><div style="font-size:11px;color:#55616d">' + l + '</div></div>'; }
    var c = h("div", { class: "card" });
    if (s.role === "teacher"){
      c.innerHTML = '<h2>' + esc(s.label) + (s.multi ? " (وأخرى)" : "") + '</h2><div style="display:flex;gap:8px">' +
        st(AR(s.comp) + "٪", "الإكمال", "#E3F4EE", "#0F6E56") + st(AR(s.att) + "٪", "المحاولة", "#E7ECF5", "#1F3A63") + st(s.rank ? AR(s.rank) : "—", "الترتيب", "#F7EFD9", "#9c7a1e") + '</div>';
    } else {
      c.innerHTML = '<h2>ملخّص المدرسة</h2><div style="display:flex;gap:8px">' +
        st(AR(s.students), "طالب", "#E7ECF5", "#1F3A63") + st(AR(s.comp) + "٪", "متوسط الإكمال", "#E3F4EE", "#0F6E56") + st(AR(s.sections), "شعبة", "#F7EFD9", "#9c7a1e") + '</div>';
    }
    return c;
  }
  function AR(n){ try { return arNum(n); } catch(e){ return String(n); } }
  SCREENS.dash = function(){
    $("ttl").textContent = "الرئيسية";
    NAV = []; $("bBack").classList.add("hidden");
    var m = $("main"); m.innerHTML = "";
    var mgr = role() === "manager";
    var tt = role() === "teacher" ? "مرحباً، " + esc(pget("teacherName", "أستاذ")) : "لوحة إدارة المدرسة";
    m.appendChild(h("div", { class: "card" }, '<h2>' + tt + '</h2><p class="mut">أدواتك في الأسفل: التقارير · الرسائل · مدرستي.</p>'));
    try { if (window.MTAX && MTAX.tasksCard) MTAX.tasksCard(m); } catch(e){}
    var sc = summaryCard(); if (sc) m.appendChild(sc);
    var g = h("div", { class: "card" }, '<h2>وصول سريع</h2>');
    var ti = h("div", { class: "tiles" });
    if (mgr){
      ti.appendChild(tile("تقارير المدير", "مستوى المدرسة", "#1F3A63", function(){ go("admin"); }));
      ti.appendChild(tile("مدرستي", "الفصول والمعلمون", "#0F6E56", function(){ go("myschool"); }));
      ti.appendChild(tile("الرسائل", "تواصل واتصال", "#8A4B12", function(){ go("msgTab"); }));
      ti.appendChild(tile("الموديل الرسمي", "فتح المنصة", "#534AB7", function(){ go("moodle"); }));
    } else {
      ti.appendChild(tile("تقريري", "متابعة شعبتي", "#0F6E56", function(){ go("repTab"); }));
      ti.appendChild(tile("الرسائل", "أولياء الأمور", "#8A4B12", function(){ go("msgTab"); }));
      ti.appendChild(tile("الموديل الرسمي", "فتح المنصة", "#534AB7", function(){ go("moodle"); }));
    }
    g.appendChild(ti); m.appendChild(g);
    var st2 = h("div", { class: "card" });
    st2.appendChild(btn("الإعدادات", "wide", function(){ go("settings"); }));
    if (role()) st2.appendChild(btn("تبديل الدور / تسجيل الخروج", "wide", function(){ pset("role", ""); pset("teacherSecs", "[]"); applyRoleAttr(); roleOverlay(); }));
    m.appendChild(st2);
  };
  SCREENS.lessonsHub = function(){
    if (!isDev()){ try { go("dash"); } catch(e){} return; }
    $("ttl").textContent = "دروسي";
    NAV = []; $("bBack").classList.add("hidden");
    var m = $("main"); m.innerHTML = "";
    m.appendChild(h("div", { class: "card" }, '<h2>دروسي</h2><p class="mut">مساحة تحضير الدروس الخاصة بك: إنشاء، بطاقات بالذكاء، خطة، سكورم، والكود الجاهز للنسخ. تعمل محليًّا على جهازك.</p>'));
    var g = h("div", { class: "card" }, '<h2>وصول سريع</h2>');
    var ti = h("div", { class: "tiles" });
    ti.appendChild(tile("إنشاء درس جديد", "من ملف أو نصّ", "#0F6E56", function(){ go("upload"); }));
    ti.appendChild(tile("مكتبتي والدروس", "ملفات ومصادر", "#534AB7", function(){ go("library"); }));
    ti.appendChild(tile("درس من PDF (صفحات محدّدة)", "اختر صفحات الملف", "#8A4B12", function(){ pdfRangePicker(); }));
    g.appendChild(ti); m.appendChild(g);
    var LS = (typeof LESSONS !== "undefined" && LESSONS) ? LESSONS.slice().sort(function(a, b){ return (b.created || 0) - (a.created || 0); }) : [];
    var lc = h("div", { class: "card" }, '<h2>دروسي المحفوظة (' + AR(LS.length) + ')</h2>');
    if (!LS.length) lc.appendChild(h("p", { class: "mut" }, "لا دروس محفوظة بعد — ابدأ بإنشاء درس."));
    LS.forEach(function(L){
      var row = h("div", { style: "display:flex;gap:8px;align-items:center;border-bottom:1px solid #eef1f5;padding:8px 0" });
      var ready = 0; try { ready = (typeof CARDS !== "undefined" ? CARDS : []).filter(function(d){ return L.cards && L.cards[d.k] && L.cards[d.k].data; }).length; } catch(e){}
      row.appendChild(h("div", { style: "flex:1" }, '<div style="font-weight:700;font-size:14.5px">' + esc(L.name) + '</div><div class="mut" style="font-size:12px">' + AR(ready) + ' بطاقة جاهزة</div>'));
      var open = h("button", { class: "btn sm pri" }, "فتح"); open.onclick = function(){ go("lesson", L.id); }; row.appendChild(open);
      lc.appendChild(row);
    });
    m.appendChild(lc);
  };
  function pdfRangeFor(item){
    if (!/pdf/.test(item.mime || "")){ toast("ملف غير PDF — يُفتح كاملاً"); lessonFromLib(item); return; }
    var body = h("div");
    body.appendChild(h("p", { class: "mut" }, "ملف: " + esc(item.name) + "\nحدّد نطاق الصفحات الذي سيُبنى منه الدرس (اتركه فارغاً لكل الملف)."));
    var r = h("div", { style: "display:flex;gap:8px;align-items:center;justify-content:center;margin:8px 0" });
    var f = h("input", { type: "number", min: "1", placeholder: "من", style: "width:90px;text-align:center;border:1px solid var(--line);border-radius:8px;padding:8px;direction:ltr" });
    var t = h("input", { type: "number", min: "1", placeholder: "إلى", style: "width:90px;text-align:center;border:1px solid var(--line);border-radius:8px;padding:8px;direction:ltr" });
    r.appendChild(h("span", null, "من")); r.appendChild(f); r.appendChild(h("span", null, "إلى")); r.appendChild(t);
    body.appendChild(r);
    modal("صفحات الدرس", body, [{ t: "أنشئ الدرس", pri: true, fn: function(){
      var from = parseInt(f.value, 10) || 0, to = parseInt(t.value, 10) || 0;
      lessonFromPdfRange(item, from, to); return true;
    } }, { t: "الملف كامل", fn: function(){ lessonFromLib(item); return true; } }, { t: "إلغاء" }]);
  }
  function pdfRangePicker(){ LIB.pick(pdfRangeFor); }
  /* استقبال ملف PDF نزّله المستخدم بنفسه من الموديل (عبر فتح بواسطة/مشاركة) — لا يتّصل التطبيق بالموديل */
  window.onSharedPdf = function(name, b64){
    if (!b64){ return; }
    try { busy(true, "يستقبل الملف…"); } catch(e){}
    LIB.add(name || "ملف.pdf", "application/pdf", b64, { course: "من الموديل (يدوي)" }).then(function(it){
      try { busy(false); } catch(e){}
      if (isDev()){ try { go("lessonsHub"); } catch(e){} setTimeout(function(){ try { pdfRangeFor(it); } catch(e){} }, 240); }
      else { try { toast("أُضيف إلى المكتبة: " + (name || "ملف")); go("library"); } catch(e){} }
    }, function(){ try { busy(false); } catch(e){} try { alert("تعذّر استقبال الملف"); } catch(e){} });
  };
  function lessonFromPdfRange(item, from, to){
    if (!(window.MTA && MTA.pdfLoad)){ toast("يُفتح الملف كاملاً هنا"); lessonFromLib(item); return; }
    busy(true, "يجهّز الصفحات المحدّدة…");
    var key = "rng_" + item.id;
    BIG.get("lib_" + item.id).then(function(x){ return NET.call("pdfLoad", [key, x.b64]); }).then(function(r){
      if (!r || r.error){ busy(false); alert("تعذّر فتح الملف: " + ((r && r.error) || "")); return; }
      var n = r.pages, a = from > 0 ? Math.min(from, n) : 1, b = to > 0 ? Math.min(to, n) : n; if (b < a){ var tmp = a; a = b; b = tmp; }
      var idxs = []; for (var i = a; i <= b; i++) idxs.push(i - 1);
      Promise.all(idxs.map(function(i){ return NET.call("pdfPage", [key, i, 1600]).then(function(p){ return p && p.b64 ? p.b64 : null; }, function(){ return null; }); })).then(function(b64s){
        busy(false);
        var files = []; b64s.forEach(function(b64, i){ if (!b64) return; try { var bin = atob(b64), arr = new Uint8Array(bin.length); for (var j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j); files.push(new File([arr], "صفحة_" + AR(a + i) + ".jpg", { type: "image/jpeg" })); } catch(e){} });
        if (!files.length){ alert("تعذّر تجهيز الصفحات"); return; }
        go("upload");
        setTimeout(function(){ try { UP.files = files; UP.libId = null; } catch(e){} var fl = $("fList"); if (fl) fl.innerHTML = "صفحات " + AR(a) + "–" + AR(b) + " من: " + esc(item.name); toast("اضغط «اقرأ الملف واعرض البطاقات»"); }, 140);
      });
    }, function(e){ busy(false); alert(e.message); });
  }
  SCREENS.repTab = function(){ if (role() === "teacher") go("myreport"); else go("admin"); };
  SCREENS.msgTab = function(){
    try { if (SCREENS.classes){ SCREENS.classes(); $("ttl").textContent = "الرسائل"; return; } } catch(e){}
    var m = $("main"); m.innerHTML = ""; $("ttl").textContent = "الرسائل";
    m.appendChild(h("div", { class: "card" }, '<p class="mut">لا توجد بيانات طلاب بعد.</p>'));
  };
  function applyRoleAttr(){ try { document.documentElement.setAttribute("data-role", role() || ""); } catch(e){} }

  /* الموقع الرسمي: فتح مباشر بلا أتمتة (التزاماً بتعميم الأونروا) */
  function openLink(u){ try { if (window.MTA && MTA.openUrl) { MTA.openUrl(u); return; } } catch(e){} try { window.open(u, "_blank"); } catch(e){} }
  SCREENS.moodle = function(){
    $("ttl").textContent = "الموقع الرسمي";
    var m = $("main"); m.innerHTML = "";
    var c1 = h("div", { class: "card", style: "border-inline-start:5px solid #0F6E56" });
    c1.innerHTML = '<h2>الموديل الرسمي</h2><p class="mut">افتح المنصّة الرسمية مباشرة. التطبيق لا يدخل الموديل ولا ينفّذ عليه أي عملية آلية.</p>';
    c1.appendChild(btn("فتح موقع الموديل الرسمي", "pri wide", function(){ openLink(pget("moodleUrl", "https://elearning.unrwa.org")); }));
    m.appendChild(c1);
    var c2 = h("div", { class: "card" });
    c2.innerHTML = '<h2>KeepLearning</h2><p class="mut">موقع التعلّم المساند — مصادر ودروس.</p>';
    c2.appendChild(btn("فتح موقع KeepLearning", "wide", function(){ openLink(pget("keepUrl", "https://keeplearning.unrwa.org/gaza/")); }));
    m.appendChild(c2);
  };

  /* ترويسة الشعار الموحّدة */
  var CREST = '<svg width="15" height="15" viewBox="0 0 24 24"><path fill="#C9A24A" d="M12 2l2.5 6.5L21 9l-5 4.5L17.5 21 12 17l-5.5 4L8 13.5 3 9l6.5-.5z"/></svg>';
  function enhanceHeader(){
    var top = document.querySelector(".top"); if (!top || top.getAttribute("data-enh")) { updateBrand(); return; }
    top.setAttribute("data-enh", "1");
    var ctl = document.createElement("div"); ctl.className = "hdctl";
    while (top.firstChild) ctl.appendChild(top.firstChild);
    var brand = document.createElement("div"); brand.className = "hdbrand";
    brand.innerHTML = CREST + '<span class="snm"></span>';
    top.appendChild(brand); top.appendChild(ctl);
    updateBrand();
  }
  function updateBrand(){ var e = document.querySelector(".top .snm"); if (!e) return; var nm = pget("schoolName", ""); e.textContent = nm || "مساعد المعلّم"; }

  /* إعدادات المعلّم: المدرسة · المادة · صيغة الأرقام · سطر الاعتماد */
  var origSettings = SCREENS.settings;
  SCREENS.settings = function(first){
    origSettings(first);
    if (first) return;
    var m = $("main");
    var c = h("div", { class: "card" }, '<h2>المدرسة والمخرجات</h2>');
    c.appendChild(h("div", { class: "lbl", style: "font-size:12px;color:#1F3A63;font-weight:700;margin:2px 0 6px" }, "اسم المدرسة (يظهر في الترويسة والمخرجات)"));
    var sch = h("input", { value: pget("schoolName", ""), placeholder: "مثال: مدرسة العلوم", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:10px" });
    sch.oninput = function(){ pset("schoolName", sch.value.trim()); updateBrand(); };
    c.appendChild(sch);
    var subs = []; try { subs = (window.MTAX && MTAX.subjects && MTAX.subjects()) || []; } catch(e){}
    if (subs.length){
      c.appendChild(h("div", { class: "lbl", style: "font-size:12px;color:#1F3A63;font-weight:700;margin:2px 0 6px" }, "مادتي"));
      var sub = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:10px" });
      sub.appendChild(h("option", { value: "" }, "كل المواد"));
      subs.forEach(function(x){ sub.appendChild(h("option", { value: x }, x)); });
      sub.value = pget("teacherSubject", ""); sub.onchange = function(){ pset("teacherSubject", sub.value); };
      c.appendChild(sub);
    }
    c.appendChild(h("div", { class: "lbl", style: "font-size:12px;color:#1F3A63;font-weight:700;margin:2px 0 6px" }, "صيغة أرقام الهاتف في المخرجات"));
    var fmt = pget("repPhoneFmt", "inline");
    var chips = h("div", { style: "display:flex;gap:8px;margin-bottom:10px" });
    function chip(val, label){ var b = h("button", { class: "chip" + (fmt === val ? " on" : ""), style: "border-radius:18px;padding:7px 13px;font-family:inherit;font-weight:600;border:1px solid #e0e5ec;background:" + (fmt === val ? "#0F6E56" : "#EEF1F5") + ";color:" + (fmt === val ? "#fff" : "#334") }, label); b.onclick = function(){ fmt = val; pset("repPhoneFmt", val); [].forEach.call(chips.children, function(x){ x.style.background = "#EEF1F5"; x.style.color = "#334"; }); b.style.background = "#0F6E56"; b.style.color = "#fff"; }; return b; }
    chips.appendChild(chip("inline", "متجاورة بفاصل /")); chips.appendChild(chip("stacked", "كلٌّ في سطر"));
    c.appendChild(chips);
    var hp = pget("hidePhones", "") === "1";
    var hpWrap = h("label", { style: "display:flex;align-items:center;gap:9px;margin-bottom:10px;font-size:13px;color:#334" });
    var hpBox = h("input", { type: "checkbox", style: "width:18px;height:18px" }); hpBox.checked = hp;
    hpBox.onchange = function(){ pset("hidePhones", hpBox.checked ? "1" : ""); };
    hpWrap.appendChild(hpBox); hpWrap.appendChild(h("span", null, "إخفاء أرقام الهواتف في المخرجات (للصور المنشورة للطلبة)"));
    c.appendChild(hpWrap);
    c.appendChild(h("div", { class: "lbl", style: "font-size:12px;color:#1F3A63;font-weight:700;margin:2px 0 6px" }, "سطر اعتماد إضافي في المخرجات (اختياري)"));
    var cr = h("input", { value: pget("repCredit", ""), placeholder: "اتركه فارغاً — ويظهر مربّي الشعبة تلقائياً", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:10px" });
    cr.oninput = function(){ pset("repCredit", cr.value); };
    c.appendChild(cr);
    m.appendChild(c);
    /* مدخل المطوّر: سطر عادي يفتح نافذة المفتاح فقط بعد ٦ ضغطات متتالية سريعة (إيماءة سرّية) */
    var dc = h("div", { class: "card", style: "text-align:center" });
    var ver = h("div", { style: "color:#aab2bd;font-size:12px;cursor:default;user-select:none;padding:4px" }, "رفيق المعلّم — إعداد المعلّم أيمن المفتي");
    var taps = 0, lastTap = 0;
    ver.onclick = function(){ var now = Date.now(); if (now - lastTap > 1500) taps = 0; lastTap = now; taps++; if (taps >= 6){ taps = 0; var k = prompt("مفتاح المطوّر:"); if (k == null) return; if (k === masterKey()) devScreen(); else toast("مفتاح غير صحيح"); } };
    dc.appendChild(ver); m.appendChild(dc);
  };

  /* ---------- بوابة التفعيل ---------- */
  function masterKey(){ return pget("devMaster", "mofty2026"); }
  function actCodes(){ try { return JSON.parse(pget("actCodes", "[]")); } catch(e){ return []; } }
  function devUrl(){ return (window.S && S.server) || (typeof DEFAULT_SERVER !== "undefined" ? DEFAULT_SERVER : ""); }
  function srvActivate(code, cb){
    var url = devUrl(); if (!url){ cb(null); return; }
    try {
      NET.req({ method: "POST", noRetry: true, url: url, json: { act: 1, action: "activate", code: code, device: deviceId() } }).then(function(r){
        var b = r && (r.body != null ? r.body : r.json); try { cb(typeof b === "string" ? JSON.parse(b) : b); } catch(e){ cb(null); }
      }, function(){ cb(null); });
    } catch(e){ cb(null); }
  }
  function deviceId(){ var d = pget("deviceId", ""); if (!d){ d = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); pset("deviceId", d); } return d; }

  function activationOverlay(){
    var ov = h("div", { class: "ov", style: "background:#13201F;align-items:center;justify-content:center;padding:24px;text-align:center" });
    ov.innerHTML = '<div style="margin-bottom:10px">' + ic("lock") + '</div>' +
      '<div style="color:#fff;font-size:21px;font-weight:800">تفعيل التطبيق</div>' +
      '<div style="color:#8FB9AE;font-size:13px;margin:6px 0 18px">هذا التطبيق خاص — أدخل كود التفعيل</div>';
    var inp = h("input", { placeholder: "كود التفعيل", style: "width:100%;max-width:320px;text-align:center;font-size:18px;letter-spacing:2px;padding:12px;border-radius:12px;border:1px solid #2C4A45;background:#1C2E2C;color:#fff;direction:ltr" });
    ov.appendChild(inp);
    var msg = h("div", { style: "color:#E0A94E;font-size:13px;min-height:18px;margin:10px 0" }); ov.appendChild(msg);
    var go2 = h("button", { class: "btn pri", style: "width:100%;max-width:320px;padding:13px;font-size:16px;font-weight:800" }, "تفعيل");
    ov.appendChild(go2);
    go2.onclick = function(){
      var code = inp.value.trim(); if (!code){ msg.textContent = "أدخل الكود"; return; }
      msg.style.color = "#8FB9AE"; msg.textContent = "جارٍ التحقّق…";
      srvActivate(code, function(r){
        if (r && r.ok){ pset("activated", "1"); pset("actToken", code); pset("actChecked", String(Date.now())); ov.remove(); boot(); return; }
        if (actCodes().indexOf(code) > -1){ pset("activated", "1"); pset("actToken", code); pset("actChecked", String(Date.now())); ov.remove(); boot(); return; }
        msg.style.color = "#E0A94E"; msg.textContent = (r && r.error) || "كود غير صحيح أو لا يوجد اتصال";
      });
    };
    var dev = h("div", { style: "color:#3a4c48;font-size:12px;margin-top:26px" }, "أنا المطوّر");
    dev.onclick = function(){ var k = prompt("مفتاح المطوّر:"); if (k && k === masterKey()){ pset("isDev", "1"); ov.remove(); devScreen(); } };
    ov.appendChild(dev);
    document.body.appendChild(ov);
  }

  function devScreen(){
    var ov = h("div", { class: "ov", style: "background:#0E1512;color:#fff;padding:18px" });
    var hd = h("div", { style: "display:flex;align-items:center;gap:10px;margin-bottom:14px" });
    hd.innerHTML = '<div style="font-size:18px;font-weight:800">شاشة المطوّر</div>';
    ov.appendChild(hd);
    ov.appendChild(btn("تفعيل هذا الجهاز الآن", "pri wide", function(){ pset("activated", "1"); pset("actChecked", String(Date.now())); ov.remove(); boot(); }));
    ov.appendChild(btn("فتح الدروس والبطاقات (مطوّر)", "wide", function(){ pset("isDev", "1"); ov.remove(); if (!activated()) pset("activated", "1"); try { rebuildNav(); } catch(e){} try { go(role() ? "lessonsHub" : "home"); } catch(e){} }));
    ov.appendChild(btn(isDev() ? "إخفاء تبويب «دروسي»" : "إظهار تبويب «دروسي»", "wide", function(){ pset("isDev", isDev() ? "" : "1"); try { rebuildNav(); } catch(e){} ov.remove(); devScreen(); }));
    ov.appendChild(h("p", { class: "mut", style: "margin:12px 0 4px;color:#8FB9AE" }, "أكواد التفعيل (محلية — للمزامنة عبر الخادم ارفعها):"));
    var list = h("div", { style: "margin:8px 0" });
    function render(){ list.innerHTML = ""; var cs = actCodes();
      if (!cs.length) list.appendChild(h("div", { style: "color:#5E6E6A;font-size:13px" }, "لا أكواد بعد."));
      cs.forEach(function(c, i){ var row = h("div", { style: "display:flex;justify-content:space-between;align-items:center;background:#15201C;border:1px solid #24352F;border-radius:10px;padding:8px 12px;margin-bottom:6px" });
        row.innerHTML = '<span dir="ltr" style="font-weight:800;letter-spacing:1px">' + esc(c) + '</span>';
        var del = h("button", { class: "btn sm" }, "حذف"); del.onclick = function(){ var a = actCodes(); a.splice(i, 1); pset("actCodes", JSON.stringify(a)); render(); };
        row.appendChild(del); list.appendChild(row);
      });
    }
    render(); ov.appendChild(list);
    ov.appendChild(btn("+ توليد كود جديد", "wide", function(){ var c = Math.random().toString(36).slice(2, 6).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(); var a = actCodes(); a.push(c); pset("actCodes", JSON.stringify(a)); render(); }));
    ov.appendChild(h("p", { class: "mut", style: "margin:14px 0 4px;color:#8FB9AE" }, "مفتاح المطوّر:"));
    var mk = h("input", { value: masterKey(), style: "width:100%;padding:8px;border-radius:8px;border:1px solid #24352F;background:#15201C;color:#fff;direction:ltr" });
    mk.oninput = function(){ pset("devMaster", mk.value.trim()); };
    ov.appendChild(mk);
    ov.appendChild(btn("إغلاق", "wide", function(){ ov.remove(); boot(); }));
    document.body.appendChild(ov);
  }

  /* ---------- اختيار الدور ---------- */
  function roleOverlay(){
    var nav = document.getElementById("navBar"); if (nav) nav.style.display = "none";
    var ov = h("div", { class: "ov", style: "padding:22px;justify-content:center" });
    ov.appendChild(h("div", { style: "text-align:center;font-size:22px;font-weight:800;color:var(--ink)" }, "من أنت؟"));
    ov.appendChild(h("div", { style: "text-align:center;font-size:13px;color:var(--mut);margin-bottom:16px" }, "يحدّد ما تراه في التطبيق"));
    function opt(title, sub, color, fn){ var b = h("button", { class: "tile", style: "background:" + color + ";color:#fff;max-width:none;width:100%;align-items:flex-end;padding:18px;margin-bottom:10px;min-height:0" }, '<b style="font-size:17px">' + title + '</b><small>' + sub + '</small>'); b.onclick = fn; return b; }
    ov.appendChild(opt("مدير المدرسة", "المدرسة كاملة • يحمي الدخول برمز", "#1F3A63", function(){
      var pin = pget("adminPin", ""); if (pin){ var e = prompt("رمز المدير:"); if (e !== pin){ toast("رمز خاطئ"); return; } }
      pset("role", "manager"); ov.remove(); boot(); go("dash");
    }));
    ov.appendChild(opt("معلم في مدرسة", "يدخل بكوده — يرى شعبه فقط", "#0F6E56", function(){ ov.remove(); if (SCREENS.__teacherLogin) SCREENS.__teacherLogin(); else { pset("role", "teacher"); boot(); go("dash"); } }));
    ov.appendChild(opt("معلم مستقل", "يستورد تقرير شعبته بنفسه", "#534AB7", function(){ pset("role", "solo"); ov.remove(); boot(); go("dash"); }));
    document.body.appendChild(ov);
  }

  /* ---------- الإقلاع ---------- */
  function boot(){
    if (!activated()){ activationOverlay(); return; }
    buildNav();
    if (!role()){ roleOverlay(); return; }
    updateNav();
    if (!window.CUR || window.CUR.s === "home" || window.CUR.s === "settings") { try { go("dash"); } catch(e){} }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else setTimeout(boot, 60);

  /* زر الرجوع العلوي: إن لم يكن هناك سجلّ تنقّل، يعود للوحة الرئيسية بدل ألّا يفعل شيئاً */
  function robustBack(){
    try { if (window.NAV && NAV.length){ var p = NAV.pop(); if (p){ go(p.s, p.a, true); return; } } } catch(e){}
    try { go(role() === "teacher" ? "myschool" : "dash"); } catch(e){ try { go("dash"); } catch(_){} }
  }
  function wireBack(){ var bb = document.getElementById("bBack"); if (bb){ bb.onclick = robustBack; } }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function(){ setTimeout(wireBack, 200); }); else setTimeout(wireBack, 200);
})();
