/* ===== العمليات: إعادة المحاولة، سجل العمليات، شريط التقدم، التصغير، الاستكمال، التشخيص، مخزن الملفات ===== */

/* ---------- مخزن كبير (IndexedDB) للملفات والتقارير ---------- */
var BIG = (function(){
  var dbp = null;
  function db(){
    if (dbp) return dbp;
    dbp = new Promise(function(res, rej){ var r = indexedDB.open("mta_big", 1); r.onupgradeneeded = function(){ r.result.createObjectStore("kv"); }; r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; });
    return dbp;
  }
  function tx(mode, fn){ return db().then(function(d){ return new Promise(function(res, rej){ var t = d.transaction("kv", mode), s = t.objectStore("kv"), out = fn(s); t.oncomplete = function(){ res(out && out.result !== undefined ? out.result : undefined); }; t.onerror = function(){ rej(t.error); }; }); }); }
  return {
    get: function(k){ return tx("readonly", function(s){ return s.get(k); }); },
    set: function(k, v){ return tx("readwrite", function(s){ s.put(v, k); }); },
    del: function(k){ return tx("readwrite", function(s){ s.delete(k); }); }
  };
})();

/* ---------- التشخيص ---------- */
var DIAG = DB.get("diag", []);
function diag(e){ e.t = new Date().toISOString(); DIAG.push(e); if (DIAG.length > 300) DIAG = DIAG.slice(-300); DB.set("diag", DIAG); }
function diagText(){
  var s = MD.st() || {};
  return JSON.stringify({ app: "مساعد معلم موديل", site: s.url, release: s.release, ua: navigator.userAgent, events: DIAG }, null, 1);
}
function cleanUrl(u){ return String(u || "").replace(/(wstoken|token|password|key|sesskey|privatetoken)=[^&]*/gi, "$1=…"); }

/* ---------- إعادة المحاولة التلقائية عند ضغط الموقع ---------- */
var NET_STATUS = function(){};
(function(){
  var raw = NET.req;
  function transient(msg){ return /resolve host|No address|UnknownHost|timeout|timed out|Connection reset|ECONN|Failed to connect|failed to connect|unexpected end|SocketException|SSL|EOF|Software caused|Network is unreachable|connection abort|closed/i.test(msg || ""); }
  function friendly(msg){
    if (/resolve host|No address|UnknownHost|Network is unreachable/i.test(msg)) return "تعذّر الوصول إلى الإنترنت أو إلى عنوان الموقع. تأكد من الشبكة ثم أعد المحاولة.";
    if (/timeout|timed out/i.test(msg)) return "انتهت مهلة الاتصال، الموقع بطيء الآن. أعد المحاولة بعد قليل.";
    return "تعذّر الاتصال بالموقع: " + msg;
  }
  NET.req = function(spec){
    var tries = spec.noRetry ? 1 : (spec.retries || 6), n = 0;
    function wait(i){ NET_STATUS("الموقع مشغول، أعيد المحاولة (" + arNum(i + 1) + " من " + arNum(tries) + ")…"); return new Promise(function(r){ setTimeout(r, 2000 * i); }); }
    function attempt(){
      n++;
      return raw(Object.assign({}, spec)).then(function(r){
        if ([500, 502, 503, 504, 520, 521, 522, 523, 524, 429].indexOf(r.status) > -1){
          diag({ kind: "http", url: cleanUrl(spec.url), status: r.status, n: n });
          if (n < tries) return wait(n).then(attempt);
          throw new Error("الموقع مشغول الآن (" + r.status + ")، أعدت المحاولة " + arNum(tries) + " مرات دون نجاح. حاول بعد قليل.");
        }
        if (r.status >= 400) diag({ kind: "http", url: cleanUrl(spec.url), status: r.status, snippet: String(r.text || "").slice(0, 300) });
        return r;
      }, function(e){
        var m = String(e && e.message || e).replace(/^تعذّر الاتصال: /, "");
        diag({ kind: "net", url: cleanUrl(spec.url), err: m, n: n });
        if (n < tries && transient(m)) return wait(n).then(attempt);
        throw new Error(friendly(m));
      });
    }
    return attempt();
  };
})();

