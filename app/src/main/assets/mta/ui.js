/* ===== تحسينات الواجهة: طيّ البطاقات، الخطة المرنة، مراجعة السكورم، تنسيق كود الموديل، الرئيسية ===== */

/* ---------- ١. طيّ البطاقات تلقائياً ---------- */
function cardBox(L, d){
  var st = ensure(L, d);
  var box = h("div", { class: "det" });
  var ready = d.fmt === "local" ? null : !!st.data;
  box.innerHTML = '<div class="hd"><span class="t">' + esc(d.t) + (d.sub ? ' <span class="mut" style="font-weight:400">(' + esc(d.sub) + ')</span>' : '') + '</span>' + (ready == null ? '' : '<span class="st' + (ready ? ' done' : '') + '">' + (ready ? "جاهزة" : "لم تُولَّد") + '</span>') + '</div><div class="bd"></div>';
  var bd = box.querySelector(".bd");
  box.querySelector(".hd").onclick = function(ev){
    var opening = !box.classList.contains("open");
    document.querySelectorAll("#main .det.open").forEach(function(x){ if (x !== box){ x.classList.remove("open"); var b = x.querySelector(".bd"); if (b) b.innerHTML = ""; } });
    box.classList.toggle("open", opening);
    if (opening){ renderBody(); if (ev) setTimeout(function(){ box.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60); }
    else bd.innerHTML = "";
  };
  function renderBody(){ bd.innerHTML = ""; renderCard(L, d, bd, function(){ var y = window.scrollY; var nb = cardBox(L, d); box.replaceWith(nb); nb.querySelector(".hd").onclick(); window.scrollTo(0, y); }); }
  return box;
}

/* زر الرفع إلى الموديل في كل بطاقة جاهزة + الخطة اليدوية */
var _renderCard0 = renderCard;
renderCard = function(L, d, bd, rerender){
  _renderCard0(L, d, bd, rerender);
  var st = ensure(L, d);
  if (d.k === "plan" && !st.data){
    var mb = h("button", { class: "btn wide", style: "margin-top:8px" }, "أنشئ الخطة يدوياً (أحدد الأيام والمواضيع بنفسي)");
    mb.onclick = function(){ var ses = planSessions(st.opts || {}); setData(L, "plan", { entries: ses.map(function(dd, i){ return { n: i+1, day: dd, kind: "lesson", title: "", goals: [], qs: [] }; }) }); rerender(); setTimeout(function(){ var b = document.querySelector("#planEditBtn"); if (b) b.click(); }, 200); };
    bd.insertBefore(mb, bd.querySelector(".btn.pri.wide") ? bd.querySelector(".btn.pri.wide").nextSibling : null);
  }
  if (d.fmt !== "local" && st.data){
    var ub = h("button", { class: "btn acc wide", style: "margin-top:10px" }, "ارفع إلى الموديل");
    ub.onclick = function(){ openUpload({ lessonId: L.id, k: d.k }); };
    bd.appendChild(ub);
  }
};

/* ---------- ٢. الخطة الأسبوعية المرنة بأشكالها ---------- */
var PLAN_FMTS = [["cards","بطاقات"],["table","جدول"],["timeline","خط زمني"],["compact","مختصر"],["week","أسبوعي أفقي"],["check","قائمة متابعة"],["color","ملوّن حسب النوع"]];
function planHTML(L, data, fmt, forOut){
  var C = { lesson: "#3f3d9e", quiz: "#c9862b", scorm: "#2f6f8f", card: "#b0457a" }, T = { lesson: "#efeefb", quiz: "#fbf1e1", scorm: "#e6f2f8", card: "#fbe8f1" };
  var en = data.entries, F = "font-family:Tahoma,Arial,sans-serif;";
  function g(e, small){ return e.goals.length ? '<div style="font-size:' + (small ? 13 : 14) + 'px;color:#4a4868;margin-top:4px">' + e.goals.map(function(x, i){ return esc(arNum((i+1) + ". " + x)); }).join("<br>") + '</div>' : ''; }
  function lab(e){ return (KIND_LABEL[e.kind] ? KIND_LABEL[e.kind] + ": " : "") + esc(arNum(e.title || "—")); }
  function hd(e){ return esc(entryHead(e)); }
  var head = '<div style="background:#3f3d9e;color:#fff;border-radius:14px;padding:14px 16px;margin-bottom:12px;text-align:center"><div style="font-size:21px;font-weight:bold">الخطة الأسبوعية</div><div style="color:#f2b84b;font-weight:bold">' + esc(arNum(L.name)) + '</div><div style="font-size:13px;opacity:.85">' + esc(arNum([L.meta.subject, L.meta.grade].filter(Boolean).join(" – "))) + '</div></div>';
  var body = "";
  if (fmt === "table"){
    body = '<table style="border-collapse:collapse;width:100%;font-size:14px"><tr>' + ["اليوم","الحصة","الموضوع","الأهداف"].map(function(x){ return '<th style="background:#3f3d9e;color:#fff;padding:8px;border:1px solid #d9d6ee">' + x + '</th>'; }).join("") + '</tr>' +
      en.map(function(e){ return '<tr><td style="padding:8px;border:1px solid #d9d6ee;font-weight:bold;white-space:nowrap">' + esc(e.day) + '</td><td style="padding:8px;border:1px solid #d9d6ee;text-align:center">' + arNum(e.n || "") + '</td><td style="padding:8px;border:1px solid #d9d6ee">' + lab(e) + '</td><td style="padding:8px;border:1px solid #d9d6ee">' + g(e, true).replace(/margin-top:4px/, "") + '</td></tr>'; }).join("") + '</table>';
  } else if (fmt === "timeline"){
    body = '<div style="border-inline-start:4px solid #3f3d9e;margin-inline-start:10px;padding-inline-start:16px">' + en.map(function(e){ return '<div style="position:relative;margin-bottom:14px"><span style="position:absolute;inset-inline-start:-27px;top:4px;width:18px;height:18px;border-radius:50%;background:' + C[e.kind] + ';border:3px solid #fff;box-shadow:0 0 0 2px ' + C[e.kind] + '"></span><div style="color:' + C[e.kind] + ';font-weight:bold">' + hd(e) + '</div><div style="font-weight:bold">' + lab(e) + '</div>' + g(e) + '</div>'; }).join("") + '</div>';
  } else if (fmt === "compact"){
    body = en.map(function(e){ return '<div style="padding:8px 4px;border-bottom:1px dashed #d9d6ee"><b style="color:' + C[e.kind] + '">' + hd(e) + ':</b> ' + lab(e) + '</div>'; }).join("");
  } else if (fmt === "week"){
    var days = []; en.forEach(function(e){ if (days.indexOf(e.day) < 0) days.push(e.day); });
    body = '<table style="border-collapse:collapse;width:100%;table-layout:fixed;font-size:13px"><tr>' + days.map(function(dd){ return '<th style="background:#3f3d9e;color:#fff;padding:6px;border:1px solid #d9d6ee">' + esc(dd) + '</th>'; }).join("") + '</tr><tr>' +
      days.map(function(dd){ return '<td style="vertical-align:top;padding:6px;border:1px solid #d9d6ee">' + en.filter(function(e){ return e.day === dd; }).map(function(e){ return '<div style="background:' + T[e.kind] + ';border-radius:8px;padding:6px;margin-bottom:6px"><b>' + lab(e) + '</b>' + g(e, true) + '</div>'; }).join("") + '</td>'; }).join("") + '</tr></table>';
  } else if (fmt === "check"){
    body = en.map(function(e, i){ return '<div style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid #e3e1f0;border-radius:12px;margin-bottom:8px;background:' + (e.done ? "#e6f6ea" : "#fff") + '"><span data-ck="' + i + '" style="flex:none;width:26px;height:26px;border-radius:7px;border:2px solid ' + (e.done ? "#2e8b57" : "#9b98c4") + ';background:' + (e.done ? "#2e8b57" : "#fff") + ';color:#fff;text-align:center;line-height:22px;font-weight:bold;cursor:pointer">' + (e.done ? "✓" : "") + '</span><div><div style="font-size:13px;color:#6b6987">' + hd(e) + '</div><b>' + lab(e) + '</b>' + g(e, true) + '</div></div>'; }).join("");
  } else if (fmt === "color"){
    body = en.map(function(e){ return '<div style="background:' + T[e.kind] + ';border-radius:14px;padding:12px;margin-bottom:10px"><div style="display:inline-block;background:' + C[e.kind] + ';color:#fff;border-radius:20px;padding:2px 12px;font-size:13px">' + hd(e) + '</div><div style="font-weight:bold;margin-top:6px">' + lab(e) + '</div>' + g(e) + '</div>'; }).join("") +
      '<div style="font-size:12px;margin-top:6px">' + [["lesson","حصة"],["quiz","اختبار قصير"],["scorm","نشاط سكورم"],["card","نشاط آخر"]].map(function(x){ return '<span style="display:inline-block;background:' + C[x[0]] + ';color:#fff;border-radius:10px;padding:1px 10px;margin:2px">' + x[1] + '</span>'; }).join("") + '</div>';
  } else {
    body = en.map(function(e){ return '<div style="border:1px solid #e3e1f0;border-inline-start:6px solid ' + C[e.kind] + ';border-radius:12px;padding:10px 12px;margin-bottom:10px;background:#fff"><div style="color:' + C[e.kind] + ';font-weight:bold;font-size:14px">' + hd(e) + '</div><div style="font-weight:bold;font-size:16px">' + lab(e) + '</div>' + g(e) + '</div>'; }).join("");
  }
  var foot = S.teacher ? '<div style="text-align:center;color:#6b6987;font-size:13px;margin-top:10px">إعداد المعلم ' + esc(S.teacher) + '</div>' : '';
  return '<div dir="rtl" style="' + F + 'color:#1f1d3a;line-height:1.8;max-width:820px;margin:0 auto">' + head + body + foot + '</div>';
}
function planTextFmt(data, fmt, mode){
  if (fmt === "table" && mode !== "questions" && mode !== "answers") return "اليوم\tالحصة\tالموضوع\tالأهداف\n" + data.entries.map(function(e){ return [e.day, arNum(e.n || ""), (KIND_LABEL[e.kind] ? KIND_LABEL[e.kind] + ": " : "") + e.title, e.goals.join("؛ ")].join("\t"); }).join("\n");
  if (fmt === "compact" && !mode) return "الخطة الأسبوعية\n" + data.entries.map(function(e){ return entryHead(e) + ": " + (KIND_LABEL[e.kind] ? KIND_LABEL[e.kind] + ": " : "") + e.title; }).join("\n");
  if (fmt === "check" && !mode) return "الخطة الأسبوعية\n" + data.entries.map(function(e){ return (e.done ? "☑ " : "☐ ") + entryHead(e) + ": " + e.title; }).join("\n");
  return arNum(newText("plan", data, mode));
}
renderPlan = function(L, d, bd, data, st, run){
  bd._rr = function(){ bd.innerHTML = ""; renderCard(L, d, bd, function(){ bd._rr(); }); };
  var fmt = PREF.get("planFmt", "cards");
  var fr = h("div", null, '<div class="mut" style="font-size:13.5px">شكل الخطة</div>');
  PLAN_FMTS.forEach(function(f){ var c = h("button", { class: "chip" + (fmt === f[0] ? " on" : "") }, f[1]); c.onclick = function(){ PREF.set("planFmt", f[0]); bd._rr(); }; fr.appendChild(c); });
  bd.appendChild(fr);
  var pv = h("div", { style: "margin:10px 0" }); pv.innerHTML = planHTML(L, data, fmt); bd.appendChild(pv);
  pv.querySelectorAll("[data-ck]").forEach(function(x){ x.onclick = function(){ var nd = JSON.parse(JSON.stringify(data)); var e = nd.entries[+x.dataset.ck]; e.done = !e.done; ensure(L, d).data = nd; saveLessons(); bd._rr(); }; });
  var qs = data.entries.some(function(e){ return e.qs.length; });
  if (qs){ var qb = h("details", { style: "margin:6px 0" }, '<summary class="mut">أسئلة الاختبار القصير الأسبوعي</summary>'); data.entries.forEach(function(e){ if (e.qs.length) qb.appendChild(h("div", { class: "out", style: "font-size:14px" }, qsHtml(e.qs))); }); bd.appendChild(qb); }
  var t = h("div", { class: "tools" });
  t.appendChild(btn("نسخ الخطة", "pri", function(){ copyText(planTextFmt(data, fmt)); }));
  t.appendChild(btn("نسخ بلا إجابات", "", function(){ copyText(planTextFmt(data, fmt, "noans")); }));
  if (qs){ t.appendChild(btn("نسخ أسئلة الاختبار وحدها", "", function(){ copyText(planTextFmt(data, fmt, "questions")); })); t.appendChild(btn("نسخ إجابات الاختبار وحدها", "", function(){ copyText(planTextFmt(data, fmt, "answers")); })); }
  t.appendChild(btn("تصدير صورة", "pri", function(){
    var html = docHTML("الخطة الأسبوعية", planHTML(L, data, fmt), "body{padding:14px}");
    if (!htmlImage(html, "خطة_" + safeFile(L.name) + ".png", "صورة الخطة جاهزة")){ var cv = drawPlan(L, data); cv.toBlob(function(b){ fileDialog(b, "خطة_" + safeFile(L.name) + ".png", "صورة الخطة جاهزة", cv.toDataURL("image/png")); }, "image/png"); }
  }));
  t.appendChild(btn("PDF", "", function(){ printPdf(docHTML("الخطة الأسبوعية", planHTML(L, data, fmt)), "الخطة الأسبوعية"); }));
  var eb = btn("تعديل يدوي", "", function(){ planEditor(L, d, bd, data); }); eb.id = "planEditBtn"; t.appendChild(eb);
  if (data.entries.some(function(e){ return !e.goals.length && e.title; })) t.appendChild(btn("اقترح الأهداف الناقصة", "", function(){ planGoals(L, d, data, run, bd); }));
  bd.appendChild(t);
  bd._rr = function(){ bd.innerHTML = ""; renderCard(L, d, bd, function(){ bd._rr(); }); };
};
function planGoals(L, d, data, run, bd){
  var p = ctx(L) + "\n\nهذه خطة أسبوعية بصيغة JSON:\n" + JSON.stringify({ entries: data.entries.map(function(e){ return { n: e.n, day: e.day, kind: e.kind, title: e.title, goals: e.goals }; }) }) +
    "\n\nاكتب هدفين إلى ثلاثة أهداف مبسطة لكل بند goals فيه فارغة، مستوحاة من أهداف الدرس العامة ومن موضوع البند، ولا تغيّر أي شيء آخر. أخرج JSON بالشكل: {\"goals\":[[\"هدف\"],...]} بعدد البنود وترتيبها، وللبنود التي فيها أهداف أعد أهدافها كما هي.";
  busy(true, "يقترح الذكاء الاصطناعي الأهداف…");
  aiCall([{ text: p }], { temp: 0.3 }).then(function(r){
    busy(false);
    var g = Array.isArray(r.goals) ? r.goals : [];
    var nd = JSON.parse(JSON.stringify(data)), txt = "";
    nd.entries.forEach(function(e, i){ if (!e.goals.length && Array.isArray(g[i]) && g[i].length){ e.goals = g[i].map(clean).filter(Boolean); txt += e.day + " – " + e.title + ":\n" + e.goals.map(function(x){ return "• " + x; }).join("\n") + "\n\n"; } });
    if (!txt){ toast("لم تصل أهداف"); return; }
    approve("الأهداف المقترحة", esc(arNum(txt)), function(){ setData(L, "plan", nd); bd._rr(); });
  }, function(e){ busy(false); alert(e.message); });
}
function planEditor(L, d, bd, data){
  var nd = JSON.parse(JSON.stringify(data));
  bd.innerHTML = "";
  var list = h("div"); bd.appendChild(list);
  function draw(){
    list.innerHTML = "";
    nd.entries.forEach(function(e, i){
      var c = h("div", { class: "edit-sec" });
      var r1 = h("div", { class: "opts" });
      var day = h("select"); WEEK.forEach(function(x){ day.appendChild(h("option", { value: x }, x)); }); day.value = WEEK.indexOf(e.day) > -1 ? e.day : WEEK[0]; day.onchange = function(){ e.day = day.value; };
      var kd = h("select"); [["lesson","حصة"],["quiz","اختبار قصير"],["scorm","نشاط سكورم"],["card","نشاط آخر"]].forEach(function(x){ kd.appendChild(h("option", { value: x[0] }, x[1])); }); kd.value = e.kind; kd.onchange = function(){ e.kind = kd.value; };
      var a = h("div", null, '<label>اليوم</label>'); a.appendChild(day); var b2 = h("div", null, '<label>النوع</label>'); b2.appendChild(kd); r1.appendChild(a); r1.appendChild(b2); c.appendChild(r1);
      var n = h("input", { type: "number", min: "1", value: e.n || i+1, placeholder: "رقم الحصة" }); n.oninput = function(){ e.n = +n.value || 0; }; c.appendChild(n);
      var tt = h("input", { value: e.title, placeholder: "الموضوع" }); tt.oninput = function(){ e.title = tt.value; }; c.appendChild(tt);
      var gg = h("textarea", { rows: "3", placeholder: "الأهداف، كل هدف في سطر" }); gg.value = e.goals.join("\n"); gg.oninput = function(){ e.goals = gg.value.split("\n").map(function(x){ return x.trim(); }).filter(Boolean); }; c.appendChild(gg);
      var tl = h("div", { class: "tools" });
      tl.appendChild(btn("↑", "", function(){ if (i){ var x = nd.entries.splice(i, 1)[0]; nd.entries.splice(i-1, 0, x); draw(); } }));
      tl.appendChild(btn("↓", "", function(){ if (i < nd.entries.length-1){ var x = nd.entries.splice(i, 1)[0]; nd.entries.splice(i+1, 0, x); draw(); } }));
      tl.appendChild(btn("حذف", "", function(){ nd.entries.splice(i, 1); draw(); }));
      c.appendChild(tl); list.appendChild(c);
    });
  }
  draw();
  var t = h("div", { class: "tools" });
  t.appendChild(btn("+ حصة", "", function(){ var last = nd.entries[nd.entries.length-1]; nd.entries.push({ n: (last ? (last.n || nd.entries.length) : 0) + 1, day: last ? WEEK[(WEEK.indexOf(last.day) + 1) % 6] : "السبت", kind: "lesson", title: "", goals: [], qs: [] }); draw(); }));
  t.appendChild(btn("حفظ", "pri", function(){ if (!nd.entries.length){ toast("أضف حصة واحدة على الأقل"); return; } setData(L, "plan", nd); toast("حُفظت الخطة"); bd._rr(); }));
  t.appendChild(btn("إلغاء", "", function(){ bd._rr(); }));
  bd.appendChild(t);
  bd._rr = function(){ bd.innerHTML = ""; renderCard(L, d, bd, function(){ bd._rr(); }); };
}

/* ---------- ٣. مراجعة محتوى السكورم وتعديله ---------- */
var _renderScorm0 = renderScorm;
renderScorm = function(L, bd, data, st){
  _renderScorm0(L, bd, data, st);
  var b = h("button", { class: "btn pri wide", style: "margin-top:8px" }, "مراجعة المحتوى وتعديله");
  b.onclick = function(){ go("scormEdit", { id: L.id, k: "scorm" }); };
  bd.appendChild(b);
};
var _renderCscorm0 = renderCscorm;
renderCscorm = function(L, d, bd, data, st){
  _renderCscorm0(L, d, bd, data, st);
  var b = h("button", { class: "btn pri wide", style: "margin-top:8px" }, "مراجعة العنوان والأسئلة وتعديلها");
  b.onclick = function(){ go("scormEdit", { id: L.id, k: "cscorm" }); };
  bd.appendChild(b);
};
var _ntp0 = newTaskPrompt;
newTaskPrompt = function(k, L, o){
  var s = _ntp0(k, L, o);
  if (k === "cscorm") s = s.replace(newShape(k), "- ضع كل أسئلة النشاط (بما فيها التقييم الختامي) في وسم واحد: <script type=\"application/json\" id=\"mta-questions\">[{\"q\":\"السؤال\",\"o\":[\"خيار\",\"خيار\",\"خيار\"],\"a\":رقم الصحيح من 0}]</script>، وتقرأها الشيفرة منه بـ JSON.parse(document.getElementById('mta-questions').textContent)، ولا تكتب الأسئلة في أي مكان آخر، ليتمكن المعلم من تعديلها.\n" + newShape(k));
  return s;
};
var QRX = /(<script[^>]*id=["']mta-questions["'][^>]*>)([\s\S]*?)(<\/script>)/i;
function ed(label, val, rows, onch){
  var w = h("div", { style: "margin:6px 0" }, '<div class="mut" style="font-size:13px">' + esc(label) + '</div>');
  var el = rows ? h("textarea", { rows: String(rows), style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:6px" }) : h("input", { style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:6px" });
  el.value = val == null ? "" : val; el.oninput = function(){ onch(el.value); }; w.appendChild(el); return w;
}
function qEditor(q, i, stations, onDel){
  var c = h("div", { class: "edit-sec" }, '<b>السؤال ' + arNum(i+1) + '</b>');
  c.appendChild(ed("نص السؤال", q.q, 2, function(v){ q.q = v; }));
  q.o = q.o || ["", "", ""];
  q.o.forEach(function(o, j){ c.appendChild(ed("الخيار " + arNum(j+1), o, 0, function(v){ q.o[j] = v; })); });
  var a = h("select"); q.o.forEach(function(o, j){ a.appendChild(h("option", { value: j }, "الصحيح: الخيار " + arNum(j+1))); }); a.value = q.a || 0; a.onchange = function(){ q.a = +a.value; }; c.appendChild(a);
  if (q.e !== undefined) c.appendChild(ed("التعليل", q.e, 0, function(v){ q.e = v; }));
  if (stations){ var p = h("select"); stations.forEach(function(s, j){ p.appendChild(h("option", { value: j+1 }, "المحطة: " + esc(s.name))); }); p.value = q.p || 1; p.onchange = function(){ q.p = +p.value; }; c.appendChild(p); }
  c.appendChild(btn("حذف السؤال", "", onDel));
  return c;
}
SCREENS.scormEdit = function(arg){
  var L = lessonById(arg.id), st = L && L.cards[arg.k]; if (!st || !st.data){ back(); return; }
  $("ttl").textContent = "مراجعة المحتوى";
  var m = $("main"); m.innerHTML = "";
  var D = JSON.parse(JSON.stringify(st.data));
  function sec(title, fill){ var box = h("details", { class: "card", style: "margin-bottom:10px" }, '<summary><b>' + esc(title) + '</b></summary>'); fill(box); m.appendChild(box); return box; }
  function save(){ setData(L, arg.k, D); toast("حُفظ المحتوى"); back(); }
  if (arg.k === "cscorm"){
    sec("العنوان", function(b){ b.appendChild(ed("عنوان النشاط", D.title, 0, function(v){ D.title = v; })); }).open = true;
    var mm = QRX.exec(D.html), qs = null;
    try { qs = mm ? JSON.parse(mm[2]) : null; } catch(e){ qs = null; }
    if (!qs){ m.appendChild(h("div", { class: "info" }, "أسئلة هذا النشاط مكتوبة داخل شيفرته، فلا يمكن تعديلها هنا. اطلب التعديل من شريط الذكاء الاصطناعي، أو أعد التوليد ليُكتب بالصيغة الجديدة القابلة للتعديل.")); }
    else sec("الأسئلة (" + arNum(qs.length) + ")", function(b){
      function draw(){ b.querySelectorAll(".edit-sec,.tools").forEach(function(x){ x.remove(); });
        qs.forEach(function(q, i){ b.appendChild(qEditor(q, i, null, function(){ qs.splice(i, 1); draw(); })); });
        var t = h("div", { class: "tools" }); t.appendChild(btn("+ سؤال", "", function(){ qs.push({ q: "", o: ["", "", ""], a: 0 }); draw(); })); t.appendChild(aiQBtn(L, function(q){ qs.push({ q: q.q, o: q.o, a: q.a }); draw(); })); b.appendChild(t); }
      draw(); b.open = true;
    });
    var sv = h("button", { class: "btn pri wide" }, "حفظ"); sv.onclick = function(){
      if (qs){ var bad = qs.filter(function(q){ return !q.q || q.o.filter(Boolean).length < 2; }); if (bad.length){ toast("أكمل نص كل سؤال وخيارين على الأقل"); return; }
        D.html = D.html.replace(QRX, function(all, a, b2, c){ return a + JSON.stringify(qs.map(function(q){ return { q: q.q, o: q.o.filter(function(x){ return x !== ""; }), a: q.a }; })).replace(/<\//g, "<\\/") + c; }); }
      save(); };
    m.appendChild(sv); return;
  }
  var X = D.lesson;
  sec("العنوان والقول", function(b){
    b.appendChild(ed("عنوان الدرس", X.title, 0, function(v){ X.title = v; }));
    b.appendChild(ed("العنوان الفرعي", X.subtitle, 0, function(v){ X.subtitle = v; }));
    b.appendChild(ed("بيت الشعر أو القول (فارغ = بلا)", X.quote ? X.quote.t : "", 2, function(v){ X.quote = v ? { t: v, by: X.quote ? X.quote.by : "" } : null; }));
    b.appendChild(ed("قائله", X.quote ? X.quote.by : "", 0, function(v){ if (X.quote) X.quote.by = v; }));
  }).open = true;
  function listSec(title, arr, get, set, mk){
    sec(title, function(b){
      function draw(){ b.querySelectorAll(".edit-sec,.tools").forEach(function(x){ x.remove(); });
        arr.forEach(function(it, i){ var c = h("div", { class: "edit-sec" }); c.appendChild(ed(arNum(i+1), get(it), 2, function(v){ set(arr, i, v); })); c.appendChild(btn("حذف", "", function(){ arr.splice(i, 1); draw(); })); b.appendChild(c); });
        var t = h("div", { class: "tools" }); t.appendChild(btn("+ إضافة", "", function(){ arr.push(mk()); draw(); })); b.appendChild(t); }
      draw();
    });
  }
  listSec("الأهداف", X.goals, function(g){ return g.t; }, function(a, i, v){ a[i].t = v; }, function(){ return { t: "" }; });
  listSec("مشاهد القصة", X.story, function(s){ return s; }, function(a, i, v){ a[i] = v; }, function(){ return ""; });
  sec("المحطات", function(b){
    X.sections.forEach(function(s, i){
      var c = h("div", { class: "edit-sec" }, '<b>المحطة ' + arNum(i+1) + '</b>');
      c.appendChild(ed("الاسم", s.name, 0, function(v){ s.name = v; }));
      c.appendChild(ed("الوصف", s.sub, 0, function(v){ s.sub = v; }));
      c.appendChild(ed("نص المحطة", s.text, 5, function(v){ s.text = v; }));
      if (s.check) c.appendChild(qEditor(s.check, 0, null, function(){ delete s.check; c.querySelector(".edit-sec").remove(); }));
      b.appendChild(c);
    });
  });
  sec("بنك أسئلة التحدي الختامي (" + arNum(X.bank.length) + ")", function(b){
    function draw(){ b.querySelectorAll(":scope > .edit-sec, :scope > .tools").forEach(function(x){ x.remove(); });
      X.bank.forEach(function(q, i){ b.appendChild(qEditor(q, i, X.sections, function(){ X.bank.splice(i, 1); draw(); })); });
      var t = h("div", { class: "tools" }); t.appendChild(btn("+ سؤال", "", function(){ X.bank.push({ p: 1, q: "", o: ["", "", ""], a: 0, e: "" }); draw(); }));
      t.appendChild(aiQBtn(L, function(q){ X.bank.push({ p: 1, q: q.q, o: q.o.slice(0, 3), a: Math.min(q.a, 2), e: q.e || "" }); draw(); })); b.appendChild(t); }
    draw();
  });
  sec("عبارات صح وخطأ (" + arNum(X.tf.length) + ")", function(b){
    function draw(){ b.querySelectorAll(".edit-sec,.tools").forEach(function(x){ x.remove(); });
      X.tf.forEach(function(t2, i){ var c = h("div", { class: "edit-sec" }); c.appendChild(ed("العبارة", t2[0], 2, function(v){ t2[0] = v; }));
        var s = h("select"); s.innerHTML = '<option value="1">صحيحة</option><option value="0">خاطئة</option>'; s.value = t2[1] ? "1" : "0"; s.onchange = function(){ t2[1] = s.value === "1"; }; c.appendChild(s);
        c.appendChild(btn("حذف", "", function(){ X.tf.splice(i, 1); draw(); })); b.appendChild(c); });
      var t = h("div", { class: "tools" }); t.appendChild(btn("+ عبارة", "", function(){ X.tf.push(["", true]); draw(); })); b.appendChild(t); }
    draw();
  });
  sec("أزواج الألعاب (" + arNum(X.pairs.length) + ")", function(b){
    function draw(){ b.querySelectorAll(".edit-sec,.tools").forEach(function(x){ x.remove(); });
      X.pairs.forEach(function(p, i){ var c = h("div", { class: "edit-sec" }); c.appendChild(ed("الكلمة", p.w, 0, function(v){ p.w = v; })); c.appendChild(ed("معناها أو ضدها", p.m, 0, function(v){ p.m = v; })); c.appendChild(btn("حذف", "", function(){ X.pairs.splice(i, 1); draw(); })); b.appendChild(c); });
      var t = h("div", { class: "tools" }); t.appendChild(btn("+ زوج", "", function(){ X.pairs.push({ w: "", m: "", k: "معنى" }); draw(); })); b.appendChild(t); }
    draw();
  });
  var sv = h("button", { class: "btn pri wide" }, "حفظ المحتوى");
  sv.onclick = function(){
    X.bank = X.bank.filter(function(q){ return q.q && q.o.filter(Boolean).length >= 2; }); X.bank.forEach(function(q){ q.o = q.o.filter(function(x){ return x !== ""; }); if (q.a >= q.o.length) q.a = 0; });
    if (X.bank.length < 5){ toast("يلزم ٥ أسئلة كاملة على الأقل في البنك"); return; }
    X.tf = X.tf.filter(function(t){ return t[0]; }); X.pairs = X.pairs.filter(function(p){ return p.w && p.m; }); X.story = X.story.filter(Boolean); X.goals = X.goals.filter(function(g){ return g.t; });
    D.lesson = X; save();
  };
  m.appendChild(sv);
};
function aiQBtn(L, add){
  return btn("أضف سؤالاً بالذكاء الاصطناعي", "", function(){
    busy(true, "يكتب الذكاء الاصطناعي سؤالاً…");
    aiCall([{ text: ctx(L) + "\n\nاكتب سؤال اختيار من متعدد واحداً جديداً من البطاقة بثلاثة خيارات وخيار صحيح واحد. أخرج JSON بالشكل: {\"q\":\"السؤال\",\"o\":[\"خيار\",\"خيار\",\"خيار\"],\"a\":0,\"e\":\"تعليل قصير\"}" }], { temp: 0.8 }).then(function(r){
      busy(false); var q = normQ({ type: "mc", q: r.q, o: r.o, a: r.a, e: r.e }); if (!q || q.type !== "mc"){ toast("لم يصل سؤال صالح"); return; }
      approve("إضافة هذا السؤال؟", esc(q.q) + "\n" + q.o.map(function(o, j){ return (j === q.a ? "✓ " : "• ") + esc(o); }).join("\n"), function(){ add(q); });
    }, function(e){ busy(false); alert(e.message); });
  });
}

/* ---------- ٤. كود الموديل: معاينة وتنسيق محفوظ ---------- */
var MSTYLE0 = { pri: "#3f3d9e", soft: "#efeefb", acc: "#b8762a", accs: "#fbf3e6", ink: "#23213f", ok: "#2f6f8f", bg: "#ffffff", font: "Tahoma,Arial,sans-serif", size: 16, titleSize: 22, radius: 14, header: "solid", border: "thin" };
function MS(){ return Object.assign({}, MSTYLE0, S.mstyle || {}); }
moodleHTML = function(L, ks, withAns){
  var C = MS(), font = "font-family:" + C.font + ";";
  var bd = C.border === "none" ? "border:0;" : C.border === "accent" ? "border:2px solid " + C.acc + ";" : "border:1px solid #dddbef;";
  var hdr = C.header === "gradient" ? "background:linear-gradient(135deg," + C.pri + "," + C.acc + ");color:#ffffff;" : C.header === "light" ? "background:" + C.soft + ";color:" + C.pri + ";border:2px solid " + C.pri + ";" : "background:" + C.pri + ";color:#ffffff;";
  var html = '<div dir="rtl" style="' + font + 'color:' + C.ink + ';line-height:1.9;font-size:' + C.size + 'px;max-width:820px;margin:0 auto;background:' + C.bg + ';">';
  html += '<div style="' + hdr + 'border-radius:' + C.radius + 'px;padding:16px 18px;margin-bottom:16px;"><div style="font-size:' + C.titleSize + 'px;font-weight:bold;">' + esc(arNum(L.name)) + '</div>' +
    (L.meta.subject || L.meta.grade ? '<div style="font-size:' + (C.size - 2) + 'px;opacity:.9;">' + esc(arNum([L.meta.subject, L.meta.grade].filter(Boolean).join(" – "))) + '</div>' : '') + '</div>';
  ks.forEach(function(k){
    var d = cardDef(k), data = L.cards[k].data;
    html += '<div style="' + bd + 'border-radius:' + C.radius + 'px;padding:14px 16px;margin-bottom:14px;background:#ffffff;">';
    html += '<div style="font-size:' + (C.titleSize - 3) + 'px;font-weight:bold;color:' + C.pri + ';border-bottom:2px solid ' + C.soft + ';padding-bottom:6px;margin-bottom:10px;">' + esc(d.t) + '</div>';
    if (data.sections){ data.sections.forEach(function(s){ if (s.h) html += '<div style="font-weight:bold;color:' + C.acc + ';margin:10px 0 4px;">' + esc(arNum(s.h)) + '</div>'; html += '<div style="white-space:pre-line;">' + esc(arNum(s.b)) + '</div>'; }); }
    else if (data.questions){
      data.questions.forEach(function(q, i){ html += '<div style="background:' + C.soft + ';border-radius:' + Math.max(4, C.radius - 4) + 'px;padding:10px 12px;margin:8px 0;"><div style="font-weight:bold;">' + esc(arNum("السؤال " + (i+1) + ": " + q.q)) + '</div><div style="white-space:pre-line;">' + esc(arNum(q.type === "tf" ? "( صح / خطأ )" : q.o.map(function(x, j){ return LET[j] + ") " + x; }).join("\n"))) + '</div></div>'; });
      if (withAns) html += '<div style="background:' + C.accs + ';border-radius:' + Math.max(4, C.radius - 4) + 'px;padding:10px 12px;margin-top:10px;"><div style="font-weight:bold;color:' + C.acc + ';">الإجابات</div><div style="white-space:pre-line;">' + esc(data.questions.map(function(q, i){ return arNum("إجابة السؤال " + (i+1) + ": " + qAns(q)); }).join("\n")) + '</div></div>';
    } else if (data.entries){ html += planHTML(L, data, PREF.get("planFmt", "cards"), true); }
    else if (data.parts){ data.parts.forEach(function(p){ html += '<div style="background:' + C.soft + ';border-radius:' + Math.max(4, C.radius - 4) + 'px;padding:10px 12px;margin:8px 0;"><div style="font-weight:bold;color:' + C.pri + ';">' + esc(arNum(p.h)) + '</div><div style="white-space:pre-line;">' + esc(partText(p, withAns ? "all" : "noans").split("\n").slice(1).join("\n").replace(/^\n+/, "")) + '</div></div>'; }); }
    else if (data.items){ data.items.forEach(function(x, i){ html += '<div style="background:' + C.soft + ';border-radius:' + Math.max(4, C.radius - 4) + 'px;padding:10px 12px;margin:8px 0;"><div style="font-weight:bold;">' + esc(arNum("السؤال " + (i+1) + ": " + x.q)) + '</div>' + (withAns !== false ? '<div style="white-space:pre-line;color:' + C.ok + ';">' + esc(arNum(x.a)) + '</div>' : '') + '</div>'; }); }
    html += '</div>';
  });
  if (S.teacher) html += '<div style="text-align:center;color:#6b6987;font-size:14px;margin-top:6px;">إعداد المعلم ' + esc(S.teacher) + '</div>';
  return html + '</div>';
};
renderMoodle = function(L, bd){
  var avail = CARDS.filter(function(d){ return ["local","scorm","test","cscorm","poster"].indexOf(d.fmt) < 0 && L.cards[d.k] && L.cards[d.k].data; });
  if (!avail.length){ bd.appendChild(h("p", { class: "mut" }, "ولّد بعض البطاقات أولاً، ثم اختر هنا ما تريد تحويله إلى كود.")); return; }
  bd.appendChild(h("div", { class: "info" }, "اختر البطاقات، ثم انسخ الكود. في محرر الموديل اضغط زر الكود المصدري &lt;/&gt; والصق الكود، ثم احفظ."));
  var savedK = PREF.get("mcodeKs", []), boxes = [];
  var all = h("label", { class: "check-row" }, '<input type="checkbox"><b>الكل</b>'); bd.appendChild(all);
  avail.forEach(function(d){ var r = h("label", { class: "check-row" }, '<input type="checkbox" data-k="' + d.k + '"' + (savedK.indexOf(d.k) > -1 ? " checked" : "") + '>' + esc(d.t)); boxes.push(r.querySelector("input")); bd.appendChild(r); });
  var ans = h("label", { class: "check-row" }, '<input type="checkbox"' + (PREF.get("mcodeAns", false) ? " checked" : "") + '><span>تضمين الإجابات</span>'); bd.appendChild(ans);
  all.querySelector("input").onchange = function(){ var v = this.checked; boxes.forEach(function(b){ b.checked = v; }); };
  var out = h("div"); var make = h("button", { class: "btn pri wide", style: "margin-top:10px" }, "أنشئ الكود"); bd.appendChild(make); bd.appendChild(out);
  function build(){
    var ks = boxes.filter(function(b){ return b.checked; }).map(function(b){ return b.dataset.k; });
    if (!ks.length){ toast("اختر بطاقة واحدة على الأقل"); return; }
    PREF.set("mcodeKs", ks); PREF.set("mcodeAns", ans.querySelector("input").checked);
    var code = moodleHTML(L, ks, ans.querySelector("input").checked); out.innerHTML = "";
    var view = PREF.get("mcodeView", "preview");
    var tabs = h("div"); [["preview","معاينة"],["code","عرض الكود"]].forEach(function(x){ var c = h("button", { class: "chip" + (view === x[0] ? " on" : "") }, x[1]); c.onclick = function(){ PREF.set("mcodeView", x[0]); build(); }; tabs.appendChild(c); });
    out.appendChild(tabs);
    if (view === "preview"){ var fr = h("iframe", { style: "width:100%;height:60vh;border:1px solid var(--line);border-radius:10px;background:#fff", sandbox: "" }); fr.srcdoc = '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:8px">' + code + '</body></html>'; out.appendChild(fr); }
    else { var ta = h("textarea", { class: "code", readonly: "readonly" }); ta.value = code; out.appendChild(ta); }
    var cp = h("button", { class: "btn acc wide", style: "margin-top:8px" }, "نسخ الكود"); cp.onclick = function(){ copyText(code); }; out.appendChild(cp);
    out.appendChild(styleBar(build));
  }
  make.onclick = build;
  if (savedK.length) build();
};
function styleBar(rebuild){
  var w = h("div", { class: "aibar" }, '<div class="mut" style="margin-bottom:4px">تنسيق الكود بالذكاء الاصطناعي (يُحفظ للمرات القادمة)</div>');
  function ask(req){
    busy(true, "يجهّز الذكاء الاصطناعي التنسيق…");
    aiCall([{ text: "قالب تنسيق كود صفحة تعليمية عربية للموديل بصيغة JSON:\n" + JSON.stringify(MS()) + "\nالمفاتيح: pri اللون الرئيسي، soft خلفية الأسئلة، acc لون العناوين الفرعية، accs خلفية الإجابات، ink لون النص، ok لون الإجابات، bg خلفية الصفحة، font الخط، size حجم النص، titleSize حجم العنوان، radius استدارة الحواف، header (solid أو gradient أو light)، border (thin أو none أو accent).\nطلب المعلم: " + req +
      "\nعدّل القالب بحسب الطلب بألوان متناسقة مريحة للقراءة. أخرج JSON بالشكل: {\"style\":{القالب كاملاً},\"explain\":\"وصف قصير للتغيير\"}" }], { temp: 0.5 }).then(function(r){
      busy(false); if (!r.style){ toast("لم يصل تنسيق"); return; }
      previewStyle(r.style, clean(r.explain), rebuild);
    }, function(e){ busy(false); alert(e.message); });
  }
  ["ألوان أهدأ","عناوين أكبر","إطار ذهبي للبطاقات","رأس متدرج الألوان","خط أكبر للقراءة"].forEach(function(q){ var c = h("button", { class: "chip" }, q); c.onclick = function(){ ask(q); }; w.appendChild(c); });
  var sg = h("button", { class: "chip" }, "اقترح عليّ"); sg.onclick = function(){
    busy(true, "يقترح الذكاء الاصطناعي تنسيقات…");
    aiCall([{ text: "قالب التنسيق الحالي: " + JSON.stringify(MS()) + "\nاقترح ٤ تنسيقات تعليمية جذابة مختلفة لصفحة عربية في الموديل بنفس المفاتيح. أخرج JSON بالشكل: {\"suggestions\":[{\"title\":\"اسم قصير\",\"style\":{القالب كاملاً}}]}" }], { temp: 0.8 }).then(function(r){
      busy(false); var list = (r.suggestions || []).filter(function(x){ return x && x.style; });
      if (!list.length){ toast("لم تصل اقتراحات"); return; }
      var b = h("div");
      list.forEach(function(sx){ var c = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(clean(sx.title)) + '</b><div>' + ["pri","acc","soft","accs"].map(function(k){ return '<span style="display:inline-block;width:22px;height:22px;border-radius:6px;margin-inline-end:4px;border:1px solid #ccc;background:' + esc(sx.style[k] || "#fff") + '"></span>'; }).join("") + '</div></div>');
        c.appendChild(btn("معاينة", "pri", function(){ document.querySelector("body > .busy.show").remove(); previewStyle(sx.style, clean(sx.title), rebuild); })); b.appendChild(c); });
      modal("تنسيقات مقترحة", b);
    }, function(e){ busy(false); alert(e.message); });
  }; w.appendChild(sg);
  var rs = h("button", { class: "chip" }, "استعادة التنسيق الأصلي"); rs.onclick = function(){ delete S.mstyle; saveS(); rebuild(); toast("أُعيد التنسيق الأصلي"); }; w.appendChild(rs);
  var a = h("div", { class: "ask" }), inp = h("input", { placeholder: "اكتب طلبك: خلفية زرقاء فاتحة، عناوين خضراء…" }), b = h("button", { class: "btn pri sm" }, "نفّذ");
  b.onclick = function(){ if (inp.value.trim()) ask(inp.value.trim()); }; a.appendChild(inp); a.appendChild(b); w.appendChild(a);
  return w;
}
function previewStyle(style, explain, rebuild){
  var old = S.mstyle; S.mstyle = Object.assign({}, MSTYLE0, style);
  var L0 = { name: "مثال: درس المعلم", meta: { subject: "اللغة العربية", grade: "السابع" }, cards: { x: { data: { sections: [{ h: "عنوان فرعي", b: "نص تجريبي للمعاينة." }] } }, y: { data: { questions: [{ type: "mc", q: "سؤال تجريبي؟", o: ["خيار", "خيار"], a: 0 }] } } } };
  var _cd = cardDef; cardDef = function(k){ return k === "x" ? { t: "الملخص" } : k === "y" ? { t: "الواجب" } : _cd(k); };
  var code = moodleHTML(L0, ["x", "y"], true); cardDef = _cd;
  S.mstyle = old;
  var fr = h("iframe", { style: "width:100%;height:45vh;border:1px solid var(--line);border-radius:10px;background:#fff", sandbox: "" });
  fr.srcdoc = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="margin:8px">' + code + '</body></html>';
  var b = h("div"); if (explain) b.appendChild(h("p", { class: "mut" }, esc(explain))); b.appendChild(fr);
  modal("معاينة التنسيق", b, [{ t: "موافق واحفظه", pri: true, fn: function(){ S.mstyle = Object.assign({}, MSTYLE0, style); saveS(); rebuild(); toast("حُفظ التنسيق للمرات القادمة"); } }, { t: "رفض" }]);
}

/* ---------- الرئيسية والإعدادات ---------- */
var _home0 = SCREENS.home;
SCREENS.home = function(){
  _home0();
  var c = h("div", { class: "card" }, '<h2>الطلاب والموديل</h2>');
  var r = h("div", { class: "row" });
  r.appendChild(btn("الطلاب والرسائل", "pri", function(){ go("students"); }));
  r.appendChild(btn("الموديل", "pri", function(){ go("moodle"); }));
  if (MD.logged()) r.appendChild(btn("التقارير", "", function(){ go("mreports"); }));
  r.appendChild(btn("مكتبتي", "", function(){ go("library"); }));
  r.appendChild(btn("سجل العمليات", "", function(){ go("ops"); }));
  c.appendChild(r);
  var m = $("main"); m.insertBefore(c, m.children[1] || null);
};
var _set0 = SCREENS.settings;
SCREENS.settings = function(first){
  _set0(first);
  if (first) return;
  var c = h("div", { class: "card" }, '<h2>الاختيارات المحفوظة</h2><p class="mut">يحفظ التطبيق اختياراتك (الشعب، الأسبوع، أشكال العرض، الرسائل، التنسيق…) ويعتمدها تلقائياً.</p>');
  c.appendChild(btn("استعادة الاختيارات الافتراضية", "", function(){ if (confirm("مسح كل الاختيارات المحفوظة والعودة إلى الافتراضي؟")){ PREF.reset(); toast("أُعيدت الاختيارات الافتراضية"); } }));
  $("main").appendChild(c);
};
if (CUR && CUR.s === "home") SCREENS.home();
