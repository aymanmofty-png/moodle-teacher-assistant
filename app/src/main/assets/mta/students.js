/* ===== كشوف الطلاب والرسائل الجماعية ===== */
var CLASSES = DB.get("classes", []);
function saveClasses(){ DB.set("classes", CLASSES); }
function classById(id){ for (var i=0;i<CLASSES.length;i++) if (CLASSES[i].id === id) return CLASSES[i]; return null; }
var MAPKEYS = [["name","الاسم الكامل"],["first","الاسم الأول (إن كان منفصلاً)"],["last","اسم العائلة (إن كان منفصلاً)"],["id","رقم الهوية"],["phone","رقم الهاتف"],["birth","تاريخ الميلاد"]];

function guessMap(cols){
  var m = {};
  cols.forEach(function(c){ var n = normAr(c);
    if (!m.name && /اسم.*(الطالب|رباعي|كامل)|^الاسم$|^اسم$|name/i.test(n)) m.name = c;
    else if (!m.first && /الاسم الاول|first/i.test(n)) m.first = c;
    else if (!m.last && /(العائله|اسم العائله|family|last)/i.test(n)) m.last = c;
    else if (!m.id && /(هويه|رقم الهويه|id|الرقم الوطني|رقم الطالب)/i.test(n)) m.id = c;
    else if (!m.phone && /(هاتف|جوال|موبايل|تواصل|phone|mobile|تلفون)/i.test(n)) m.phone = c;
    else if (!m.birth && /(ميلاد|birth|تاريخ الولاده)/i.test(n)) m.birth = c;
  });
  if (!m.name) cols.forEach(function(c){ if (!m.name && /اسم/.test(c)) m.name = c; });
  return m;
}
function aiMap(cols, rows){
  var p = "هذه أعمدة كشف طلاب: " + JSON.stringify(cols) + "\nأمثلة مموّهة: " + JSON.stringify(maskSample(rows, cols)) +
    '\nحدّد أي عمود يقابل كل معنى، أو null إن لم يوجد. أخرج JSON بالشكل: {"name":"عمود الاسم الكامل","first":"عمود الاسم الأول إن كان منفصلاً","last":"عمود العائلة إن كان منفصلاً","id":"عمود الهوية","phone":"عمود الهاتف","birth":"عمود تاريخ الميلاد"}';
  return aiCall([{ text: p }], { temp: 0.1 }).then(function(r){ var m = {}; MAPKEYS.forEach(function(k){ if (r[k[0]] && cols.indexOf(r[k[0]]) > -1) m[k[0]] = r[k[0]]; }); return m; });
}
/* بيانات الطالب الموحّدة من الكشف */
function stuInfo(cls, r){
  var m = cls.map || {}, full = m.name ? r[m.name] : [m.first && r[m.first], m.last && r[m.last]].filter(Boolean).join(" ");
  var sp = splitName(full);
  return { full: full || "", first: (m.first && r[m.first]) || sp.first, last: (m.last && r[m.last]) || sp.last, id: m.id ? r[m.id] : "", phone: m.phone ? r[m.phone] : "", birth: m.birth ? excelDate(r[m.birth]) : "" };
}
function classView(cls){
  var cols = ["الاسم", "الاسم الأول", "العائلة", "الهوية", "الهاتف", "تاريخ الميلاد"];
  var extra = cls.cols.filter(function(c){ var m = cls.map || {}; return [m.name, m.first, m.last, m.id, m.phone, m.birth].indexOf(c) < 0; });
  var rows = cls.rows.map(function(r, i){ var s = stuInfo(cls, r), o = { __id: "r" + i, "الاسم": s.full, "الاسم الأول": s.first, "العائلة": s.last, "الهوية": s.id, "الهاتف": s.phone, "تاريخ الميلاد": s.birth };
    extra.forEach(function(c){ o[c] = r[c]; }); return o; });
  return { cols: cols.concat(extra), rows: rows, colors: {}, title: cls.name };
}