/* ---------- شريط علوي: تحديث، ونافذة الانتظار: إخفاء ---------- */
(function(){
  var top = document.querySelector(".top");
  if (top && !$("bRef")){
    var r = h("button", { class: "ib", id: "bRef", title: "تحديث" }, "↻");
    r.onclick = function(){ document.querySelectorAll("body > .busy.show:not(#busy):not(.task)").forEach(function(x){ x.remove(); }); busy(false); if (window.MD) MD.clearCache(); if (CUR) go(CUR.s, CUR.a, true); toast("حُدّثت الصفحة"); };
    top.insertBefore(r, $("bSet"));
  }
  var b = $("busy"), hide = h("button", { class: "btn sm hidden", id: "busyHide" }, "إخفاء والمتابعة في الخلفية");
  hide.onclick = function(){ b.classList.remove("show"); };
  b.appendChild(hide);
  var t0 = 0;
  var _busy = busy;
  busy = function(on, t, s){ _busy(on, t, s); if (on){ t0 = Date.now(); hide.classList.add("hidden"); setTimeout(function(){ if (b.classList.contains("show") && Date.now() - t0 >= 5900) hide.classList.remove("hidden"); }, 6000); } };
  NET_STATUS = function(t){ if (b.classList.contains("show")) $("busyS").textContent = t; if (TASK.cur) TASK.note(t); };
})();

