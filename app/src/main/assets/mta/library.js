/* ===== مكتبتي: ملفات الموديل داخل التطبيق، عارض PDF، إنشاء درس من ملف ===== */
var LIB = (function(){
  function meta(){ return DB.get("lib", []); }
  function saveMeta(l){ DB.set("lib", l); }
  function add(name, mime, b64, info){
    var id = uid(), item = Object.assign({ id: id, name: name, mime: mime || "application/octet-stream", size: Math.round(b64.length * 0.75), added: Date.now() }, info || {});
    delete item.view;
    return BIG.set("lib_" + id, { b64: b64 }).then(function(){ var l = meta(); l.push(item); saveMeta(l); return item; });
  }
  function fromMoodle(f, info){
    var ex = meta().filter(function(x){ return x.name === f.filename && x.size && Math.abs(x.size - (f.filesize || 0)) < 64; })[0];
    if (ex){ if (info && info.view) view(ex); else toast("الملف موجود في مكتبتي"); return Promise.resolve(ex); }
    busy(true, "يُنزّل «" + f.filename + "»…");
    return NET.req({ url: f.fileurl + (f.fileurl.indexOf("?") > -1 ? "&" : "?") + "token=" + MD.st().token, binary: true }).then(function(r){
      if (!r.b64 || r.status >= 400) throw new Error("تعذّر تنزيل الملف (" + r.status + ")");
      return add(f.filename, f.mimetype, r.b64, { course: info && info.course, section: info && info.section });
    }).then(function(item){ busy(false); toast("حُفظ في مكتبتي: " + item.name); if (info && info.view) view(item); return item; }, function(e){ busy(false); alert(e.message); });
  }
  function blobOf(item){ return BIG.get("lib_" + item.id).then(function(x){ if (!x) throw new Error("الملف غير موجود"); return b64Blob(x.b64, item.mime); }); }
  function view(item){ go("pdfv", { id: item.id }); }
  function pick(cb){
    var l = meta(), b = h("div");
    if (!l.length) b.appendChild(h("p", { class: "mut" }, "مكتبتك فارغة. نزّل ملفات من أقسام الموديل بزر «حفظ في مكتبتي»، أو أضف ملفاً من هاتفك في شاشة مكتبتي."));
    l.slice().reverse().forEach(function(x){ var it = h("button", { class: "list-item", style: "width:100%;text-align:start" }, '<div class="grow"><b>' + esc(x.name) + '</b><span class="mut">' + esc([x.course, x.section].filter(Boolean).join(" • ")) + '</span></div>'); it.onclick = function(){ closeTop(); cb(x); }; b.appendChild(it); });
    modal("اختر من مكتبتي", b);
  }
  return { meta: meta, saveMeta: saveMeta, add: add, fromMoodle: fromMoodle, blobOf: blobOf, view: view, pick: pick };
})();

SCREENS.library = function(){
  $("ttl").textContent = "مكتبتي";
  var m = $("main"); m.innerHTML = "";
  var c = h("div", { class: "card" }, '<h2>أضف ملفاً من الهاتف</h2>');
  var lab = h("label", { class: "drop" }, '<input type="file" accept="application/pdf,image/*"><div style="font-weight:700">اختر ملفاً</div><div class="mut">أو نزّل ملفات الموديل من أقسام المقرر بزر «حفظ في مكتبتي»</div>');
  lab.querySelector("input").onchange = function(e){ var f = e.target.files[0]; if (!f) return; busy(true, "يُضاف…"); blobToB64(f).then(function(b){ return LIB.add(f.name, f.type, b, { course: "من الهاتف" }); }).then(function(){ busy(false); SCREENS.library(); }); };
  c.appendChild(lab); m.appendChild(c);
  var l = LIB.meta(), groups = {};
  l.forEach(function(x){ var g = x.course || "أخرى"; (groups[g] = groups[g] || []).push(x); });
  if (!l.length) m.appendChild(h("div", { class: "card" }, '<p class="mut">مكتبتك فارغة.</p>'));
  Object.keys(groups).forEach(function(g){
    var box = h("div", { class: "card" }, '<h2>' + esc(g) + '</h2>');
    groups[g].slice().reverse().forEach(function(x){
      var it = h("div", { class: "list-item", style: "flex-wrap:wrap" }, '<div class="grow"><b>' + esc(x.name) + '</b><span class="mut">' + esc(x.section || "") + ' • ' + arNum(Math.max(1, Math.round(x.size / 1024))) + ' ك.ب</span></div>');
      it.appendChild(btn("عرض", "pri", function(){ LIB.view(x); }));
      if (/pdf|image/.test(x.mime)) it.appendChild(btn("أنشئ درساً منه", "pri", function(){ lessonFromLib(x); }));
      it.appendChild(btn("مشاركة", "", function(){ LIB.blobOf(x).then(function(b){ fileDialog(b, x.name, x.name); }); }));
      it.appendChild(btn("حذف", "", function(){ if (!confirm("حذف «" + x.name + "» من مكتبتي؟")) return; LIB.saveMeta(LIB.meta().filter(function(y){ return y.id !== x.id; })); BIG.del("lib_" + x.id); it.remove(); }));
      box.appendChild(it);
    });
    m.appendChild(box);
  });
};