SCREENS.students = function(){
  $("ttl").textContent = "الطلاب والرسائل";
  var m = $("main"); m.innerHTML = "";
  var c = h("div", { class: "card" }, '<h2>كشف جديد</h2><p class="mut">ارفع كشف الطلاب (Excel بصيغة xlsx أو CSV). يتعرّف الذكاء الاصطناعي على أعمدة الاسم والهوية والهاتف وتاريخ الميلاد، ويبقى الكشف على هاتفك.</p>');
  var lab = h("label", { class: "drop" }, '<input type="file" accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"><div style="font-weight:700">اختر ملف الكشف</div>');
  c.appendChild(lab); m.appendChild(c);
  lab.querySelector("input").onchange = function(e){
    var f = e.target.files[0]; if (!f) return;
    busy(true, "جارٍ قراءة الكشف…");
    readSheetFile(f).then(function(sheets){
      var best = sheets.slice().sort(function(a, b){ return b.rows.length - a.rows.length; })[0];
      if (!best || best.rows.length < 2) throw new Error("لم أجد بيانات في الملف.");
      var t = tableFromRows(best.rows), map = guessMap(t.cols);
      var cls = { id: uid(), name: f.name.replace(/\.[^.]+$/, ""), cols: t.cols, rows: t.rows, map: map, created: Date.now() };
      busy(true, "يتعرّف الذكاء الاصطناعي على الأعمدة…");
      return aiMap(t.cols, t.rows).then(function(am){ Object.keys(am).forEach(function(k){ cls.map[k] = am[k]; }); return cls; }, function(){ return cls; });
    }).then(function(cls){
      busy(false); CLASSES.push(cls); saveClasses(); go("classv", cls.id);
    }).catch(function(e){ busy(false); alert(e.message); });
  };
  var l = h("div", { class: "card" }, '<h2>كشوفي</h2>');
  if (!CLASSES.length) l.appendChild(h("p", { class: "mut" }, "لا توجد كشوف بعد."));
  CLASSES.forEach(function(cls){
    var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(cls.name) + '</b><span class="mut">' + arNum(cls.rows.length) + ' طالباً</span></div>');
    it.appendChild(btn("فتح", "pri", function(){ go("classv", cls.id); }));
    it.appendChild(btn("حذف", "", function(){ if (!confirm("حذف كشف «" + cls.name + "» من التطبيق؟")) return; CLASSES = CLASSES.filter(function(x){ return x.id !== cls.id; }); saveClasses(); SCREENS.students(); }));
    l.appendChild(it);
  });
  m.appendChild(l);
};

