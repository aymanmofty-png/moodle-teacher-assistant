/* ===== الإصدار ١١ (أ): قراءة الكشوف الصعبة، «كشوفي» الموحّدة، دليل الهواتف ===== */

/* ---------- التعرّف على صف العناوين والأعمدة ---------- */
var HEAD_RE = /(اسم|هوي|جوال|هاتف|موبايل|تلفون|ميلاد|رقم|الشعب|الصف|^م$|^ت$|^الرقم$|name|phone|mobile|id)/i;
var JUNK_RE = /(المجموع|مجموع|التوقيع|توقيع|مدير المدرسة|المعلم المسؤول|المرشد|ختم|عدد الطلاب)/;
function cellKind(v){
  var s = String(v == null ? "" : v).trim(); if (!s) return "";
  var d = digits(s);
  if (splitPhones(s).length && /^(\+?0{0,2}97[02])?0?5\d{8}$/.test(d)) return "phone";
  if (splitPhones(s).length >= 2 && d.length >= 18) return "phone";
  if (/^\d{9}$/.test(d) && d === s.replace(/\s/g, "")) return "id";
  if (/[؀-ۿ]/.test(s) && s.split(/\s+/).length >= 2 && !/\d/.test(s)) return "name";
  return "";
}
function smartTable(rows){
  rows = rows.map(function(r){ return (r || []).map(function(x){ return x == null ? "" : String(x); }); });
  var best = -1, bs = 0;
  for (var i = 0; i < Math.min(rows.length, 20); i++){
    var r = rows[i], ne = r.filter(function(x){ return x.trim(); });
    if (ne.length < 2) continue;
    var sc = ne.filter(function(x){ return HEAD_RE.test(normAr(x.trim())) && x.length < 40; }).length * 3 + (ne.every(function(x){ return !cellKind(x); }) ? 1 : 0);
    if (sc > bs){ bs = sc; best = i; }
  }
  if (best < 0){ for (i = 0; i < Math.min(rows.length, 20); i++){ if (rows[i].filter(function(x){ return x.trim(); }).length >= 2){ best = i; break; } } }
  return tableAt(rows, Math.max(0, best));
}
function tableAt(rows, hi){
  var head = rows[hi] || [], w = Math.max.apply(null, rows.map(function(r){ return r.length; }).concat([head.length, 1]));
  var cols = []; for (var c = 0; c < w; c++){ var nm = String(head[c] || "").trim() || ("عمود " + (c + 1)); while (cols.indexOf(nm) > -1) nm += "*"; cols.push(nm); }
  var data = rows.slice(hi + 1).filter(function(r){ var ne = r.filter(function(x){ return String(x).trim(); }); return ne.length >= 2 && !JUNK_RE.test(r.join(" ")); })
    .map(function(r){ var o = {}; cols.forEach(function(c, j){ o[c] = r[j] == null ? "" : String(r[j]); }); return o; });
  /* نحذف الأعمدة الفارغة تماماً */
  var keep = cols.filter(function(c){ return data.some(function(r){ return String(r[c]).trim(); }); });
  data = data.map(function(r){ var o = {}; keep.forEach(function(c){ o[c] = r[c]; }); return o; });
  return { cols: keep, rows: data, head: hi, raw: rows };
}
function contentMap(t, map){
  map = Object.assign({}, map);
  var kinds = {};
  t.cols.forEach(function(c){
    var vals = t.rows.slice(0, 40).map(function(r){ return r[c]; }).filter(function(v){ return String(v).trim(); });
    if (!vals.length) return;
    var cnt = {}; vals.forEach(function(v){ var k = cellKind(v); if (k) cnt[k] = (cnt[k] || 0) + 1; });
    Object.keys(cnt).forEach(function(k){ if (cnt[k] / vals.length >= 0.5) kinds[c] = k; });
  });
  var used = function(c){ return [map.name, map.first, map.last, map.id, map.phone, map.phone2, map.birth].indexOf(c) > -1; };
  /* نصحّح الأعمدة التي اختارتها العناوين خطأً، ونكمل الناقص من المحتوى */
  if (map.phone && kinds[map.phone] !== "phone" && t.cols.some(function(c){ return kinds[c] === "phone"; })){ map.phone = null; }
  t.cols.forEach(function(c){ var k = kinds[c]; if (!k || used(c)) return;
    if (k === "phone"){ if (!map.phone) map.phone = c; else if (!map.phone2) map.phone2 = c; }
    else if (k === "id" && !map.id) map.id = c;
    else if (k === "name" && !map.name && !map.first) map.name = c; });
  Object.keys(map).forEach(function(k){ if (!map[k]) delete map[k]; });
  return map;
}
function sheetSig(cols){ return cols.map(function(c){ return normAr(c); }).join("|"); }
function buildSheet(rows, name, hi){
  var t = hi == null ? smartTable(rows) : tableAt(rows, hi), sig = sheetSig(t.cols), saved = PREF.get("maps", {})[sig];
  var map = saved ? Object.assign({}, saved) : contentMap(t, guessMap(t.cols));
  var students = t.rows.filter(function(r){ var s = stuInfo({ map: map }, r); return s.full && s.full.trim(); }).length;
  return { name: name, t: t, map: map, sig: sig, students: students, ok: students >= 1 && !!(map.name || map.first), raw: rows };
}