/* ---------- سجل العمليات وتشغيلها ---------- */
var STEPX = {};   // منفّذو الخطوات حسب النوع
var TASK = (function(){
  var list = DB.get("ops", []), cur = null, ui = null, chip = null, stop = false;
  function save(){ DB.set("ops", list.slice(-20).map(function(o){ return Object.assign({}, o, { steps: o.steps.map(function(s){ return o.secret ? { label: s.label, status: s.status, err: s.err, type: s.type } : s; }) }); })); }
  function pct(o){ var d = o.steps.filter(function(s){ return s.status === "ok" || s.status === "fail"; }).length; return o.steps.length ? Math.round(d * 100 / o.steps.length) : 100; }
  function native(o, text){ try { if (window.MTA && MTA.progress) MTA.progress(o.title, text || "", pct(o)); } catch(e){} }
  function ensureChip(){
    if (chip) return chip;
    chip = h("button", { id: "taskChip", style: "position:fixed;bottom:16px;inset-inline-start:12px;z-index:96;background:#262450;color:#fff;border:0;border-radius:22px;padding:9px 14px;font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,.3);display:none" });
    chip.onclick = function(e){ if (!cur) return; if (e.target.classList.contains("x")){ cur.dismissed = true; save(); chip.style.display = "none"; return; } open(cur); };
    document.body.appendChild(chip); return chip;
  }
  function paint(){
    if (ui && !document.body.contains(ui.box)) ui = null;
    if (cur){
      var pc0 = pct(cur), run0 = cur.state === "run";
      ensureChip().style.display = ui ? "none" : (run0 || (cur.state === "partial" && !cur.dismissed) ? "block" : "none");
      chip.innerHTML = esc((run0 ? "⏳ " : cur.state === "partial" ? "⚠ " : "✓ ") + cur.title.slice(0, 24) + " " + arNum(pc0) + "٪") + (run0 ? "" : ' <span class="x" style="margin-inline-start:8px;padding:0 6px;border-inline-start:1px solid #fff6">✕</span>');
    }
    if (!ui) return;
    var uo = ui.o;
    var p = pct(uo), run = uo.state === "run";
    ui.bar.style.width = p + "%"; ui.pc.textContent = arNum(p) + "٪ – " + arNum(uo.steps.filter(function(s){ return s.status === "ok"; }).length) + " نجحت، " + arNum(uo.steps.filter(function(s){ return s.status === "fail"; }).length) + " فشلت، من " + arNum(uo.steps.length);
    ui.list.innerHTML = uo.steps.map(function(s){ var ic = s.status === "ok" ? "✓" : s.status === "fail" ? "✗" : s.status === "run" ? "…" : "○", col = s.status === "ok" ? "#2f6f8f" : s.status === "fail" ? "#b3261e" : "#6b6987";
      return '<div style="color:' + col + ';padding:3px 0;border-bottom:1px dashed var(--line)">' + ic + " " + esc(s.label) + (s.err ? '<div style="font-size:12.5px">' + esc(s.err) + '</div>' : "") + (s.note ? '<div style="font-size:12.5px;color:#6b6987">' + esc(s.note) + '</div>' : "") + '</div>'; }).join("");
    ui.stopB.classList.toggle("hidden", !run);
    ui.retryB.classList.toggle("hidden", run || !uo.steps.some(function(s){ return s.status === "fail"; }) || uo.secret);
  }
  function open(o){
    if (ui && document.body.contains(ui.box)){ if (ui.o === o) return; ui.box.remove(); }
    ui = null;
    var body = h("div");
    var barW = h("div", { style: "background:#ecebfb;border-radius:10px;height:14px;overflow:hidden;margin:6px 0" }), bar = h("div", { style: "background:#3f3d9e;height:100%;width:0;transition:width .3s" });
    barW.appendChild(bar); body.appendChild(barW);
    var pc = h("div", { class: "mut" }), note = h("div", { class: "mut", style: "font-size:13px;min-height:1.2em" }), list = h("div", { style: "font-size:14px;margin-top:8px;max-height:45vh;overflow:auto" });
    body.appendChild(pc); body.appendChild(note); body.appendChild(list);
    var stopB = h("button", { class: "btn" }, "إيقاف"), retryB = h("button", { class: "btn pri" }, "أعد المحاولة للفاشلة"), minB = h("button", { class: "btn" }, "تصغير"), diagB = h("button", { class: "btn sm" }, "نسخ تقرير التشخيص");
    var t = h("div", { class: "tools" }); [minB, stopB, retryB, diagB].forEach(function(x){ t.appendChild(x); });
    var box = h("div", { class: "busy show task", style: "background:rgba(30,28,70,.55);z-index:95;padding:12px" });
    var c = h("div", { class: "card", style: "max-width:560px;width:100%;margin:auto;text-align:start" }, '<h2>' + esc(o.title) + '</h2>');
    c.appendChild(body); c.appendChild(t); box.appendChild(c); document.body.appendChild(box);
    ui = { o: o, box: box, bar: bar, pc: pc, note: note, list: list, stopB: stopB, retryB: retryB };
    function close(){ box.remove(); ui = null; paint(); }
    minB.onclick = close;
    minB.textContent = o.state === "run" ? "تصغير" : "إغلاق";
    stopB.onclick = function(){ stop = true; note.textContent = "سيتوقف بعد الخطوة الحالية…"; };
    retryB.onclick = function(){ close(); resume(o, true); };
    diagB.onclick = function(){ copyText(diagText()); };
    box.addEventListener("click", function(e){ if (e.target === box) close(); });
    paint();
  }
  function runSteps(o, only){
    cur = o; stop = false; o.state = "run"; save(); paint();
    var idx = o.steps.map(function(s, i){ return i; }).filter(function(i){ return only ? only(o.steps[i]) : o.steps[i].status !== "ok"; });
    var chain = Promise.resolve();
    idx.forEach(function(i, pos){
      chain = chain.then(function(){
        if (stop || pos === 0) return;
        return new Promise(function(r){ setTimeout(r, 1000); }); /* فاصل ثانية بين عمليات الجماعة */
      }).then(function(){
        if (stop) return;
        var s = o.steps[i]; s.status = "run"; s.err = ""; s.note = ""; paint(); native(o, s.label);
        var fx = STEPX[s.type] || o.fx && o.fx[s.type];
        if (!fx){ s.status = "fail"; s.err = "لا يمكن استكمال هذه الخطوة بعد إغلاق التطبيق"; return; }
        var transient = window.TRANSIENT || /(502|503|504|429|مشغول|الإنترنت|الشبكة|timeout|انقطع|تعذّر الوصول|network|reset|aborted)/i;
        function tryFx(n){ return fx(s.spec, s).catch(function(e){ var msg = e.message || String(e); if (n < 5 && !stop && transient.test(msg)){ s.note = "تعذّر الاتصال، محاولة " + arNum(n + 2) + " من ٦…"; paint(); return new Promise(function(r){ setTimeout(r, 2500); }).then(function(){ return tryFx(n + 1); }); } throw e; }); }
        return tryFx(0).then(function(note){ s.status = "ok"; s.note = (note || ""); diag({ kind: "stepok", title: o.title, label: s.label, note: s.note || "" }); }, function(e){ s.status = "fail"; s.err = e.message || String(e); diag({ kind: "step", title: o.title, label: s.label, err: s.err }); })
          .then(function(){ save(); paint(); });
      });
    });
    return chain.then(function(){
      var failed = o.steps.some(function(s){ return s.status === "fail"; }), pending = o.steps.some(function(s){ return s.status === "pending" || s.status === "run"; });
      o.steps.forEach(function(s){ if (s.status === "run") s.status = "pending"; });
      o.state = failed || pending ? "partial" : "done"; o.ended = Date.now(); save(); paint();
      try { if (window.MTA && MTA.progressDone) MTA.progressDone(o.title + ": " + (o.state === "done" ? "اكتملت" : "انتهت مع أخطاء")); } catch(e){}
      if (ui){ ui.note.textContent = o.state === "done" ? "اكتملت العملية بنجاح." : stop ? "أُوقفت العملية. اضغط «استكمل» لاحقاً لإكمال ما تبقى." : "انتهت مع أخطاء: أعد المحاولة للفاشلة."; ui.box.querySelector(".tools .btn").textContent = "إغلاق"; }
      else toast(o.title + (o.state === "done" ? ": اكتملت ✓" : ": انتهت مع أخطاء، اضغط الشارة"), 4000);
      if (o.done) try { o.done(o); } catch(e){}
      return o;
    });
  }
  function start(title, steps, opts){
    opts = opts || {};
    var o = { id: uid(), title: title, created: Date.now(), state: "run", secret: !!opts.secret, steps: steps.map(function(s){ return { type: s.type, label: s.label, spec: s.spec, status: "pending", err: "" }; }), fx: opts.fx, done: opts.done };
    list.push(o); save();
    if (!opts.minimized) open(o); else paint();
    return runSteps(o);
  }
  function resume(o, failedOnly){
    if (!o){ toast("لا توجد عملية تحتاج استكمالاً"); return Promise.resolve(); }
    if (cur && cur.state === "run"){ toast("انتظر حتى تنتهي العملية الجارية"); return; }
    open(o);
    return runSteps(o, failedOnly ? function(s){ return s.status === "fail"; } : null);
  }
  function lastUnfinished(){ for (var i = list.length - 1; i >= 0; i--){ var o = list[i]; if (!o.secret && !o.dismissed && o.steps.some(function(s){ return s.status !== "ok"; })) return o; } return null; }
  return { dismiss: function(o){ o.dismissed = true; save(); if (chip && cur === o) chip.style.display = "none"; }, start: start, resume: resume, open: open, list: function(){ return list; }, lastUnfinished: lastUnfinished, get cur(){ return cur && cur.state === "run" ? cur : null; }, note: function(t){ if (ui) ui.note.textContent = t; } };
})();
/* عند فتح التطبيق: أي عملية كانت جارية تُعرض كـ «لم تكتمل» */
(function(){ var l = DB.get("ops", []), ch = false; l.forEach(function(o){ if (o.state === "run"){ o.state = "partial"; o.steps.forEach(function(s){ if (s.status === "run") s.status = "pending"; }); ch = true; } }); if (ch) DB.set("ops", l); })();