SCREENS.classv = function(id){
  var cls = classById(id); if (!cls){ go("students", null, true); return; }
  $("ttl").textContent = cls.name;
  var m = $("main"); m.innerHTML = "";
  var base = classView(cls), view = base;
  var head = h("div", { class: "card" });
  var nm = h("input", { value: cls.name, style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;font-weight:700" });
  nm.onchange = function(){ cls.name = nm.value.trim() || cls.name; saveClasses(); $("ttl").textContent = cls.name; };
  head.appendChild(nm);
  var mapBox = h("details", { style: "margin-top:8px" }, '<summary class="mut">تعرّف الأعمدة (صحّحه إن لزم)</summary>');
  MAPKEYS.forEach(function(k){
    var f = h("label", { class: "field" }, '<span>' + k[1] + '</span>'), s = h("select");
    s.appendChild(h("option", { value: "" }, "— لا يوجد —")); cls.cols.forEach(function(c){ s.appendChild(h("option", { value: c }, esc(c))); });
    s.value = (cls.map || {})[k[0]] || ""; s.onchange = function(){ cls.map[k[0]] = s.value || undefined; saveClasses(); SCREENS.classv(id); };
    f.appendChild(s); mapBox.appendChild(f);
  });
  head.appendChild(mapBox); m.appendChild(head);
  var body = h("div", { class: "card" }); m.appendChild(body);
  function draw(){
    body.innerHTML = "";
    body.appendChild(h("div", { class: "stat" }, '<span>' + arNum(view.rows.length) + ' من ' + arNum(base.rows.length) + '</span>' + (view.title && view.title !== cls.name ? '<span>' + esc(view.title) + '</span>' : '')));
    var t = h("div", { class: "tools" });
    t.appendChild(btn("راسلهم", "pri", function(){ openMessages(view.rows.map(function(r){ return { name: r["الاسم"], first: r["الاسم الأول"], last: r["العائلة"], id: r["الهوية"], phone: r["الهاتف"], extra: r }; }), view.title || cls.name); }));
    t.appendChild(btn("Excel", "", function(){ exportTable("xlsx", view.title || cls.name, "", view.cols, view.rows, function(r){ return view.colors[r.__id]; }); }));
    t.appendChild(btn("PDF", "", function(){ exportTable("pdf", view.title || cls.name, "", view.cols, view.rows, function(r){ return view.colors[r.__id]; }); }));
    t.appendChild(btn("صورة", "", function(){ exportTable("image", view.title || cls.name, "", view.cols, view.rows, function(r){ return view.colors[r.__id]; }); }));
    if (view !== base) t.appendChild(btn("إظهار الكل", "", function(){ view = base; draw(); }));
    body.appendChild(t);
    body.appendChild(gridEl(view));
  }
  m.appendChild(opsBar(function(){ return view; }, function(v){ view = v; draw(); },
    ["رتّبهم أبجدياً","من ليس له رقم هاتف","صدّر الأسماء والهويات Excel","صدّر الكشف PDF","مواليد سنة ٢٠١٣","احذف المكرر"], null,
    function(a, v){ if (a.op === "export") exportTable(a.format, v.title || cls.name, "", v.cols, v.rows, function(r){ return v.colors[r.__id]; }); if (a.op === "message") body.querySelector(".btn.pri").click(); }));
  draw();
};

/* ---------- الرسائل الجماعية ---------- */
var PH = [["{الاسم الأول}","first"],["{العائلة}","last"],["{الاسم الكامل}","name"],["{الهوية}","id"]];
function fillMsg(tpl, s){ var t = tpl; PH.forEach(function(p){ t = t.split(p[0]).join(s[p[1]] || ""); }); return t.replace(/[ \t]{2,}/g, " ").trim(); }
function intlPhone(p){
  var d = digits(p), cc = PREF.get("cc", "970");
  if (!d) return "";
  if (d.indexOf("00") === 0) return d.slice(2);
  if (d.indexOf(cc) === 0 || d.indexOf("972") === 0) return d;
  if (d[0] === "0") return cc + d.slice(1);
  return cc + d;
}
function localPhone(p){ var d = digits(p); if (!d) return ""; if (d.length === 9 && d[0] === "5") return "0" + d; return d; }
function openMessages(list, title, o){ go("msgs", Object.assign({ list: list, title: title }, o || {})); }

SCREENS.msgs = function(arg){
  arg = arg || { list: [] };
  $("ttl").textContent = "رسائل جماعية";
  var m = $("main"); m.innerHTML = "";
  var list = arg.list.map(function(s, i){ return Object.assign({ k: i, on: !!digits(s.phone), custom: null }, s); });
  var c = h("div", { class: "card" }, '<h2>' + esc(arg.title || "الطلاب") + '</h2><div class="mut">' + arNum(list.length) + ' طالباً، منهم ' + arNum(list.filter(function(x){ return digits(x.phone); }).length) + ' لهم رقم هاتف</div>');
  m.appendChild(c);
  var tf = h("label", { class: "field" }, '<span>نص الرسالة (اضغط الخانات لإدراجها)</span>');
  var tk = arg.tplKey || "msgTpl"; var ta = h("textarea", { rows: arg.tplKey ? "7" : "5" }); ta.value = arg.tplKey ? PREF.get(tk, arg.tplDef) : PREF.get("msgTpl", "الطالب {الاسم الأول} {العائلة}، نرجو منك حل الاختبار على الموديل في أقرب وقت. إعداد المعلم " + (S.teacher || ""));
  tf.appendChild(ta); c.appendChild(tf);
  var chips = h("div"); PH.forEach(function(p){ var b = h("button", { class: "chip" }, p[0]); b.onclick = function(){ var s = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, s) + p[0] + " " + ta.value.slice(s); ta.oninput(); }; chips.appendChild(b); });
  c.appendChild(chips);
  var ai = h("div", { class: "tools" });
  ["حسّن صياغة الرسالة","اجعلها أقصر","أكثر لطفاً وتحفيزاً","اقترح رسالة تذكير بالاختبار"].forEach(function(q){
    ai.appendChild(btn(q, "", function(){
      busy(true, "يكتب الذكاء الاصطناعي…");
      aiCall([{ text: "نص رسالة SMS من معلم إلى طلابه: «" + ta.value + "»\nالطلب: " + q + "\nأبقِ الخانات بين القوسين المعقوفين كما هي حرفياً (مثل {الاسم الأول}) إن وُجدت، ولا تضف بيانات حقيقية، ورسالة قصيرة مناسبة لـ SMS بلا رموز تعبيرية.\nأخرج JSON بالشكل: {\"text\":\"الرسالة\"}" }], { temp: 0.6 }).then(function(r){
        busy(false); var t = clean(r.text); if (!t) return;
        approve("اعتماد الرسالة المقترحة؟", esc(t), function(){ ta.value = t; ta.oninput(); });
      }, function(e){ busy(false); alert(e.message); });
    }));
  });
  c.appendChild(ai);
  var opt = h("div", { class: "opts" });
  var mode = h("select"); [["auto","SMS تلقائي من شريحتي"],["sms","SMS واحدة واحدة (زر التالي)"],["wa","واتساب واحدة واحدة (زر التالي)"]].forEach(function(x){ mode.appendChild(h("option", { value: x[0] }, x[1])); });
  mode.value = PREF.get("msgMode", "auto"); mode.onchange = function(){ PREF.set("msgMode", mode.value); };
  var cc = h("input", { value: PREF.get("cc", "970"), dir: "ltr" }); cc.onchange = function(){ PREF.set("cc", digits(cc.value) || "970"); };
  var d1 = h("div", null, '<label>طريقة الإرسال</label>'); d1.appendChild(mode);
  var d2 = h("div", null, '<label>مفتاح الدولة لواتساب</label>'); d2.appendChild(cc);
  opt.appendChild(d1); opt.appendChild(d2); c.appendChild(opt);
  var pv = h("div", { class: "card" }); m.appendChild(pv);
  ta.oninput = function(){ PREF.set(tk, ta.value); drawList(); };
  if (arg.tplDef) c.appendChild(btn("استعادة النص الافتراضي", "", function(){ ta.value = arg.tplDef; ta.oninput(); }));
  function msgOf(s){ return s.custom != null ? s.custom : fillMsg(ta.value, s); }
  function drawList(){
    pv.innerHTML = '<div class="row" style="justify-content:space-between"><b>معاينة الرسائل</b><span class="mut">' + arNum(list.filter(function(x){ return x.on; }).length) + ' محددة</span></div>';
    var all = h("label", { class: "check-row" }, '<input type="checkbox"' + (list.every(function(x){ return x.on || !digits(x.phone); }) ? " checked" : "") + '><b>تحديد الكل</b>');
    all.querySelector("input").onchange = function(){ var v = this.checked; list.forEach(function(x){ x.on = v && !!digits(x.phone); }); drawList(); };
    pv.appendChild(all);
    list.forEach(function(s){
      var r = h("div", { class: "q", style: "padding:8px" });
      var top = h("label", { class: "check-row", style: "border:0;padding:0" }, '<input type="checkbox"' + (s.on ? " checked" : "") + (digits(s.phone) ? "" : " disabled") + '><b>' + esc(s.name || s.first || "—") + '</b><span class="mut" dir="ltr">' + esc(s.phone || "بلا رقم") + '</span>');
      top.querySelector("input").onchange = function(){ s.on = this.checked; };
      r.appendChild(top);
      var tx = h("div", { class: "out", style: "font-size:14px" }, esc(msgOf(s)));
      r.appendChild(tx);
      var ed = h("button", { class: "cp" }, s.custom != null ? "معدّلة يدوياً ✎" : "تعديل هذه الرسالة");
      ed.onclick = function(){ var v = prompt("نص رسالة " + (s.name || ""), msgOf(s)); if (v != null){ s.custom = v; drawList(); } };
      r.appendChild(ed);
      pv.appendChild(r);
    });
  }
  drawList();
  var go2 = h("button", { class: "btn acc wide", style: "margin-top:4px" }, "إرسال");
  go2.onclick = function(){
    var sel = list.filter(function(x){ return x.on && digits(x.phone); });
    if (!sel.length){ toast("لا يوجد طلاب محددون لهم أرقام"); return; }
    if (mode.value === "auto") autoSms(sel, msgOf); else stepSend(sel, msgOf, mode.value);
  };
  m.appendChild(go2);
};

function autoSms(sel, msgOf){
  if (!(window.MTA && MTA.sendSms)){ alert("الإرسال التلقائي يعمل داخل التطبيق على الهاتف"); return; }
  if (!confirm("سيُرسَل " + arNum(sel.length) + " رسالة SMS من شريحتك مباشرة، وتُخصم من رصيدك. متابعة؟")) return;
  NET.call("smsPermission", []).then(function(ok){
    if (!ok || !ok.granted){ toast("يلزم السماح بإرسال الرسائل"); return; }
    var lg = logBox("جارٍ الإرسال"), i = 0, okN = 0, stop = false;
    lg.box.querySelector(".btn").textContent = "إيقاف وإغلاق"; lg.box.querySelector(".btn").onclick = function(){ stop = true; lg.box.remove(); };
    (function next(){
      if (stop) return;
      if (i >= sel.length){ lg.add("انتهى: أُرسلت " + arNum(okN) + " من " + arNum(sel.length), true); return; }
      var s = sel[i++];
      NET.call("sendSms", [localPhone(s.phone), msgOf(s)]).then(function(r){
        if (r && r.ok){ okN++; if (typeof msgLog === "function") msgLog(s, msgOf(s), "sms"); lg.add("✓ " + (s.name || s.phone), true); } else lg.add("✗ " + (s.name || s.phone) + " " + ((r && r.err) || ""), false);
        setTimeout(next, 3500);
      });
    })();
  });
}
function stepSend(sel, msgOf, kind){
  var i = 0, body = h("div");
  var m = modal(kind === "wa" ? "إرسال عبر واتساب" : "إرسال SMS", body, [{ t: "إغلاق" }]);
  function draw(){
    if (i >= sel.length){ body.innerHTML = '<p>انتهت القائمة ✓</p>'; return; }
    var s = sel[i];
    body.innerHTML = '<div class="mut">' + arNum(i+1) + ' من ' + arNum(sel.length) + '</div><b>' + esc(s.name || "") + '</b> <span dir="ltr" class="mut">' + esc(s.phone) + '</span><div class="out" style="font-size:14px;margin:8px 0">' + esc(msgOf(s)) + '</div>';
    var t = h("div", { class: "tools" });
    t.appendChild(btn(kind === "wa" ? "افتح واتساب" : "افتح الرسائل", "pri", function(){
      var url = kind === "wa" ? "https://wa.me/" + intlPhone(s.phone) + "?text=" + encodeURIComponent(msgOf(s)) : "smsto:" + localPhone(s.phone) + "?body=" + encodeURIComponent(msgOf(s));
      if (window.MTA && MTA.openUrl) MTA.openUrl(url); else window.open(url, "_blank");
      if (typeof msgLog === "function") msgLog(s, msgOf(s), kind);
    }));
    t.appendChild(btn("التالي ←", "", function(){ i++; draw(); }));
    t.appendChild(btn("السابق", "", function(){ if (i) i--; draw(); }));
    body.appendChild(t);
  }
  draw();
}