/* ---------- شاشة الاستيراد: أوراق متعددة + معاينة + تعديل الأعمدة ---------- */
var MAPLBL = [["name","الاسم الكامل"],["first","الاسم الأول"],["last","العائلة"],["id","الهوية"],["phone","الجوال ١"],["phone2","الجوال ٢"],["birth","تاريخ الميلاد"]];
function importSheets(src, then){
  var inp = h("input", { type: "file", accept: ".xlsx,.xls,.csv,.txt" });
  inp.onchange = function(){
    var f = inp.files[0]; if (!f) return;
    busy(true, "يقرأ الكشف…");
    readSheetFile(f).then(function(sheets){
      busy(false);
      var base = f.name.replace(/\.[^.]+$/, "");
      var list = sheets.filter(function(s){ return s.rows && s.rows.length; }).map(function(s){ return buildSheet(s.rows, sheets.length > 1 ? base + " – " + s.name : base); });
      if (!list.length) throw new Error("لم أجد بيانات في الملف.");
      reviewSheets(list, src, then);
    }).catch(function(e){ busy(false); alert(e.message + (/xls/i.test(f.name) ? "\nإن تكرر الخطأ: افتح الملف في Excel أو Google Sheets واحفظه بصيغة .xlsx" : "")); });
  };
  inp.click();
}
function reviewSheets(list, src, then){
  var b = h("div");
  b.appendChild(h("p", { class: "mut" }, "تعرّف التطبيق على الأوراق التالية. الورقة التي ليست كشف طلاب غير محددة. اضغط «الأعمدة» لتصحيح صف العناوين أو أي عمود."));
  list.forEach(function(s){ s.on = s.ok; });
  var box = h("div"); b.appendChild(box);
  function draw(){
    box.innerHTML = "";
    list.forEach(function(s){
      var r = h("div", { class: "list-item", style: "flex-wrap:wrap" }), cb = h("input", { type: "checkbox" }); cb.checked = s.on; cb.onchange = function(){ s.on = cb.checked; };
      var m = s.map;
      r.appendChild(cb);
      r.appendChild(h("div", { class: "grow" }, '<b>' + esc(s.name) + '</b><span class="mut">' + arNum(s.students) + ' طالباً • ' + MAPLBL.filter(function(k){ return m[k[0]]; }).map(function(k){ return k[1] + ": «" + esc(m[k[0]]) + "»"; }).join(" • ") + (m.phone ? "" : ' • <b style="color:#b3261e">بلا عمود جوال</b>') + '</span>'));
      r.appendChild(btn("الأعمدة", "", function(){ mapEditor(s, draw); }));
      box.appendChild(r);
    });
  }
  draw();
  modal("الكشوف في الملف", b, [{ t: "احفظ في كشوفي", pri: true, fn: function(){
    var sel = list.filter(function(s){ return s.on; }); if (!sel.length){ toast("لم تحدد ورقة"); return false; }
    var saved = [];
    sel.forEach(function(s){ saved.push(saveKashf(s.name, s.t.cols, s.t.rows, s.map, src || "مرفوع", { raw: s.raw, head: s.t.head })); });
    var maps = PREF.get("maps", {}); sel.forEach(function(s){ maps[s.sig] = s.map; }); PREF.set("maps", maps);
    PHONEDIR.reset(); if (typeof refreshPhones === "function") refreshPhones();
    toast("حُفظ " + arNum(saved.length) + " كشفاً في كشوفي");
    if (then) then(saved);
  } }, { t: "إلغاء" }]);
}
function mapEditor(s, redraw){
  var b = h("div"), hs = h("select", { style: "width:100%" });
  s.raw.slice(0, 20).forEach(function(r, i){ var txt = r.filter(function(x){ return String(x).trim(); }).slice(0, 4).join(" | "); hs.appendChild(h("option", { value: i }, "الصف " + arNum(i + 1) + ": " + esc(txt.slice(0, 60) || "(فارغ)"))); });
  hs.value = String(s.t.head);
  var w = h("label", { class: "field" }, '<span>صف العناوين</span>'); w.appendChild(hs); b.appendChild(w);
  var sels = h("div"); b.appendChild(sels);
  var prev = h("div", { style: "overflow:auto;font-size:13px" }); b.appendChild(prev);
  function drawSel(){
    sels.innerHTML = "";
    MAPLBL.forEach(function(k){ var sl = h("select"); sl.appendChild(h("option", { value: "" }, "—")); s.t.cols.forEach(function(c){ var ex = (s.t.rows[0] || {})[c]; sl.appendChild(h("option", { value: c }, esc(c) + (ex ? " (" + esc(String(ex).slice(0, 18)) + ")" : ""))); }); sl.value = s.map[k[0]] || ""; sl.onchange = function(){ if (sl.value) s.map[k[0]] = sl.value; else delete s.map[k[0]]; drawPrev(); };
      var ww = h("label", { class: "field" }, '<span>' + k[1] + '</span>'); ww.appendChild(sl); sels.appendChild(ww); });
    drawPrev();
  }
  function drawPrev(){
    var rows = s.t.rows.slice(0, 5).map(function(r){ var x = stuInfo({ map: s.map }, r); return '<tr><td>' + esc(x.full) + '</td><td>' + esc(x.id) + '</td><td dir="ltr">' + esc(x.phone) + '</td></tr>'; }).join("");
    prev.innerHTML = '<b>معاينة أول ٥ طلاب</b><table class="tbl" style="width:100%"><tr><th>الاسم</th><th>الهوية</th><th>الجوال</th></tr>' + rows + '</table>';
  }
  hs.onchange = function(){ var n = buildSheet(s.raw, s.name, +hs.value); s.t = n.t; s.map = n.map; s.sig = n.sig; s.students = n.students; drawSel(); };
  drawSel();
  modal("أعمدة: " + s.name, b, [{ t: "تم", pri: true, fn: function(){ s.students = s.t.rows.filter(function(r){ return stuInfo({ map: s.map }, r).full; }).length; s.on = true; redraw(); } }]);
}