/* عارض الملفات: PDF بالصفحات والتكبير */
SCREENS.pdfv = function(arg){
  var item = LIB.meta().filter(function(x){ return x.id === arg.id; })[0]; if (!item){ back(); return; }
  $("ttl").textContent = item.name;
  var m = $("main"); m.innerHTML = "";
  var bar = h("div", { class: "tools", style: "position:sticky;top:64px;z-index:5;background:var(--bg);padding:6px 0" });
  var zoom = PREF.get("pdfZoom", 1), pages = h("div", { style: "overflow-x:auto" });
  bar.appendChild(btn("تكبير +", "", function(){ zoom = Math.min(3, zoom + 0.25); PREF.set("pdfZoom", zoom); render(); }));
  bar.appendChild(btn("تصغير −", "", function(){ zoom = Math.max(0.5, zoom - 0.25); PREF.set("pdfZoom", zoom); render(); }));
  if (/pdf|image/.test(item.mime)) bar.appendChild(btn("أنشئ درساً منه", "pri", function(){ lessonFromLib(item); }));
  bar.appendChild(btn("مشاركة", "", function(){ LIB.blobOf(item).then(function(b){ fileDialog(b, item.name, item.name); }); }));
  m.appendChild(bar); m.appendChild(pages);
  var n = 0, key = "v_" + item.id;
  function render(){
    pages.innerHTML = "";
    var w = Math.round((m.clientWidth || 380) * zoom);
    for (var i=0;i<n;i++){ (function(i){
      var ph = h("div", { style: "width:" + w + "px;min-height:" + Math.round(w * 1.4) + "px;background:#fff;margin:0 auto 10px;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.12);display:flex;align-items:center;justify-content:center" }, '<span class="mut">صفحة ' + arNum(i+1) + '…</span>');
      pages.appendChild(ph);
      var io = new IntersectionObserver(function(es){ if (!es[0].isIntersecting) return; io.disconnect();
        NET.call("pdfPage", [key, i, Math.min(2400, Math.round(w * (window.devicePixelRatio || 2)))]).then(function(r){ if (r && r.b64){ ph.innerHTML = ""; ph.style.minHeight = ""; ph.appendChild(h("img", { src: "data:image/jpeg;base64," + r.b64, style: "width:100%;display:block;border-radius:8px" })); } else ph.innerHTML = '<span class="mut">تعذّر عرض الصفحة</span>'; });
      }, { rootMargin: "600px" });
      io.observe(ph);
    })(i); }
  }
  if (/image/.test(item.mime)){ LIB.blobOf(item).then(function(b){ pages.appendChild(h("img", { src: URL.createObjectURL(b), style: "width:" + (100 * zoom) + "%;border-radius:8px" })); }); return; }
  if (!/pdf/.test(item.mime)){ pages.appendChild(h("p", { class: "mut" }, "هذا النوع يُفتح بزر «مشاركة» في تطبيق مناسب.")); return; }
  if (!(window.MTA && MTA.pdfLoad)){ LIB.blobOf(item).then(function(b){ pages.appendChild(h("iframe", { src: URL.createObjectURL(b), style: "width:100%;height:75vh;border:0" })); }); return; }
  busy(true, "يفتح الملف…");
  BIG.get("lib_" + item.id).then(function(x){ return NET.call("pdfLoad", [key, x.b64]); }).then(function(r){ busy(false); if (!r || r.error){ alert("تعذّر فتح الملف: " + ((r && r.error) || "")); return; } n = r.pages; render(); }, function(e){ busy(false); alert(e.message); });
};

/* إنشاء درس من ملف في المكتبة */
function lessonFromLib(item){
  LIB.blobOf(item).then(function(b){
    go("upload");
    var f = null; try { f = new File([b], item.name, { type: item.mime }); } catch(e){ f = b; f.name = item.name; }
    UP.files = [f]; UP.libId = item.id;
    var fl = $("fList"); if (fl) fl.innerHTML = "من مكتبتي: " + esc(item.name);
    toast("اضغط «اقرأ الملف واعرض البطاقات»");
  });
}
/* زر «اختر من مكتبتي» في شاشة الدرس الجديد */
(function(){
  var _u = SCREENS.upload;
  SCREENS.upload = function(){
    _u();
    var dz = $("dz"); if (!dz) return;
    var b = h("button", { class: "btn wide", style: "margin-top:8px" }, "اختر من مكتبتي");
    b.onclick = function(){ LIB.pick(function(item){ lessonFromLib(item); }); };
    dz.parentNode.insertBefore(b, dz.nextSibling);
    $("fIn").addEventListener("change", function(){ UP.libId = null; });
  };
  /* ربط الدرس بملفه، وحفظ ملف PDF المرفوع من الهاتف في المكتبة تلقائياً */
  var _l = SCREENS.lesson;
  SCREENS.lesson = function(id){
    var L = lessonById(id);
    if (L && !L.fileId && UP && UP.files && UP.files.length === 1 && Date.now() - L.created < 300000 && !UP._linked){
      UP._linked = true;
      if (UP.libId){ L.fileId = UP.libId; saveLessons(); }
      else { var f = UP.files[0]; if (/pdf|image/.test(f.type || "")) blobToB64(f).then(function(b){ return LIB.add(f.name, f.type, b, { course: "ملفات الدروس", section: L.name }); }).then(function(it){ L.fileId = it.id; saveLessons(); if (CUR && CUR.s === "lesson" && CUR.a === id) SCREENS.lesson(id); }); }
    }
    _l(id);
    L = lessonById(id); if (!L) return;
    var head = $("main").querySelector(".card .row:last-child");
    if (head){
      if (L.fileId && LIB.meta().some(function(x){ return x.id === L.fileId; })) head.appendChild(btn("ملف الدرس", "pri", function(){ LIB.view({ id: L.fileId }); }));
      else head.appendChild(btn("اربط ملفاً من مكتبتي", "", function(){ LIB.pick(function(it){ L.fileId = it.id; saveLessons(); SCREENS.lesson(id); }); }));
    }
  };
})();