/* شاشة سجل العمليات */
SCREENS.ops = function(){
  $("ttl").textContent = "سجل العمليات";
  var m = $("main"); m.innerHTML = "";
  var L = TASK.list().slice().reverse();
  var c = h("div", { class: "card" }, '<h2>العمليات الأخيرة</h2>');
  if (!L.length) c.appendChild(h("p", { class: "mut" }, "لا توجد عمليات بعد."));
  L.forEach(function(o){
    var ok = o.steps.filter(function(s){ return s.status === "ok"; }).length, fl = o.steps.filter(function(s){ return s.status === "fail"; }).length, pd = o.steps.length - ok - fl;
    var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(o.title) + '</b><span class="mut">' + esc(new Date(o.created).toLocaleString("ar")) + ' • ✓' + arNum(ok) + (fl ? ' • ✗' + arNum(fl) : '') + (pd ? ' • لم تُنفّذ ' + arNum(pd) : '') + '</span></div>');
    it.appendChild(btn("التفاصيل", "", function(){ TASK.open(o); }));
    if (!o.secret && (fl || pd)) it.appendChild(btn("استكمل", "pri", function(){ TASK.resume(o); }));
    c.appendChild(it);
  });
  m.appendChild(c);
  var d = h("div", { class: "card" }, '<h2>التشخيص</h2><p class="mut">إن تكرر خطأ، انسخ هذا التقرير وأرسله لي. لا يحوي كلمات سر ولا بيانات طلاب.</p>');
  d.appendChild(btn("نسخ تقرير التشخيص", "pri", function(){ copyText(diagText()); }));
  d.appendChild(btn("مسح السجل", "", function(){ DIAG = []; DB.set("diag", []); toast("مُسح"); }));
  m.appendChild(d);
};