/* ---------- «كشوفي»: مكان واحد لكل كشف ---------- */
function saveKashf(name, cols, rows, map, src, extra){
  var same = CLASSES.filter(function(c){ return c.name === name; })[0];
  if (same && confirm("في كشوفي كشف بالاسم «" + name + "».\nموافق = تحديث الكشف القديم\nإلغاء = حفظه كنسخة جديدة")){
    same.cols = cols; same.rows = rows; same.map = map; same.src = src; same.at = Date.now(); saveClasses(); return same;
  }
  var cls = { id: uid(), name: same ? name + " (" + new Date().toLocaleDateString("ar") + ")" : name, cols: cols, rows: rows, map: map, created: Date.now(), at: Date.now(), src: src };
  CLASSES.push(cls); saveClasses();
  BIG.set("orig_" + cls.id, { cols: cols, rows: rows, map: map });
  return cls;
}
(function(){
  var _sv = saveClasses;
  saveClasses = function(){ try { _sv(); } catch(e){ alert("مساحة الحفظ امتلأت. احذف بعض الكشوف القديمة من كشوفي."); } PHONEDIR.reset(); };
  /* التصدير يحفظ في كشوفي أيضاً */
  var _ex = exportTable;
  exportTable = function(fmt, title, sub, cols, rows, rowColor, legend){
    _ex(fmt, title, sub, cols, rows, rowColor, legend);
    try {
      if (rows && rows.length && rows.length <= 3000 && cols.some(function(c){ return /اسم|الطالب/.test(c); })){
        var clean2 = rows.map(function(r){ var o = {}; cols.forEach(function(c){ o[c] = r[c] == null ? "" : String(r[c]); }); return o; });
        var same = CLASSES.filter(function(c){ return c.name === title && c.src === "مُصدَّر"; })[0];
        if (same){ same.cols = cols; same.rows = clean2; same.at = Date.now(); saveClasses(); }
        else { var cls = { id: uid(), name: title, cols: cols, rows: clean2, map: contentMap({ cols: cols, rows: clean2 }, guessMap(cols)), created: Date.now(), at: Date.now(), src: "مُصدَّر" }; CLASSES.push(cls); saveClasses(); }
      }
    } catch(e){}
  };
})();
var SRC_COL = { "مرفوع": ["#E1F5EE","#085041"], "من الموديل": ["#EEEDFE","#3C3489"], "مُصدَّر": ["#E6F1FB","#0C447C"], "مُكوَّن": ["#FAEEDA","#633806"] };
(function(){
  var _st = SCREENS.students;
  SCREENS.students = function(){
    _st();
    var m = $("main");
    var inp = m.querySelector(".drop input"); if (inp){ inp.setAttribute("accept", ".xlsx,.xls,.csv,.txt"); var lab = inp.parentNode; lab.onclick = function(e){ e.preventDefault(); importSheets("مرفوع", function(l){ if (l.length === 1) go("classv", l[0].id); else SCREENS.students(); }); }; }
    var cards = m.querySelectorAll(".card"); var l = Array.prototype.filter.call(cards, function(c){ return /كشوفي/.test((c.querySelector("h2") || {}).textContent || ""); })[0];
    if (!l) return;
    l.querySelectorAll(".list-item").forEach(function(it, i){ var cls = CLASSES[i]; if (!cls) return; var src = cls.src || "مرفوع", col = SRC_COL[src] || SRC_COL["مرفوع"]; var sp = it.querySelector(".mut"); if (sp) sp.innerHTML += ' • <span style="background:' + col[0] + ';color:' + col[1] + ';padding:1px 8px;border-radius:8px;font-size:12px">' + esc(src) + '</span>' + (cls.at || cls.created ? ' • ' + esc(new Date(cls.at || cls.created).toLocaleDateString("ar")) : ''); });
  };
  /* تعديلات الكشف تُحفظ فيه، مع الأصل */
  var _cv = SCREENS.classv;
  SCREENS.classv = function(id){
    var cls = classById(id); if (!cls){ back(); return; }
    var getter = null, _ob = opsBar;
    opsBar = function(get){ getter = get; return _ob.apply(this, arguments); };
    try { _cv(id); } finally { opsBar = _ob; }
    var c = h("div", { class: "card" }, '<h3 style="margin-top:0">حفظ التعديل</h3><p class="mut">ما تغيّره بأوامر الجدول أو الأعمدة يُحفظ في الكشف نفسه، والأصل محفوظ.</p>');
    var t = h("div", { class: "tools" });
    function cur(){ var v = getter ? getter() : null; if (!v) return null; var rows = v.rows.map(function(r){ var o = {}; v.cols.forEach(function(k){ o[k] = r[k] == null ? "" : String(r[k]); }); return o; }); return { cols: v.cols, rows: rows }; }
    t.appendChild(btn("احفظ التعديل في الكشف", "pri", function(){ var v = cur(); if (!v) return; BIG.get("orig_" + cls.id).then(function(o){ if (!o) BIG.set("orig_" + cls.id, { cols: cls.cols, rows: cls.rows, map: cls.map }); cls.cols = v.cols; cls.rows = v.rows; cls.map = contentMap(v, guessMap(v.cols)); cls.at = Date.now(); saveClasses(); var maps = PREF.get("maps", {}); maps[sheetSig(v.cols)] = cls.map; PREF.set("maps", maps); toast("حُفظ الكشف بشكله الجديد"); SCREENS.classv(id); }); }));
    t.appendChild(btn("احفظ كنسخة جديدة", "", function(){ var v = cur(); if (!v) return; var n = { id: uid(), name: cls.name + " (معدّل)", cols: v.cols, rows: v.rows, map: contentMap(v, guessMap(v.cols)), created: Date.now(), at: Date.now(), src: "مُكوَّن" }; CLASSES.push(n); saveClasses(); toast("حُفظت نسخة جديدة"); go("classv", n.id); }));
    t.appendChild(btn("استعِد الأصل", "", function(){ BIG.get("orig_" + cls.id).then(function(o){ if (!o){ toast("لا يوجد أصل محفوظ لهذا الكشف"); return; } if (!confirm("إعادة الكشف إلى شكله الأصلي؟")) return; cls.cols = o.cols; cls.rows = o.rows; cls.map = o.map; saveClasses(); SCREENS.classv(id); }); }));
    c.appendChild(t); $("main").appendChild(c);
  };
})();

/* ---------- دليل الهواتف الموحّد من كل الكشوف ---------- */
function nmTokens(s){ return normAr(String(s || "")).replace(/عبد\s+/g, "عبد").replace(/\s+بن\s+/g, " ").split(/\s+/).filter(Boolean); }
var PHONEDIR = {
  idx: null,
  reset: function(){ this.idx = null; },
  build: function(){
    var byId = {}, byName = [];
    CLASSES.forEach(function(cls){ (cls.rows || []).forEach(function(r){
      var s = stuInfo(cls, r), ph = splitPhones(s.phone); if (!ph.length) return;
      var id = digits(s.id || ""); if (id.length >= 5) (byId[id] = byId[id] || []).push.apply(byId[id], ph);
      var tk = nmTokens(s.full); if (tk.length >= 2) byName.push({ t: tk, ph: ph, src: cls.name });
    }); });
    this.idx = { byId: byId, byName: byName };
  },
  find: function(o){
    if (!this.idx) this.build();
    var out = [], add = function(l){ (l || []).forEach(function(p){ if (out.map(localPhone).indexOf(localPhone(p)) < 0) out.push(p); }); };
    [o.id, o.idn, o.idnX, o.user, o.username, o.idnumber].forEach(function(x){ var d = digits(x || ""); if (d.length >= 5) add(this.idx.byId[d]); }, this);
    var nm = nmTokens(o.name || o.fullname || o.full || "");
    if (nm.length >= 2) this.idx.byName.forEach(function(e){ var t = e.t, common = nm.filter(function(x){ return t.indexOf(x) > -1; }).length;
      if (t[0] === nm[0] && (t[t.length - 1] === nm[nm.length - 1] || common >= 3) && common >= Math.min(3, Math.min(nm.length, t.length))) add(e.ph); });
    var man = DB.get("phLink", {})[o.uid]; if (man) add(splitPhones(man));
    return out;
  }
};
excelPhones = function(e){ return PHONEDIR.find({ uid: e.uid, id: e.idn, idnX: e.idnX, user: e.user, name: e.name }); };
stuContact = (function(_sc){ return function(u){ var c = _sc(u); var ph = PHONEDIR.find({ uid: u.id, id: u.idnumber, user: u.username, name: u.fullname }); var e = REG.data[u.id]; if (e) [e.mphone, e.mphone2].forEach(function(p){ splitPhones(p).forEach(function(x){ if (ph.map(localPhone).indexOf(localPhone(x)) < 0) ph.push(x); }); }); if (ph.length) c.phone = ph.join(" / "); return c; }; })(stuContact);
/* أي قائمة مراسلة: نكمل الأرقام الناقصة من الدليل */
(function(){
  var _om = openMessages;
  openMessages = function(list, title, o){
    list = (list || []).map(function(s){ if (s.phone && digits(s.phone).length >= 7) return s; var ph = PHONEDIR.find({ uid: s.uid, id: s.id, name: s.name || [s.first, s.last].join(" ") }); return ph.length ? Object.assign({}, s, { phone: ph.join(" / ") }) : s; });
    return _om(list, title, o);
  };
})();
/* استيراد الجوالات من سجل الطلاب بالطريقة الجديدة + من لم يُربط */
importPhones = function(){
  importSheets("مرفوع", function(){
    var n = refreshPhones(), all = Object.keys(REG.data).map(function(k){ return REG.data[k]; }), miss = all.filter(function(e){ return !(e.phones || []).length; });
    var b = h("div", null, '<p>صار لـ <b>' + arNum(n) + '</b> من ' + arNum(all.length) + ' طالباً رقم جوال.</p>');
    if (miss.length){ b.appendChild(h("p", { class: "mut" }, "لم يُربط " + arNum(miss.length) + " طالباً. اربط أي طالب يدوياً:")); miss.slice(0, 80).forEach(function(e){ var r = h("div", { class: "list-item" }, '<div class="grow">' + esc(e.name) + '</div>'); r.appendChild(btn("اربط", "", function(){ linkPhone(e, function(){ r.remove(); }); })); b.appendChild(r); }); }
    modal("نتيجة ربط الجوالات", b, [{ t: "تم", pri: true }]);
    if (CUR && CUR.s === "registry") SCREENS.registry();
  });
};
function linkPhone(e, done){
  var b = h("div"), q = h("input", { placeholder: "ابحث في الكشوف بالاسم أو اكتب الرقم", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" }), list = h("div");
  b.appendChild(q); b.appendChild(list);
  var all = []; CLASSES.forEach(function(cls){ cls.rows.forEach(function(r){ var s = stuInfo(cls, r); if (splitPhones(s.phone).length) all.push({ n: s.full, p: s.phone, c: cls.name }); }); });
  function save(p){ var l = DB.get("phLink", {}); l[e.uid] = p; DB.set("phLink", l); PHONEDIR.reset(); refreshPhones(); toast("رُبط رقم " + e.name); closeTop(); if (done) done(); }
  function draw(){ list.innerHTML = ""; var s = normAr(q.value); if (digits(q.value).length >= 9){ list.appendChild(btn("استعمل الرقم " + q.value, "pri", function(){ save(q.value); })); return; } all.filter(function(x){ return !s || normAr(x.n).indexOf(s) > -1; }).slice(0, 30).forEach(function(x){ var it = h("button", { class: "list-item", style: "width:100%;text-align:start" }, '<div class="grow"><b>' + esc(x.n) + '</b><span class="mut" dir="ltr">' + esc(x.p) + '</span><span class="mut">' + esc(x.c) + '</span></div>'); it.onclick = function(){ save(x.p); }; list.appendChild(it); }); }
  q.value = nmTokens(e.name)[0] || ""; q.oninput = draw; draw();
  modal("اربط جوال: " + e.name, b, [{ t: "إلغاء" }]);
}
