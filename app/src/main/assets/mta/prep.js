/* ===========================================================================
   prep.js — المتابعة والتحضير (نسخة ملتزمة بتعميم الأونروا)
   لا اتصال بالموديل إطلاقاً: يستورد المعلّم ملف تقرير الاختبار بنفسه (CSV/Excel)
   ويعالجه التطبيق على الجهاز: فرز، لوحات، رسائل، تقارير، تصدير، تذكيرات.
   يعيد استخدام أدوات التطبيق: readSheetFile/tableFromRows, PHONEDIR, startSend,
   htmlImage, exportTable, waNum/WACC, ACHIEVE_THEMES.
   =========================================================================== */
(function(){
  "use strict";

  /* ---------- 0. الالتزام: تعطيل أي أتمتة خلفية للموديل عند الإقلاع ---------- */
  try { if (window.MTA && MTA.bgDisable) MTA.bgDisable(); } catch(e){}
  try {
    if (window.MTA && MTA.opList && MTA.opClear){
      var q = JSON.parse(MTA.opList() || "[]");
      (q || []).forEach(function(o){ try { MTA.opClear(o.id); } catch(e){} });
    }
  } catch(e){}

  /* ---------- التخزين ---------- */
  var EXAMS = (DB.get("examImports", []) || []).filter(function(x){ return x && x.id && x.students && x.students.length; });
  function saveExams(){ try { DB.set("examImports", EXAMS.slice(-40)); } catch(e){ alert("مساحة الحفظ ممتلئة. احذف استيرادات قديمة من قائمة المتابعة."); } }
  function examById(id){ for (var i=0;i<EXAMS.length;i++) if (EXAMS[i].id === id) return EXAMS[i]; return null; }
  var CONTACTED = DB.get("examContacted", {});
  function saveContacted(){ try { DB.set("examContacted", CONTACTED); } catch(e){} }

  /* =========================================================================
     MTAX — أدوات مشتركة (محرّك الدفعات + قالب الشهادات) تستخدمها prep و admin
     ========================================================================= */
  window.MTAX = window.MTAX || {};
  MTAX.VIEWPORT = '<meta name="viewport" content="width=device-width,initial-scale=1">';
  MTAX.renderImg = function(html, width){ return NET.call("htmlToImage", [html, width || 1200]).then(function(r){ return r && r.b64 ? r.b64 : null; }); };
  /* كشف الصورة البيضاء (أحياناً تُلتقط الصفحة قبل اكتمال رسمها) */
  function b64IsBlank(b64){
    return new Promise(function(res){
      try {
        var img = new Image();
        img.onload = function(){ try {
          var c = document.createElement("canvas"); c.width = 28; c.height = 28;
          var ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, 28, 28);
          var d = ctx.getImageData(0, 0, 28, 28).data, dark = 0;
          for (var p = 0; p < d.length; p += 4){ if ((d[p] + d[p + 1] + d[p + 2]) / 3 < 120) dark++; }
          res(dark === 0);  /* لا توجد أي بكسلات داكنة = صفحة فارغة (الترويسة الداكنة مفقودة) */
        } catch(e){ res(false); } };
        img.onerror = function(){ res(false); };
        img.src = "data:image/png;base64," + b64;
      } catch(e){ res(false); }
    });
  }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  /* إنشاء صورة مع إعادة المحاولة إن خرجت بيضاء */
  MTAX.renderImgSafe = function(html, width){
    function attempt(tries, delay){
      return MTAX.renderImg(html, width).then(function(b64){
        if (!b64) return tries > 0 ? wait(delay).then(function(){ return attempt(tries - 1, delay + 120); }) : b64;
        return b64IsBlank(b64).then(function(blank){
          if (!blank || tries <= 0) return b64;
          return wait(delay).then(function(){ return attempt(tries - 1, delay + 120); });
        });
      });
    }
    return attempt(2, 140);
  };
  /* نافذة اختيار حجم الدفعة */
  MTAX.batchSizeDialog = function(cb){
    var cur = +PREF.get("batchSize", 10);
    var body = h("div", null, '<p class="mut">عدد الصور في كل دفعة (كلما قلّ قلّ احتمال التعليق):</p>');
    var row = h("div", { class: "row", style: "flex-wrap:wrap" });
    [5, 10, 20, 50].forEach(function(n){ var b = h("button", { class: "chip" + (cur === n ? " on" : "") }, arNum(n)); b.onclick = function(){ cur = n; [].forEach.call(row.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); man.value = ""; }; row.appendChild(b); });
    var allB = h("button", { class: "chip" }, "الكل"); allB.onclick = function(){ cur = 99999; [].forEach.call(row.children, function(x){ x.classList.remove("on"); }); allB.classList.add("on"); man.value = ""; }; row.appendChild(allB);
    body.appendChild(row);
    var man = h("input", { type: "number", min: "1", placeholder: "أو عدد مخصّص", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:8px" });
    body.appendChild(man);
    modal("حجم الدفعة", body, [{ t: "متابعة", pri: true, fn: function(){ var v = man.value ? Math.max(1, +man.value) : cur; PREF.set("batchSize", Math.min(v, 99999)); cb(v); } }, { t: "إلغاء" }]);
  };
  /* محرّك إنشاء الصور بالدفعات: تراكمية (لا تُمسح)، مشاركة/حفظ لكل صورة + الكل */
  MTAX.batch = function(opt){
    if (!(window.MTA && MTA.htmlToImage)){ toast("إنشاء الصور يعمل داخل التطبيق على الهاتف"); return; }
    var list = opt.list, BATCH = opt.batch || 10, width = opt.width || 1200, i = 0, stop = false, all = [];
    var prog = h("div", { class: "mut", style: "margin-bottom:8px;font-weight:700" });
    var cont = h("div", { style: "max-height:48vh;overflow:auto" });
    var body = h("div", null); body.appendChild(prog); body.appendChild(cont);
    var nextBtn = h("button", { class: "btn pri" }, "الدفعة التالية");
    var shareAllBtn = h("button", { class: "btn" }, "مشاركة الكل");
    var saveAllBtn = h("button", { class: "btn" }, "حفظ الكل");
    var tools = h("div", { class: "tools", style: "margin-top:8px" }); tools.appendChild(nextBtn); tools.appendChild(shareAllBtn); tools.appendChild(saveAllBtn); body.appendChild(tools);
    nextBtn.style.display = "none"; shareAllBtn.style.display = "none"; saveAllBtn.style.display = "none";
    modal(opt.title || "إنشاء الصور", body, [{ t: "إغلاق", fn: function(){ stop = true; } }]);
    function renderOne(item){
      var html = opt.htmlOf(item), fn = opt.nameOf(item), ttl = opt.shareTitleOf ? opt.shareTitleOf(item) : fn;
      return MTAX.renderImgSafe(html, width).then(function(b64){
        var card = h("div", { style: "border:1px solid #eee;border-radius:12px;padding:8px;margin:6px 0;text-align:center" });
        if (b64){
          all.push({ fn: fn, b64: b64, title: ttl });
          card.appendChild(h("img", { src: "data:image/png;base64," + b64, style: "max-width:100%;border-radius:8px" }));
          var t = h("div", { class: "tools" });
          t.appendChild(btn("حفظ", "pri", function(){ if (MTA.saveFile) MTA.saveFile(fn, "image/png", b64); }));
          t.appendChild(btn("مشاركة", "", function(){ if (MTA.shareFile) MTA.shareFile(fn, "image/png", b64, ttl); }));
          card.appendChild(t);
        } else card.appendChild(h("div", { class: "mut" }, "تعذّر إنشاء: " + esc(fn)));
        cont.appendChild(card); cont.scrollTop = 1e6;
      }, function(){ cont.appendChild(h("div", { class: "mut" }, "تعذّر إنشاء: " + esc(fn))); });
    }
    function runBatch(){
      nextBtn.style.display = "none";
      var end = Math.min(i + BATCH, list.length);
      (function step(){
        if (stop || i >= end){
          if (all.length){ if (MTA.shareFiles) shareAllBtn.style.display = ""; if (MTA.saveFile) saveAllBtn.style.display = ""; }
          if (i < list.length && !stop){ nextBtn.textContent = "الدفعة التالية (" + arNum(Math.min(BATCH, list.length - i)) + ")"; nextBtn.style.display = ""; prog.textContent = "أُنجز " + arNum(i) + " من " + arNum(list.length); }
          else prog.textContent = stop ? "تمّ الإيقاف عند " + arNum(i) : "اكتمل: " + arNum(all.length) + " صورة";
          return;
        }
        prog.textContent = "جارٍ الإنشاء " + arNum(i + 1) + " من " + arNum(list.length) + "…";
        renderOne(list[i++]).then(step, step);
      })();
    }
    nextBtn.onclick = runBatch;
    saveAllBtn.onclick = function(){ all.forEach(function(x){ MTA.saveFile(x.fn, "image/png", x.b64); }); toast("حُفظت " + arNum(all.length) + " صورة في التنزيلات"); };
    shareAllBtn.onclick = function(){ if (MTA.shareFiles) MTA.shareFiles(JSON.stringify(all.map(function(x){ return x.fn; })), "image/png", JSON.stringify(all.map(function(x){ return x.b64; })), opt.title || "مشاركة"); };
    runBatch();
  };

  /* =========================================================================
     محرّك التصدير الموحّد: PDF متجهي + صور A4 لا تتبكسل + Excel + نسخ + واتساب
     ========================================================================= */
  MTAX.copy = function(text){ try { if (window.MTA && MTA.copy){ MTA.copy(String(text)); return true; } } catch(e){} try { navigator.clipboard.writeText(String(text)); return true; } catch(e){} return false; };
  MTAX.makePdf = function(html, fname, title){
    fname = String(fname || "تقرير").replace(/\.pdf$/i, "") + ".pdf";
    if (window.MTA && MTA.htmlToPdf){
      busy(true, "جارٍ تجهيز PDF…");
      NET.call("htmlToPdf", [html, fname, title || fname]).then(function(r){
        busy(false);
        if (!r || !r.b64){ alert("تعذّر إنشاء PDF" + (r && r.error ? ": " + r.error : "")); return; }
        fileDialog(b64Blob(r.b64, "application/pdf"), fname, "ملف PDF جاهز");
      }, function(e){ busy(false); alert((e && e.message) || "تعذّر إنشاء PDF"); });
      return true;
    }
    printPdf(html, title || fname); return false;
  };
  function waDigits(num, prefix){
    var s = String(num == null ? "" : num).split(/[\/،,]/)[0].replace(/[^\d]/g, "");
    if (!s) return "";
    if (s.indexOf("972") === 0 || s.indexOf("970") === 0) return s;
    s = s.replace(/^0+/, "");
    return (prefix || "972") + s;
  }
  MTAX.waPrefix = function(){ try { return DB.get("waPrefix", "972"); } catch(e){ return "972"; } };
  MTAX.setWaPrefix = function(p){ try { DB.set("waPrefix", p); } catch(e){} };
  MTAX.waSend = function(number, text, prefix){
    var n = waDigits(number, prefix || MTAX.waPrefix());
    if (!n){ toast("لا يوجد رقم"); return; }
    var u = "https://wa.me/" + n + (text ? "?text=" + encodeURIComponent(text) : "");
    if (window.MTA && MTA.openUrl) MTA.openUrl(u); else window.open(u, "_blank");
  };
  MTAX.waText = function(number, text){ MTAX.waSend(number, text); };
  MTAX.pagedImages = function(pages, baseName, title, width){
    if (!(window.MTA && MTA.htmlToImage)){ toast("إنشاء الصور يعمل داخل التطبيق"); return; }
    MTAX.batch({ list: pages.map(function(hh, i){ return { h: hh, i: i }; }), batch: 99999, width: width || 1240, title: title || "صور",
      htmlOf: function(it){ return it.h; }, nameOf: function(it){ return safeFile(baseName || "صفحة") + "_" + arNum(it.i + 1) + ".png"; }, shareTitleOf: function(it){ return (title || baseName) + " " + arNum(it.i + 1); } });
  };
  MTAX.exportMenu = function(cfg){
    var btns = [];
    if (cfg.image) btns.push({ t: "🖼️ صور", pri: true, fn: cfg.image });
    if (cfg.pdf) btns.push({ t: "📄 PDF", fn: cfg.pdf });
    if (cfg.excel) btns.push({ t: "📊 Excel", fn: cfg.excel });
    if (cfg.copy) btns.push({ t: "📋 نسخ", fn: cfg.copy });
    if (cfg.wa) btns.push({ t: "🟢 واتساب", fn: cfg.wa });
    btns.push({ t: "إغلاق" });
    modal(cfg.title || "تصدير ومشاركة", h("div", null, '<p class="mut">' + esc(cfg.hint || "اختر الصيغة: الصور مقسّمة صفحات A4 حادّة، وPDF نصّ متجهي قابل للنسخ والاتصال باللمس.") + '</p>'), btns);
  };
  /* ===== الهوية الفاخرة للمخرجات ===== */
  MTAX.GOLD = "#C9A24A";
  function crestSvg(sz){ return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 60 60"><circle cx="30" cy="30" r="27" fill="none" stroke="#C9A24A" stroke-width="1.5"/><path d="M30 14 l4 9 h10 l-8 6 l3 10 l-9 -6 l-9 6 l3 -10 l-8 -6 h10 z" fill="#C9A24A"/></svg>'; }
  function schoolNm(){ try { return (window.S && S.prefs && S.prefs.schoolName) || PREF.get("schoolName", "") || ""; } catch(e){ return ""; } }
  function phoneFmt(){ return PREF.get("repPhoneFmt", "inline"); }
  function repCredit(){ var c = PREF.get("repCredit", null); if (c === null || c === undefined) return ""; return c; }
  var REP_PAL = [["#EAF0FB","#1F3A63","#2E5F9E"],["#E6F5EF","#0F6E56","#1D9E75"],["#F3EAF9","#5A2E86","#8A4BB5"],["#FBF0E2","#8A4B12","#C97C2A"],["#FBEAF0","#A3335A","#D4537E"],["#EAF6EA","#2C6E2C","#4F9A4F"],["#FCF0E8","#A3471F","#D8673A"],["#E8F4F6","#1F6E7A","#2FA0B0"]];
  function repSecColor(k){ var h = 0; k = String(k); for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % REP_PAL.length; return REP_PAL[h]; }
  function splitPhones(v){ return String(v).split(/\s*[\/،,]\s*/).filter(Boolean); }
  function rptCell(v, telCol, col){
    if (telCol && col === telCol && v && v !== "—"){
      var ps = splitPhones(v);
      function link(p){ return '<a href="tel:' + esc(p.replace(/\s/g, "")) + '" style="color:#1669c0;text-decoration:none;font-weight:700">' + esc(p) + '</a>'; }
      if (phoneFmt() === "stacked") return ps.map(function(p){ return '<div style="line-height:1.55">' + link(p) + '</div>'; }).join('');
      return ps.map(link).join(' <span style="color:' + MTAX.GOLD + '">/</span> ');
    }
    return esc(v);
  }
  function rptTable(cols, rows, rowColor, telCol, accent, groupCol, groupColors){
    function gpal(g){ return (groupColors && groupColors[g]) || repSecColor(g); }
    var disp = groupCol ? cols.filter(function(c){ return c !== groupCol; }) : cols;
    var thead = '<tr style="background:' + accent + ';color:#fff">' + disp.map(function(c){ return '<th style="padding:8px 6px;font-size:12px;white-space:nowrap">' + esc(c) + '</th>'; }).join('') + '</tr>';
    var tbody = '', curr = null;
    rows.forEach(function(r){
      if (groupCol){ var g = r[groupCol]; if (g !== curr){ curr = g; var pal = gpal(g); tbody += '<tr><td colspan="' + disp.length + '" style="padding:7px 12px;background:' + pal[0] + ';border-right:5px solid ' + pal[2] + ';font-weight:800;color:' + pal[1] + ';font-size:12.5px">' + esc(g) + '</td></tr>'; } }
      var bg = rowColor ? (ROWBG[rowColor(r)] || '') : '';
      var bar = groupCol ? gpal(r[groupCol])[2] : '';
      tbody += '<tr style="background:' + (bg || '#fff') + ';page-break-inside:avoid">' + disp.map(function(c, ci){ var brd = (groupCol && ci === 0) ? ';border-right:5px solid ' + bar : ''; return '<td style="padding:6px;font-size:12px;border-bottom:1px solid #dbe1e8;text-align:center' + brd + '">' + rptCell(r[c], telCol, c) + '</td>'; }).join('') + '</tr>';
    });
    return '<table style="width:100%;border-collapse:collapse;background:#fff">' + thead + tbody + '</table>';
  }
  function rptHead(cfg, accent){
    var school = schoolNm();
    return '<div style="background:' + accent + ';padding:15px 18px;display:flex;align-items:center;gap:13px"><div>' + crestSvg(48) + '</div><div style="flex:1;text-align:right">' +
      '<div style="font-size:20px;font-weight:800;color:#fff">' + esc(cfg.title) + '</div>' +
      (school ? '<div style="font-size:12px;color:#d6e2ee;margin-top:3px">' + esc(school) + '</div>' : '') +
      (cfg.sub ? '<div style="font-size:11.5px;color:' + MTAX.GOLD + ';font-weight:700;margin-top:3px">' + esc(cfg.sub) + '</div>' : '') +
      (cfg.note ? '<div style="font-size:11.5px;color:#d6e2ee;margin-top:2px">' + esc(cfg.note) + '</div>' : '') +
      '</div></div><div style="height:4px;background:' + MTAX.GOLD + '"></div>';
  }
  function rptCreditLine(){ var c = repCredit(); return c ? '<div style="text-align:center;color:#9aa6ad;font-size:11px;padding:8px 2px">' + esc(c) + '</div>' : ''; }
  /* HTML كامل (كل الصفوف) — للـPDF المتجهي، يقسّمه محرّك الطباعة تلقائياً */
  MTAX.reportFullHtml = function(cfg){
    var accent = cfg.accent || "#1f3a63";
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '<style>@page{size:A4;margin:10mm}body{margin:0}thead{display:table-header-group}tr{page-break-inside:avoid}</style></head><body><div dir="rtl" style="font-family:Tahoma,Arial;color:#1f1d3a"><div style="border:1px solid #e2e7ec;border-radius:6px;overflow:hidden">' + rptHead(cfg, accent) + '<div style="padding:12px 10px">' + rptTable(cfg.cols, cfg.rows, cfg.rowColor, cfg.telCol, accent, cfg.groupCol, cfg.groupColors) + (cfg.footer ? '<div style="text-align:center;color:#667;font-size:11.5px;margin-top:10px">' + esc(cfg.footer) + '</div>' : '') + rptCreditLine() + '</div></div></div></body></html>';
  };
  /* مصفوفة صفحات A4 منفصلة — للصور الحادّة (كل صفحة صغيرة لا تتبكسل) */
  MTAX.a4Pages = function(cfg){
    var accent = cfg.accent || "#1f3a63", soft = cfg.soft || "#f6f8fb", per = cfg.perPage || 24;
    var rows = cfg.rows, n = Math.max(1, Math.ceil(rows.length / per)), pages = [];
    for (var p = 0; p < n; p++){
      var slice = rows.slice(p * per, (p + 1) * per);
      var foot = '<div style="display:flex;justify-content:space-between;color:#9aa6ad;font-size:11px;padding:9px 8px"><span>' + esc(cfg.footer || repCredit() || "") + '</span><span>صفحة ' + arNum(p + 1) + ' من ' + arNum(n) + '</span></div>';
      pages.push('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '</head><body style="margin:0"><div dir="rtl" style="font-family:Tahoma,Arial;background:' + soft + ';width:100%;box-sizing:border-box">' + rptHead(cfg, accent) + '<div style="padding:12px 12px">' + rptTable(cfg.cols, slice, cfg.rowColor, cfg.telCol, accent, cfg.groupCol, cfg.groupColors) + '</div>' + foot + '</div></body></html>');
    }
    return pages;
  };
  /* تصدير تقرير جدولي بكل الصيغ من تعريف واحد */
  MTAX.reportExport = function(cfg){
    try {
      if (PREF.get("hidePhones", "") === "1" && cfg.telCol){
        cfg.cols = (cfg.cols || []).filter(function(c){ return c !== cfg.telCol; });
        cfg.telCol = null;
      }
    } catch(e){}
    var fileBase = cfg.fileBase || cfg.title || "تقرير";
    function txt(){
      var out = (cfg.title || "") + (cfg.sub ? "\n" + cfg.sub : "") + "\n\n";
      out += cfg.rows.map(function(r){ return cfg.cols.map(function(c){ return r[c]; }).join(" | "); }).join("\n");
      if (cfg.footer) out += "\n\n" + cfg.footer;
      return out;
    }
    MTAX.exportMenu({
      title: cfg.menuTitle || "تصدير: " + (cfg.title || ""),
      image: function(){ MTAX.pagedImages(MTAX.a4Pages(cfg), fileBase, cfg.title, cfg.imgWidth || 1240); },
      pdf: function(){ MTAX.makePdf(MTAX.reportFullHtml(cfg), fileBase, cfg.title); },
      excel: function(){ exportTable("xlsx", cfg.title || fileBase, cfg.sub || "", cfg.cols, cfg.rows, cfg.rowColor, cfg.legend); },
      copy: function(){ if (MTAX.copy(txt())) toast("نُسخ — الصقه في واتساب"); },
      wa: cfg.waNumber ? function(){ MTAX.waText(cfg.waNumber, cfg.waText || txt()); } : null
    });
  };

  /* قالب شهادة فاخر بزخارف العلم — ٣ تصاميم */
  MTAX.CERT_DESIGNS = { book: "كتاب المعرفة", tools: "أدوات العلم", books: "كتب وريشة" };
  function cCap(c, cd, w){ return '<svg width="' + w + '" height="' + (w * 0.72) + '" viewBox="0 0 130 94"><path d="M28 44 L65 58 L102 44 V64 Q65 80 28 64 Z" fill="' + cd + '"/><polygon points="65,8 124,32 65,56 6,32" fill="' + c + '"/><path d="M124 32 V66" stroke="' + c + '" stroke-width="2.5" fill="none"/><path d="M124 66 l-5 16 h10 z" fill="' + c + '"/><circle cx="124" cy="66" r="4" fill="' + c + '"/></svg>'; }
  function cBook(c, cd, w){ return '<svg width="' + w + '" height="' + (w * 0.62) + '" viewBox="0 0 120 74"><path d="M60 16 C44 6 22 6 8 12 V62 C22 56 44 56 60 66 Z" fill="' + c + '"/><path d="M60 16 C76 6 98 6 112 12 V62 C98 56 76 56 60 66 Z" fill="' + cd + '"/><path d="M60 16 V66" stroke="#fff" stroke-width="1.5" opacity=".7"/>' + [20, 28, 36, 44].map(function(y){ return '<path d="M16 ' + y + ' C30 ' + (y - 4) + ' 46 ' + (y - 4) + ' 54 ' + y + '" stroke="#fff" stroke-width="1" fill="none" opacity=".5"/><path d="M66 ' + y + ' C74 ' + (y - 4) + ' 90 ' + (y - 4) + ' 104 ' + y + '" stroke="#fff" stroke-width="1" fill="none" opacity=".5"/>'; }).join("") + '</svg>'; }
  function cPencils(c, cd, w){ return '<svg width="' + w + '" height="' + w + '" viewBox="0 0 96 96"><path d="M26 86 h44 l-4 -34 h-36 z" fill="' + c + '"/>' + [[40, -12], [50, -4], [60, -16], [55, -8]].map(function(p){ return '<g transform="rotate(' + p[1] + ' ' + p[0] + ' 60)"><rect x="' + (p[0] - 3) + '" y="20" width="6" height="36" fill="' + cd + '"/><polygon points="' + (p[0] - 3) + ',20 ' + (p[0] + 3) + ',20 ' + p[0] + ',12" fill="' + c + '"/></g>'; }).join("") + '</svg>'; }
  function cStack(c, cd, w){ return '<svg width="' + w + '" height="' + (w * 0.62) + '" viewBox="0 0 96 60"><rect x="14" y="42" width="68" height="12" rx="2" fill="' + c + '"/><rect x="20" y="30" width="60" height="12" rx="2" fill="' + cd + '"/><rect x="16" y="18" width="64" height="12" rx="2" fill="' + c + '"/></svg>'; }
  MTAX.certHtml = function(o){
    var d = PREF.get("certDesign", "book");
    var SCH = { book: { c: "#6f2038", cd: "#8a3350", gold: "#C9A24A", page: "#fdf8f9" }, tools: { c: "#0f6e56", cd: "#12836a", gold: "#C9A24A", page: "#f8fcfa" }, books: { c: "#1b2b4d", cd: "#2a3f6b", gold: "#C9A24A", page: "#fbfcff" } }[d] || { c: "#6f2038", cd: "#8a3350", gold: "#C9A24A", page: "#fdf8f9" };
    var c = SCH.c, gold = SCH.gold;
    var motif = d === "tools" ? cCap(c, gold, 112) : d === "books" ? cBook(c, SCH.cd, 118) : cBook(c, SCH.cd, 128);
    var corners = "";
    if (d === "tools") corners = '<div style="position:absolute;bottom:18px;right:26px">' + cPencils(gold, c, 86) + '</div><div style="position:absolute;bottom:14px;left:24px">' + cBook(c, SCH.cd, 100) + '</div>';
    if (d === "books") corners = '<div style="position:absolute;bottom:16px;left:0;right:0;text-align:center">' + cStack(c, gold, 104) + '</div>';
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '<style>*{box-sizing:border-box}</style></head><body style="margin:0">' +
      '<div dir="rtl" style="font-family:Tahoma,Arial;background:#eef1f3;padding:26px;width:100%">' +
      '<div style="max-width:1000px;margin:0 auto;background:' + SCH.page + ';border:3px solid ' + c + ';border-radius:10px;box-shadow:inset 0 0 0 4px #fff, inset 0 0 0 5.5px ' + gold + ', 0 12px 30px rgba(0,0,0,.1);padding:30px 56px;text-align:center;position:relative;min-height:520px;display:flex;flex-direction:column;align-items:center;justify-content:center">' +
      corners +
      '<div style="position:relative">' + motif + '</div>' +
      '<div style="font-size:30px;font-weight:800;color:' + c + ';margin-top:10px">' + esc(o.heading || 'شهادة تقدير') + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin:10px 0"><span style="width:70px;height:1px;background:' + gold + '"></span><span style="color:' + gold + ';font-size:16px">❖</span><span style="width:70px;height:1px;background:' + gold + '"></span></div>' +
      (o.sub ? '<div style="font-size:15px;color:#51515a">' + esc(o.sub) + '</div>' : '') +
      '<div style="font-size:38px;font-weight:900;color:' + c + ';margin:8px 0">' + esc(o.name) + '</div>' +
      (o.body ? '<div style="font-size:17px;color:#2b2b33;line-height:1.9;max-width:640px;margin:0 auto">' + o.body + '</div>' : '') +
      '<div style="margin-top:30px;display:flex;justify-content:space-between;align-items:flex-end;width:100%;max-width:720px;font-size:14px;color:#2b2b33">' +
      '<div style="color:#6a6a72">' + esc(o.date || '') + '</div>' +
      '<div style="text-align:center;min-width:160px"><div style="font-weight:800;font-size:17px;color:' + c + '">' + esc(o.sign || '') + '</div><div style="border-top:1.5px solid ' + gold + ';margin-top:5px;padding-top:4px;color:#6a6a72">' + esc(o.signRole || '') + '</div></div>' +
      '</div></div></div></body></html>';
  };

  /* ---------- طبقة استيراد موحّدة: اختيار صفّ العناوين وربط الأعمدة يدوياً ---------- */
  MTAX.importMap = function(opts){
    /* opts: {title, pick, mapKey, fields:[{key,label,req,re}], onDone(result)} */
    var SST = "flex:1;border:1px solid var(--line);border-radius:8px;padding:6px";
    var lab = h("label", { class: "drop" }, '<input type="file" accept=".xlsx,.xls,.csv,.txt"><div style="font-weight:700">' + esc(opts.pick || "اختر الملف") + '</div><div class="mut">ستؤكّد ربط الأعمدة بعد الاختيار</div>');
    var pickBox = modal(opts.title || "استيراد", lab, [{ t: "إلغاء" }]);
    lab.querySelector("input").onchange = function(e){ var f = e.target.files[0]; if (!f) return; pickBox.close(); busy(true, "جارٍ القراءة…");
      readSheetFile(f).then(function(sheets){ busy(false); if (!sheets || !sheets.length){ alert("ملف فارغ"); return; } mapUI(sheets, f.name); }).catch(function(err){ busy(false); alert("تعذّرت القراءة: " + err.message); });
    };
    function auto(cols, re){ if (!re) return ""; for (var i = 0; i < cols.length; i++){ if (re.test(normAr(cols[i]))) return cols[i]; } return ""; }
    function colsAt(rows, hi){ var head = rows[hi] || [], cols = []; for (var c = 0; c < head.length; c++){ var nm = String(head[c] == null ? "" : head[c]).trim() || ("عمود " + (c + 1)); while (cols.indexOf(nm) > -1) nm += "*"; cols.push(nm); } return cols; }
    function guessHeader(rows){ var best = -1, bs = -1; for (var i = 0; i < Math.min(rows.length, 15); i++){ var r = rows[i] || []; var ne = r.filter(function(c){ return String(c == null ? "" : c).trim(); }).length; if (ne < 2) continue; var sc = 0; opts.fields.forEach(function(fl){ if (fl.re && r.some(function(c){ return fl.re.test(normAr(c || "")); })) sc++; }); sc = sc * 100 + ne; if (sc > bs){ bs = sc; best = i; } } return best < 0 ? 0 : best; }
    function mapUI(sheets, fname){
      var saved = PREF.get(opts.mapKey, null); try { saved = typeof saved === "string" ? JSON.parse(saved) : saved; } catch(e){ saved = null; }
      var si = 0; sheets.forEach(function(sh, i){ if ((sh.rows || []).length > (sheets[si].rows || []).length) si = i; });
      var hi = 0, cols = [], sels = {};
      var body = h("div", null);
      if (sheets.length > 1){ body.appendChild(h("p", { class: "mut", style: "margin:2px 0" }, "الورقة:")); var ss = h("select", { style: SST }); sheets.forEach(function(sh, i){ ss.appendChild(h("option", { value: i }, sh.name || ("ورقة " + (i + 1)))); }); ss.value = si; ss.onchange = function(){ si = +ss.value; rebuild(); }; body.appendChild(ss); }
      body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "صفّ العناوين:"));
      var hdr = h("select", { style: SST }); body.appendChild(hdr);
      body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "ربط الأعمدة (* إلزامي):"));
      var fw = h("div", null); body.appendChild(fw);
      hdr.onchange = function(){ hi = +hdr.value; drawFields(); };
      function rebuild(){ var rows = sheets[si].rows || []; hdr.innerHTML = ""; for (var i = 0; i < Math.min(rows.length, 15); i++){ var r = rows[i] || []; if (!r.filter(function(c){ return String(c == null ? "" : c).trim(); }).length) continue; var p = r.slice(0, 3).map(function(c){ return String(c == null ? "" : c).slice(0, 12); }).join(" | "); hdr.appendChild(h("option", { value: i }, "صف " + (i + 1) + ": " + p)); } hi = guessHeader(rows); hdr.value = hi; drawFields(); }
      function drawFields(){ var rows = sheets[si].rows || []; cols = colsAt(rows, hi); fw.innerHTML = ""; sels = {}; opts.fields.forEach(function(fl){ var row = h("div", { class: "row", style: "margin-bottom:5px;align-items:center" }); row.appendChild(h("div", { style: "width:92px;font-size:13px" }, fl.label + (fl.req ? " *" : ""))); var cs = h("select", { style: "flex:1;border:1px solid var(--line);border-radius:8px;padding:6px" }); cs.appendChild(h("option", { value: "" }, "—")); cols.forEach(function(c){ cs.appendChild(h("option", { value: c }, c)); }); var def = (saved && saved[fl.key] && cols.indexOf(saved[fl.key]) > -1) ? saved[fl.key] : auto(cols, fl.re); cs.value = def || ""; sels[fl.key] = cs; row.appendChild(cs); fw.appendChild(row); }); }
      rebuild();
      modal(opts.title || "ربط الأعمدة", body, [
        { t: "موافق", pri: true, fn: function(){ var map = {}, colIdx = {}, miss = []; opts.fields.forEach(function(fl){ var v = sels[fl.key].value; if (v){ map[fl.key] = v; colIdx[fl.key] = cols.indexOf(v); } else if (fl.req) miss.push(fl.label); }); if (miss.length){ alert("اختر عموداً لـ: " + miss.join("، ")); return false; } PREF.set(opts.mapKey, JSON.stringify(map));
          function rowsOf(sr){ return (sr || []).slice(hi + 1).map(function(r){ var o = {}; for (var k in colIdx){ var v = r[colIdx[k]]; o[k] = v == null ? "" : String(v); } return o; }); }
          opts.onDone({ map: map, colIdx: colIdx, headerIdx: hi, sheets: sheets, sheetIdx: si, file: fname, rowsOf: rowsOf, rows: rowsOf(sheets[si].rows) });
        } },
        { t: "إلغاء" }
      ]);
    }
  };

  /* ---------- سجلّ أرقام مركزي: تعديل/إضافة رقم يُطبّق في كل مكان ---------- */
  MTAX.phoneFix = DB.get("phoneFix", {});
  MTAX.savePhoneFix = function(){ try { DB.set("phoneFix", MTAX.phoneFix); } catch(e){} };
  function nk_(name){ try { return (typeof nmTokens === "function" ? nmTokens(name).join(" ") : String(name || "").trim()); } catch(e){ return String(name || "").trim(); } }
  MTAX.getFix = function(sid, name){ var f = MTAX.phoneFix, d = digits(sid); if (d && f["id:" + d]) return f["id:" + d]; var k = nk_(name); if (k && f["nm:" + k]) return f["nm:" + k]; return ""; };
  MTAX.applyFixToClasses = function(sid, name, phone){
    if (typeof CLASSES === "undefined") return; var d = digits(sid), k = nk_(name);
    CLASSES.forEach(function(cl){ if (!cl.rows || !cl.map || !cl.map.phone) return; var pc = cl.map.phone;
      cl.rows.forEach(function(r){ var rid = cl.map.id ? digits(r[cl.map.id]) : "", rn = cl.map.name ? nk_(r[cl.map.name]) : "";
        if ((d && rid && rid === d) || (k && rn && rn === k)){ if (phone) r[pc] = phone; } }); });
    try { if (typeof saveClasses === "function") saveClasses(); } catch(e){}
  };
  MTAX.setFix = function(sid, name, phone){ phone = String(phone == null ? "" : phone).trim(); var f = MTAX.phoneFix, d = digits(sid), k = nk_(name);
    if (!phone){ if (d) delete f["id:" + d]; if (k) delete f["nm:" + k]; }
    else { if (d) f["id:" + d] = phone; if (k) f["nm:" + k] = phone; }
    MTAX.savePhoneFix(); MTAX.applyFixToClasses(sid, name, phone);
    try { if (window.PHONEDIR && PHONEDIR.reset) PHONEDIR.reset(); } catch(e){}
  };
  MTAX.editPhone = function(sid, name, onSaved){
    var cur = MTAX.getFix(sid, name); if (!cur){ try { cur = PHONEDIR.find({ id: sid, name: name }).join(" / "); } catch(e){ cur = ""; } }
    var body = h("div", null, '<p class="mut">رقم (أو أرقام) <b>' + esc(name) + '</b> — يُطبَّق في كل الكشوف والتقارير. افصل بين رقمين بـ / </p>');
    var inp = h("input", { type: "tel", value: cur, placeholder: "0599xxxxxx / 0597xxxxxx", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:10px;direction:ltr;text-align:left" });
    body.appendChild(inp);
    modal("تعديل الرقم", body, [
      { t: "حفظ", pri: true, fn: function(){ MTAX.setFix(sid, name, inp.value.trim()); toast("حُفظ الرقم في كل الكشوف"); if (onSaved) onSaved(); } },
      { t: "مسح", fn: function(){ MTAX.setFix(sid, name, ""); toast("مُسح"); if (onSaved) onSaved(); } },
      { t: "إلغاء" }
    ]);
  };

  /* ---------- قوالب الرسائل (قابلة للتعديل) ---------- */
  var DEF_TPL = {
    notattempt: "السلام عليكم، لم يؤدِّ ابنكم {الاسم} اختبار «{الاختبار}» بعد. نرجو تذكيره بأدائه قبل إغلاقه. شكراً لتعاونكم. إعداد {المعلم}",
    inprogress: "السلام عليكم، بدأ {الاسم} اختبار «{الاختبار}» ولم يُكمله. نرجو تذكيره بإكماله. شكراً لكم. {المعلم}",
    top: "أحسن {الاسم} في اختبار «{الاختبار}» وحصل على {النسبة} 🌟 نفخر به، وبارك الله فيكم. {المعلم}",
    support: "السلام عليكم، أدّى {الاسم} اختبار «{الاختبار}». نثق بقدرته على تحسين نتيجته، وننتظر منه مزيداً من المثابرة. شكراً لدعمكم. {المعلم}",
    done: "السلام عليكم، أدّى {الاسم} اختبار «{الاختبار}» وحصل على {النسبة}. شكراً لمتابعتكم. {المعلم}"
  };
  var TPL_LABEL = { notattempt: "لمن لم يحاول", inprogress: "لمن لم يُكمل", top: "للمتفوقين", support: "لمن يحتاج دعماً", done: "لمن أتمّ (عام)" };
  function tplText(kind){ return PREF.get("exTpl_" + kind, DEF_TPL[kind]); }
  function teacherName(){ return (S && S.teacher) || PREF.get("teacherName", "المعلّم"); }
  MTAX.teacherName = teacherName;
  function fillTpl(t, ex, st){
    return String(t || "")
      .replace(/\{الاسم\}/g, st.name || "")
      .replace(/\{الاختبار\}/g, ex.title || "الاختبار")
      .replace(/\{النسبة\}/g, st.pct != null ? (arNum(Math.round(st.pct)) + "%") : "")
      .replace(/\{الدرجة\}/g, st.scoreStr || "")
      .replace(/\{الشعبة\}/g, ex.section || "")
      .replace(/\{المعلم\}/g, teacherName());
  }

  /* ---------- الحدود ---------- */
  function topCut(){ return +PREF.get("exTop", 90); }
  function supCut(){ return +PREF.get("exSup", 50); }

  /* ---------- قراءة الأعمدة بمرونة ---------- */
  function findCol(cols, re){ for (var i=0;i<cols.length;i++){ if (re.test(normAr(cols[i]))) return cols[i]; } return null; }
  function num(x){ var d = String(x==null?"":x).replace(/[٠-٩]/g, function(c){ return "٠١٢٣٤٥٦٧٨٩".indexOf(c); }).replace(/[^\d.]/g, ""); return d === "" ? null : parseFloat(d); }
  function classify(stateStr){
    var s = normAr(stateStr || "");
    if (!s) return "notattempt";
    if (/لم يحاول|لم تبدا|لم يبدا|not ?attempt|no ?attempt|غائب/.test(s)) return "notattempt";
    if (/قيد|لم ينته|لم يكمل|in ?progress|started|جار/.test(s)) return "inprogress";
    if (/مكتمل|منته|مكتمله|تم|انته|finish|complete|submitted|مسلم/.test(s)) return "done";
    return "notattempt";
  }
  function tierOf(st){ if (st.state !== "done") return ""; if (st.pct == null) return "ok"; if (st.pct >= topCut()) return "top"; if (st.pct < supCut()) return "support"; return "ok"; }

  function parseExamMapped(rows){
    var students = rows.map(function(r){
      var scoreRaw = r.score || "", mm = /([\d.]+)\s*\/\s*([\d.]+)/.exec(String(scoreRaw).replace(/[٠-٩]/g, function(c){ return "٠١٢٣٤٥٦٧٨٩".indexOf(c); }));
      var sc = mm ? parseFloat(mm[1]) : (r.score != null && r.score !== "" ? num(r.score) : null), mx = mm ? parseFloat(mm[2]) : null;
      var pct = (r.pct != null && r.pct !== "") ? num(r.pct) : null; if (pct == null && sc != null && mx) pct = sc / mx * 100;
      var state = classify(r.status != null && r.status !== "" ? r.status : ((r.attempts != null && num(r.attempts) === 0) ? "لم يحاول" : "مكتمل"));
      var st = { name: clean(r.name), sid: r.sid ? digits(r.sid) : "", state: state, scoreStr: mm ? (arNum(mm[1]) + " / " + arNum(mm[2])) : (sc != null ? arNum(sc) : ""), score: sc, max: mx, pct: pct, date: r.date || "", section: r.section || "" };
      st.tier = tierOf(st); return st;
    }).filter(function(s){ return s.name; });
    var first = rows[0] || {};
    return { title: clean(first.exam) || "اختبار", subject: "", grade: clean(first.grade), section: clean(first.section), students: students };
  }
  function parseExamSheet(cols, rows){
    var cName = findCol(cols, /الطالب|^الاسم$|اسم.*طالب|student|^name/) || findCol(cols, /اسم/);
    var cId   = findCol(cols, /رقم الطالب|الهويه|^id$|رقم المستخدم/);
    var cState= findCol(cols, /الحاله|state|status/);
    var cScore= findCol(cols, /الدرجه النهائيه|^الدرجه|grade|mark|score/);
    var cPct  = findCol(cols, /نسبه|percent|%|نسبة/);
    var cAtt  = findCol(cols, /المحاولات|attempt/);
    var cDate = findCol(cols, /تاريخ/);
    var cSec  = findCol(cols, /الشعبه|section|class/);
    var cGrade= findCol(cols, /^الصف|grade ?level/);
    var cSubj = findCol(cols, /الماده|subject/);
    var cExam = findCol(cols, /الاختبار|exam|quiz|اختبار/);
    var students = rows.map(function(r){
      var scoreRaw = cScore ? r[cScore] : "", mm = /([\d.]+)\s*\/\s*([\d.]+)/.exec(String(scoreRaw).replace(/[٠-٩]/g,function(c){return "٠١٢٣٤٥٦٧٨٩".indexOf(c);}));
      var sc = mm ? parseFloat(mm[1]) : (cScore ? num(scoreRaw) : null), mx = mm ? parseFloat(mm[2]) : null;
      var pct = cPct ? num(r[cPct]) : null;
      if (pct == null && sc != null && mx) pct = sc / mx * 100;
      var state = classify(cState ? r[cState] : (cAtt && num(r[cAtt]) === 0 ? "لم يحاول" : "مكتمل"));
      var st = {
        name: clean(cName ? r[cName] : ""),
        sid: cId ? digits(r[cId]) : "",
        state: state,
        scoreStr: mm ? (arNum(mm[1]) + " / " + arNum(mm[2])) : (sc != null ? arNum(sc) : ""),
        score: sc, max: mx, pct: pct,
        date: cDate ? r[cDate] : "",
        section: cSec ? r[cSec] : ""
      };
      st.tier = tierOf(st);
      return st;
    }).filter(function(s){ return s.name; });
    var first = rows[0] || {};
    return {
      title: clean(cExam ? first[cExam] : "") || "اختبار",
      subject: clean(cSubj ? first[cSubj] : ""),
      grade: clean(cGrade ? first[cGrade] : ""),
      section: clean(cSec ? first[cSec] : ""),
      students: students
    };
  }

  /* ---------- المجموعات ---------- */
  function groupsOf(ex){
    var g = { done: [], inprogress: [], notattempt: [], top: [], ok: [], support: [] };
    ((ex && ex.students) || []).forEach(function(s){
      g[s.state] && g[s.state].push(s);
      if (s.state === "done"){ var t = tierOf(s); (g[t] || g.ok).push(s); }
    });
    return g;
  }
  var GROUP_LABEL = { all: "الكل", done: "المنجزون", notattempt: "لم يحاولوا", inprogress: "حاولوا ولم يُكملوا", top: "المتفوقون", ok: "أتمّوا", support: "بحاجة إلى دعم", followup: "للمتابعة" };
  function listOf(ex, key){
    var g = groupsOf(ex);
    if (key === "all") return (ex.students || []).slice();
    if (key === "followup") return g.notattempt.concat(g.inprogress);
    return g[key] || [];
  }

  /* ---------- الهواتف من كل الكشوفات ---------- */
  function phonesFor(st){
    var fx = MTAX.getFix(st.sid, st.name); if (fx) return fx;
    try { return PHONEDIR.find({ name: st.name, id: st.sid }).join(" / "); } catch(e){ return ""; }
  }

  /* =========================================================================
     الشاشة الرئيسية للميزة: استيراد + قائمة الاستيرادات
     ========================================================================= */
  SCREENS.prep = function(){
    $("ttl").textContent = "متابعة الاختبارات";
    var m = $("main"); m.innerHTML = "";

    var intro = h("div", { class: "card" }, '<h2>استورد تقرير الاختبار</h2><p class="mut">نزّل تقرير محاولات الاختبار من موقع الموديل الرسمي بنفسك (Excel أو CSV)، ثم استورده هنا. يبقى على جهازك، ولا يتصل التطبيق بالموديل إطلاقاً.</p>');
    intro.appendChild(btn("اختر ملف التقرير", "pri wide", function(){
      MTAX.importMap({
        title: "استيراد تقرير الاختبار", pick: "اختر ملف تقرير الاختبار", mapKey: "map_exam",
        fields: [
          { key: "name", label: "اسم الطالب", req: true, re: /الطالب|^الاسم|اسم.*طالب|student|^name|اسم/ },
          { key: "status", label: "الحالة", re: /الحاله|state|status/ },
          { key: "score", label: "الدرجة", re: /الدرجه النهائيه|^الدرجه|grade|mark|score/ },
          { key: "pct", label: "النسبة", re: /نسبه|percent|%/ },
          { key: "sid", label: "رقم الطالب", re: /رقم الطالب|الهويه|^id|رقم المستخدم/ },
          { key: "attempts", label: "المحاولات", re: /المحاولات|attempt/ },
          { key: "date", label: "التاريخ", re: /تاريخ/ },
          { key: "section", label: "الشعبة", re: /الشعبه|section|class/ },
          { key: "grade", label: "الصف", re: /^الصف/ },
          { key: "exam", label: "اسم الاختبار", re: /الاختبار|exam|quiz/ }
        ],
        onDone: function(res){ var ex = parseExamMapped(res.rows); if (!ex.students.length){ alert("لم أجد أسماء طلبة. تأكد من ربط عمود «اسم الطالب»."); return; } ex.id = uid(); ex.at = Date.now(); ex.file = res.file; confirmImport(ex); }
      });
    }));
    m.appendChild(intro);

    var l = h("div", { class: "card" }, '<h2>الاستيرادات</h2>');
    if (!EXAMS.length) l.appendChild(h("p", { class: "mut" }, "لا توجد استيرادات بعد."));
    EXAMS.slice().sort(function(a,b){ return b.at - a.at; }).forEach(function(ex){
      var g = groupsOf(ex);
      var sub = (ex.section || ex.grade || "") + " • أتمّ " + arNum(g.done.length) + " • لم يحاول " + arNum(g.notattempt.length);
      var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(ex.title) + '</b><span class="mut">' + esc(sub) + ' • ' + esc(new Date(ex.at).toLocaleDateString("ar")) + '</span></div>');
      var o = h("button", { class: "btn sm pri" }, "فتح"); o.onclick = function(){ go("examv", ex.id); };
      var d = h("button", { class: "btn sm" }, "حذف"); d.onclick = function(){ if (!confirm("حذف هذا الاستيراد؟")) return; EXAMS = EXAMS.filter(function(x){ return x.id !== ex.id; }); saveExams(); SCREENS.prep(); };
      it.appendChild(o); it.appendChild(d); l.appendChild(it);
    });
    m.appendChild(l);

    if (EXAMS.length > 1){
      var tools = h("div", { class: "card" }, '<h2>أدوات شاملة</h2>');
      var tr = h("div", { class: "row" });
      tr.appendChild(btn("مقارنة الشعب", "pri", comparePick));
      tr.appendChild(btn("ملف الطالب التراكمي", "", cumulative));
      tr.appendChild(btn("تكرار الغياب", "", repeatAbsent));
      tools.appendChild(tr); m.appendChild(tools);
    }
    var cfg = h("div", { class: "card" }, '<h2>الحدود والرسائل</h2>');
    cfg.appendChild(btn("حدود التفوق/الدعم والقوالب", "", settingsDialog));
    m.appendChild(cfg);
  };

  function confirmImport(ex){
    var g = groupsOf(ex);
    var b = h("div", null,
      '<p class="mut">تحقّق قبل الحفظ:</p>' +
      '<div class="out" style="font-size:14px">' +
      'الاختبار: <b>' + esc(ex.title) + '</b><br>' +
      (ex.section ? 'الشعبة: ' + esc(ex.section) + '<br>' : '') +
      'عدد الطلبة: ' + arNum(ex.students.length) + '<br>' +
      'أتمّوا: ' + arNum(g.done.length) + ' (متفوقون ' + arNum(g.top.length) + '، دعم ' + arNum(g.support.length) + ')<br>' +
      'قيد المحاولة: ' + arNum(g.inprogress.length) + '<br>' +
      'لم يحاولوا: ' + arNum(g.notattempt.length) +
      '</div>');
    modal("تأكيد الاستيراد", b, [
      { t: "احفظ وافتح", pri: true, fn: function(){ EXAMS.push(ex); saveExams(); go("examv", ex.id); } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     شاشة عرض استيراد واحد
     ========================================================================= */
  SCREENS.examv = function(id){
    var ex = examById(id); if (!ex){ go("prep"); return; }
    $("ttl").textContent = ex.title;
    var m = $("main"); m.innerHTML = "";

    /* بطاقة الإحصاء */
    m.appendChild(statCard(ex));

    /* أزرار المخرجات — لوحات لكل فئة على حدة */
    var g0 = groupsOf(ex);
    var act = h("div", { class: "card" }, '<h2>اللوحات (صور)</h2>');
    var r1 = h("div", { class: "row" });
    r1.appendChild(btn("لوحة المنجزين (" + arNum(g0.done.length) + ")", "pri", function(){ boardDialog(ex, "done"); }));
    r1.appendChild(btn("لوحة المتفوقين (" + arNum(g0.top.length) + ")", "pri", function(){ boardDialog(ex, "top"); }));
    act.appendChild(r1);
    var r1b = h("div", { class: "row" });
    r1b.appendChild(btn("لم يُكمل (" + arNum(g0.inprogress.length) + ")", "", function(){ boardDialog(ex, "inprogress"); }));
    r1b.appendChild(btn("لم يحاول (" + arNum(g0.notattempt.length) + ")", "", function(){ boardDialog(ex, "notattempt"); }));
    act.appendChild(r1b);
    m.appendChild(act);

    var act2 = h("div", { class: "card" }, '<h2>التقارير والمتابعة</h2>');
    var r2 = h("div", { class: "row" });
    r2.appendChild(btn("شهادات تقدير", "", function(){ certDialog(ex); }));
    r2.appendChild(btn("تقرير لوليّ الأمر", "", function(){ parentPick(ex); }));
    r2.appendChild(btn("تصدير", "", function(){ exportDialog(ex); }));
    act2.appendChild(r2);
    var r3 = h("div", { class: "row" });
    r3.appendChild(btn("قائمة اتصال بأولوية", "", function(){ go("excall", ex.id); }));
    r3.appendChild(btn("تذكير متابعة", "", function(){ remindDialog(ex); }));
    act2.appendChild(r3);
    m.appendChild(act2);

    /* المجموعات والطلبة */
    var viewKey = PREF.get("exView", "notattempt");
    var tabs = h("div", { class: "card" });
    var chipRow = h("div", { class: "row", style: "flex-wrap:wrap;gap:6px" });
    var body = h("div", { style: "margin-top:10px" });
    [["notattempt","لم يحاول"],["inprogress","لم يُكمل"],["support","بحاجة دعم"],["ok","أتمّوا"],["top","متفوقون"],["all","الكل"]].forEach(function(k){
      var n = listOf(ex, k[0]).length;
      var c = h("button", { class: "chip" + (viewKey === k[0] ? " on" : "") }, k[1] + " (" + arNum(n) + ")");
      c.onclick = function(){ viewKey = k[0]; PREF.set("exView", k[0]); [].forEach.call(chipRow.children, function(x){ x.classList.remove("on"); }); c.classList.add("on"); drawGroup(); };
      chipRow.appendChild(c);
    });
    tabs.appendChild(chipRow); tabs.appendChild(body); m.appendChild(tabs);

    function drawGroup(){
      body.innerHTML = "";
      var list = listOf(ex, viewKey);
      if (!list.length){ body.appendChild(h("p", { class: "mut" }, "لا أحد في هذه الفئة.")); return; }
      /* إرسال جماعي لهذه الفئة */
      var gt = h("div", { class: "row", style: "margin-bottom:8px" });
      gt.appendChild(btn("إرسال جماعي للكل (" + arNum(list.length) + ")", "pri", function(){ msgGroupDialog(ex, viewKey, list); }));
      body.appendChild(gt);
      list.forEach(function(st){
        var ph = phonesFor(st);
        var meta = [];
        if (st.scoreStr) meta.push(st.scoreStr);
        if (st.pct != null) meta.push(arNum(Math.round(st.pct)) + "%");
        var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(st.name) + '</b><span class="mut">' + (meta.length ? esc(meta.join(" • ")) + ' • ' : '') + (ph ? '<span dir="ltr">' + esc(ph) + '</span>' : '<span style="color:#b3261e">بلا رقم</span>') + '</span></div>');
        var s = h("button", { class: "btn sm pri" }, "رسالة"); s.onclick = function(){ msgOneDialog(ex, viewKey, st); };
        var ed = h("button", { class: "btn sm" }, "✎ رقم"); ed.onclick = function(){ MTAX.editPhone(st.sid, st.name, drawGroup); };
        it.appendChild(s); it.appendChild(ed); body.appendChild(it);
      });
    }
    drawGroup();
  };

  function statCard(ex){
    var g = groupsOf(ex), n = ex.students.length;
    var done = g.done.length, part = n ? Math.round(done / n * 100) : 0;
    var scored = g.done.filter(function(s){ return s.pct != null; });
    var avg = scored.length ? Math.round(scored.reduce(function(a,s){ return a + s.pct; }, 0) / scored.length) : null;
    var hi = scored.length ? Math.round(Math.max.apply(null, scored.map(function(s){ return s.pct; }))) : null;
    var lo = scored.length ? Math.round(Math.min.apply(null, scored.map(function(s){ return s.pct; }))) : null;
    function pill(lbl, val, col){ return '<div style="flex:1;min-width:84px;background:' + col + ';border-radius:14px;padding:10px;text-align:center"><div style="font-size:22px;font-weight:800">' + val + '</div><div class="mut" style="font-size:12px">' + lbl + '</div></div>'; }
    var c = h("div", { class: "card" }, '<h2>بطاقة الإحصاء</h2>' +
      (ex.section ? '<p class="mut" style="margin:0 0 8px">' + esc(ex.section) + (ex.subject ? ' • ' + esc(ex.subject) : '') + '</p>' : '') +
      /* أهم رقم: المنجزون (من أكمل) */
      '<div style="background:#1d6b3a;color:#fff;border-radius:16px;padding:14px;text-align:center;margin-bottom:8px"><div style="font-size:30px;font-weight:900">' + arNum(done) + ' <span style="font-size:18px;opacity:.9">من ' + arNum(n) + '</span></div><div style="font-size:13px;opacity:.9">المنجزون (من أكمل الاختبار) • المشاركة ' + arNum(part) + '%</div></div>' +
      /* الفئتان الأخريان المهمتان */
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        pill("حاول ولم يُكمل", arNum(g.inprogress.length), "#FFF2C7") +
        pill("لم يحاول", arNum(g.notattempt.length), "#FBEAF0") +
      '</div>' +
      (avg != null ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' +
        pill("المتوسط", arNum(avg) + "%", "#E6F1FB") +
        pill("أعلى", arNum(hi) + "%", "#E1F5EE") +
        pill("أدنى", arNum(lo) + "%", "#FBEAF0") +
        pill("المتفوقون", arNum(g.top.length), "#eef") +
      '</div>' : ''));
    return c;
  }

  /* =========================================================================
     اللوحات المرنة (أشكال/ألوان/خيارات)
     ========================================================================= */
  var LAYOUTS = [["cards","بطاقات"],["list","قائمة"],["grid","شبكة ٣"],["cert","شريط شرف"]];
  var BOARD_TITLE = { done: "لوحة المنجزين", top: "لوحة المتفوقين", ok: "لوحة المتمّين", notattempt: "بانتظاركم لنكمل المشوار", inprogress: "أكملوا اختباركم", followup: "بانتظاركم لنكمل المشوار", support: "نثق بكم", all: "لوحة الطلبة" };
  function boardDialog(ex, defGroup){
    defGroup = defGroup || "done";
    var opt = {
      group: defGroup,
      tpl: PREF.get("exBoardTpl", "cards"),
      cols: +PREF.get("exBoardCols", 3),
      theme: PREF.get("exBoardTheme", "بنفسجي"),
      showGrades: (defGroup === "top" || defGroup === "done"),
      gradesTopOnly: false,
      showDesc: false,
      showCount: true,
      title: BOARD_TITLE[defGroup] || "لوحة الشرف",
      desc: ""
    };
    var body = h("div", null);
    /* المجموعة */
    body.appendChild(h("p", { class: "mut", style: "margin:2px 0" }, "الفئة:"));
    var gr = h("div", { class: "row", style: "flex-wrap:wrap" });
    [["done","المنجزون"],["top","المتفوقون"],["notattempt","لم يحاول"],["inprogress","لم يُكمل"],["ok","متمّون عاديون"],["support","بحاجة دعم"],["all","الكل"]].forEach(function(k){
      var b = h("button", { class: "chip" + (opt.group === k[0] ? " on" : "") }, k[1]);
      b.onclick = function(){ opt.group = k[0]; [].forEach.call(gr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); };
      gr.appendChild(b);
    });
    body.appendChild(gr);
    /* الشكل */
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "الشكل:"));
    var tr = h("div", { class: "row", style: "flex-wrap:wrap" });
    LAYOUTS.forEach(function(t){ var b = h("button", { class: "chip" + (opt.tpl === t[0] ? " on" : "") }, t[1]); b.onclick = function(){ opt.tpl = t[0]; [].forEach.call(tr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; tr.appendChild(b); });
    body.appendChild(tr);
    /* عدد الأسماء في الصف (للشبكة) — أكثر = صورة أقصر وأوضح */
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "أسماء في الصف (للشبكة):"));
    var nr = h("div", { class: "row", style: "flex-wrap:wrap" });
    [3, 4, 5].forEach(function(n){ var b = h("button", { class: "chip" + (opt.cols === n ? " on" : "") }, arNum(n)); b.onclick = function(){ opt.cols = n; [].forEach.call(nr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; nr.appendChild(b); });
    body.appendChild(nr);
    /* اللون */
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "اللون:"));
    var cr = h("div", { class: "row", style: "flex-wrap:wrap" });
    Object.keys(ACHIEVE_THEMES).forEach(function(nm){ var p = ACHIEVE_THEMES[nm]; var b = h("button", { class: "chip" + (opt.theme === nm ? " on" : ""), style: "border:2px solid " + p.pri + ";color:" + p.pri }, nm); b.onclick = function(){ opt.theme = nm; [].forEach.call(cr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; cr.appendChild(b); });
    body.appendChild(cr);
    /* العنوان */
    var titIn = h("input", { value: opt.title, style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:10px" });
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "العنوان:")); body.appendChild(titIn);
    /* الخيارات */
    function chk(lbl, val){ var l = h("label", { class: "check-row", style: "display:flex;gap:8px;align-items:center;margin-top:6px" }); var i = h("input", { type: "checkbox" }); i.checked = !!val; l.appendChild(i); l.appendChild(h("span", null, lbl)); return { l: l, i: i }; }
    var cCount = chk("إظهار عدد الفئة ونسبة المشاركة", opt.showCount);
    var cG = chk("إظهار الدرجات/النسب", opt.showGrades);
    var cGT = chk("الدرجات للمتفوقين فقط", opt.gradesTopOnly);
    var cD = chk("إضافة وصف/ملاحظة", opt.showDesc);
    var descIn = h("input", { value: "", placeholder: "نص اختياري يظهر على اللوحة", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:6px;display:none" });
    cD.i.onchange = function(){ descIn.style.display = cD.i.checked ? "block" : "none"; };
    body.appendChild(cCount.l); body.appendChild(cG.l); body.appendChild(cGT.l); body.appendChild(cD.l); body.appendChild(descIn);

    function apply(){ opt.title = titIn.value.trim() || opt.title; opt.showCount = cCount.i.checked; opt.showGrades = cG.i.checked; opt.gradesTopOnly = cGT.i.checked; opt.showDesc = cD.i.checked; opt.desc = descIn.value.trim();
      PREF.set("exBoardTpl", opt.tpl); PREF.set("exBoardTheme", opt.theme); PREF.set("exBoardCols", opt.cols); }
    modal("لوحة: اختر الفئة والشكل والصيغة", body, [
      { t: "🖼️ صورة", pri: true, fn: function(){ apply(); renderBoard(ex, opt, "image"); } },
      { t: "📄 PDF", fn: function(){ apply(); renderBoard(ex, opt, "pdf"); } },
      { t: "📊 Excel", fn: function(){ apply(); renderBoard(ex, opt, "excel"); } },
      { t: "إلغاء" }
    ]);
  }
  function renderBoard(ex, opt, fmt){
    fmt = fmt || "image";
    if (fmt === "excel"){
      var lst = listOf(ex, opt.group);
      var cols = ["#", "الاسم"]; var showG = opt.showGrades;
      if (showG) cols.push("النتيجة");
      var rows = lst.map(function(st, i){ var o = { "#": arNum(i + 1), "الاسم": st.name }; if (showG) o["النتيجة"] = st.pct != null ? (arNum(Math.round(st.pct)) + "%") : (st.scoreStr || ""); return o; });
      exportTable("xlsx", opt.title, ex.title, cols, rows);
      return;
    }
    var S2 = ACHIEVE_THEMES[opt.theme] || ACHIEVE_THEMES["بنفسجي"];
    var list = listOf(ex, opt.group);
    var gentle = (opt.group === "followup" || opt.group === "notattempt" || opt.group === "inprogress" || opt.group === "support");
    function gradeOf(st){
      if (!opt.showGrades) return "";
      if (opt.gradesTopOnly && st.tier !== "top") return "";
      if (gentle) return "";
      return st.pct != null ? (" — " + arNum(Math.round(st.pct)) + "%") : (st.scoreStr ? " — " + st.scoreStr : "");
    }
    var icon = gentle ? "🌱" : "⭐";
    var inner;
    if (!list.length) inner = '<div style="text-align:center;padding:30px;font-size:22px;color:' + S2.acc + '">لا يوجد طلبة في هذه الفئة</div>';
    else if (opt.tpl === "list")
      inner = '<div style="display:flex;flex-direction:column;gap:8px">' + list.map(function(st, i){ return '<div style="background:#fff;border-radius:12px;padding:12px 14px;font-weight:700;color:' + S2.ink + ';font-size:19px;display:flex;align-items:center;gap:10px"><span style="background:' + S2.pri + ';color:#fff;border-radius:50%;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;font-size:15px">' + arNum(i+1) + '</span>' + icon + ' ' + esc(st.name) + gradeOf(st) + '</div>'; }).join("") + '</div>';
    else if (opt.tpl === "cert")
      inner = '<div style="display:flex;flex-direction:column;gap:12px">' + list.map(function(st){ return '<div style="background:#fff;border:3px double ' + S2.pri + ';border-radius:16px;padding:16px;text-align:center"><div style="font-size:15px;color:' + S2.acc + '">شهادة تميّز</div><div style="font-size:24px;font-weight:800;color:' + S2.ink + ';margin:6px 0">' + esc(st.name) + '</div><div style="font-size:15px;color:' + S2.pri + '">' + esc(ex.title) + gradeOf(st) + '</div></div>'; }).join("") + '</div>';
    else { var cols = opt.tpl === "grid" ? (opt.cols || 3) : 2; inner = '<div style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:10px">' + list.map(function(st){ return '<div style="background:#fff;border:2px solid ' + S2.soft + ';border-radius:14px;padding:14px 8px;text-align:center;font-weight:800;color:' + S2.ink + ';min-height:64px;display:flex;flex-direction:column;align-items:center;justify-content:center;word-break:break-word;font-size:17px;line-height:1.4">' + icon + ' ' + esc(st.name) + (gradeOf(st) ? '<span style="font-size:14px;color:' + S2.acc + ';font-weight:700">' + esc(gradeOf(st).replace(/^ — /, "")) + '</span>' : '') + '</div>'; }).join("") + '</div>'; }
    var headEmoji = gentle ? "🌟" : "🏆";
    /* سطر العدّاد: عدد الفئة + نسبة المشاركة */
    var total = ex.students.length, doneN = groupsOf(ex).done.length, partPct = total ? Math.round(doneN / total * 100) : 0;
    var catLabel = GROUP_LABEL[opt.group] || "الطلبة";
    var countStr = catLabel + ": " + arNum(list.length) + " من " + arNum(total) + " • نسبة المشاركة " + arNum(partPct) + "%";
    var html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
      '<body style="margin:0"><div dir="rtl" style="font-family:Tahoma,Arial;background:' + S2.soft + ';padding:22px;box-sizing:border-box;width:100%">' +
      '<div style="background:' + S2.pri + ';color:#fff;border-radius:20px;padding:20px;text-align:center;margin-bottom:18px"><div style="font-size:42px">' + headEmoji + '</div><div style="font-size:28px;font-weight:bold">' + esc(opt.title) + '</div><div style="font-size:19px;margin-top:6px">' + esc(ex.title) + '</div>' + (ex.section ? '<div style="font-size:15px;opacity:.85;margin-top:3px">' + esc(ex.section) + '</div>' : '') +
      (opt.showCount ? '<div style="background:rgba(255,255,255,.18);border-radius:12px;padding:8px 10px;margin-top:10px;font-size:16px;font-weight:700">' + esc(countStr) + '</div>' : '') + '</div>' +
      (opt.showDesc && opt.desc ? '<div style="background:#fff;border-radius:12px;padding:12px;text-align:center;font-size:17px;color:' + S2.ink + ';margin-bottom:14px">' + esc(opt.desc) + '</div>' : '') +
      inner +
      '<div style="text-align:center;font-size:18px;color:' + S2.acc + ';font-weight:bold;margin-top:18px">' + (gentle ? "ننتظركم، ونثق بكم 💪" : "بارك الله فيكم، وإلى مزيد من التميز 👏") + '</div>' +
      (repCredit() ? '<div style="background:' + S2.ink + ';color:#fff;border-radius:12px;padding:10px;text-align:center;font-size:15px;margin-top:14px">' + esc(repCredit()) + '</div>' : '') + '</div></body></html>';
    if (fmt === "pdf"){ printPdf(html, opt.title); return; }
    var W = opt.tpl === "grid" ? Math.min(1900, 1000 + (opt.cols || 3) * 220) : (opt.tpl === "list" ? 1200 : 1280);
    htmlImage(html, safeFile(opt.title) + ".png", "اللوحة جاهزة", W);
  }

  /* ---------- شهادات تقدير فردية (دفعات، جودة عالية) ---------- */
  function studentCertHtml(ex, st, S2){
    return MTAX.certHtml({
      S2: S2, badge: "🏅", heading: "شهادة تميّز", sub: "تُمنح للطالب المتميّز",
      name: st.name,
      body: "لتميّزه في «" + esc(ex.title) + "»" + (st.pct != null ? " بنسبة " + arNum(Math.round(st.pct)) + "%" : "") + (ex.section ? "<br>" + esc(ex.section) : ""),
      sign: teacherName(), signRole: "المعلّم", date: new Date().toLocaleDateString("ar")
    });
  }
  function certDialog(ex){
    var grp = "top";
    if (!listOf(ex, "done").length){ toast("لا يوجد من أكمل الاختبار"); return; }
    var theme = PREF.get("exBoardTheme", "ذهبي");
    var body = h("div", null, '<p class="mut">شهادة مستقلة لكل طالب، تُنتَج على دفعات دون تعليق.</p>');
    body.appendChild(h("p", { class: "mut", style: "margin:2px 0" }, "لمن؟"));
    var gr = h("div", { class: "row", style: "flex-wrap:wrap" });
    [["top","المتفوقون"],["done","كل المنجزين"]].forEach(function(k){ var b = h("button", { class: "chip" + (grp === k[0] ? " on" : "") }, k[1] + " (" + arNum(listOf(ex, k[0]).length) + ")"); b.onclick = function(){ grp = k[0]; [].forEach.call(gr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); refill(); }; gr.appendChild(b); });
    body.appendChild(gr);
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "اللون:"));
    var cr = h("div", { class: "row", style: "flex-wrap:wrap" });
    Object.keys(ACHIEVE_THEMES).forEach(function(nm){ var p = ACHIEVE_THEMES[nm]; var b = h("button", { class: "chip" + (theme === nm ? " on" : ""), style: "border:2px solid " + p.pri + ";color:" + p.pri }, nm); b.onclick = function(){ theme = nm; [].forEach.call(cr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; cr.appendChild(b); });
    body.appendChild(cr);
    var pickWrap = h("div", { style: "margin-top:10px;max-height:32vh;overflow:auto" });
    function refill(){ pickWrap.innerHTML = ""; listOf(ex, grp).forEach(function(st, i){ var l = h("label", { class: "check-row", style: "display:flex;gap:8px;align-items:center;margin:4px 0" }); var c = h("input", { type: "checkbox", value: i }); c.checked = true; l.appendChild(c); l.appendChild(h("span", null, esc(st.name) + (st.pct != null ? " — " + arNum(Math.round(st.pct)) + "%" : ""))); pickWrap.appendChild(l); }); }
    refill(); body.appendChild(pickWrap);
    modal("شهادات تقدير", body, [
      { t: "متابعة", pri: true, fn: function(){
        var cur = listOf(ex, grp);
        var sel = [].slice.call(pickWrap.querySelectorAll("input:checked")).map(function(i){ return cur[+i.value]; });
        if (!sel.length){ toast("اختر طالباً"); return false; }
        PREF.set("exBoardTheme", theme);
        var S2 = ACHIEVE_THEMES[theme];
        MTAX.batchSizeDialog(function(bs){
          MTAX.batch({ list: sel, batch: bs, width: 1200, title: "شهادات التقدير",
            htmlOf: function(st){ return studentCertHtml(ex, st, S2); },
            nameOf: function(st){ return "شهادة_" + safeFile(st.name) + ".png"; },
            shareTitleOf: function(st){ return "شهادة " + st.name; } });
        });
      } },
      { t: "إلغاء" }
    ]);
  }

  /* ---------- تقرير وليّ الأمر (مصوّر، جودة عالية) + جماعي ---------- */
  function parentHtml(ex, st, note, S2){
    var stateLbl = { done: "أتمّ الاختبار", inprogress: "بدأ ولم يُكمل", notattempt: "لم يؤدِّ الاختبار بعد" }[st.state] || "";
    var rows = 'الطالب: <b>' + esc(st.name) + '</b><br>الحالة: <b>' + esc(stateLbl) + '</b>' +
      (st.state === "done" && st.scoreStr ? '<br>الدرجة: <b>' + esc(st.scoreStr) + '</b>' + (st.pct != null ? ' (' + arNum(Math.round(st.pct)) + '%)' : '') : '') +
      (note ? '<br>ملاحظة: ' + esc(note) : '');
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '</head><body style="margin:0">' +
      '<div dir="rtl" style="font-family:Tahoma,Arial;background:' + S2.soft + ';padding:24px;box-sizing:border-box;width:100%">' +
      '<div style="background:#fff;border:2px solid ' + S2.soft + ';border-radius:18px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.07)">' +
      '<div style="background:' + S2.pri + ';color:#fff;padding:18px;text-align:center"><div style="font-size:22px;font-weight:800">تقرير وليّ الأمر</div><div style="font-size:15px;opacity:.92;margin-top:4px">' + esc(ex.title) + (ex.section ? ' — ' + esc(ex.section) : '') + '</div></div>' +
      '<div style="padding:20px;color:' + S2.ink + ';font-size:19px;line-height:2.1">' + rows + '</div>' +
      (repCredit() ? '<div style="background:' + S2.ink + ';color:#fff;padding:12px;text-align:center;font-size:14px">' + esc(repCredit()) + ' • ' + esc(new Date().toLocaleDateString("ar")) + '</div>' : '') +
      '</div></div></body></html>';
  }
  function renderParent(ex, st, note){
    var S2 = ACHIEVE_THEMES[PREF.get("exBoardTheme", "أزرق")] || ACHIEVE_THEMES["أزرق"];
    htmlImage(parentHtml(ex, st, note, S2), "تقرير_" + safeFile(st.name) + ".png", "تقرير " + st.name);
  }
  function parentPick(ex){
    var body = h("div", null, '<p class="mut">تقرير مصوّر لوليّ الأمر — طالب واحد أو مجموعة بدفعات.</p>');
    body.appendChild(h("p", { class: "mut", style: "margin:4px 0 2px" }, "طالب واحد:"));
    var sel = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" });
    ex.students.forEach(function(st, i){ sel.appendChild(h("option", { value: i }, st.name)); });
    body.appendChild(sel);
    var note = h("input", { placeholder: "ملاحظة اختيارية", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:8px" });
    body.appendChild(note);
    body.appendChild(h("p", { class: "mut", style: "margin:10px 0 2px" }, "أو تقارير جماعية لفئة:"));
    var grp = "all";
    var gr = h("div", { class: "row", style: "flex-wrap:wrap" });
    [["all","الكل"],["done","المنجزون"],["notattempt","لم يحاول"],["inprogress","لم يُكمل"]].forEach(function(k){ var b = h("button", { class: "chip" + (grp === k[0] ? " on" : "") }, k[1] + " (" + arNum(listOf(ex, k[0]).length) + ")"); b.onclick = function(){ grp = k[0]; [].forEach.call(gr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; gr.appendChild(b); });
    body.appendChild(gr);
    modal("تقرير وليّ الأمر", body, [
      { t: "طالب واحد", pri: true, fn: function(){ renderParent(ex, ex.students[+sel.value], note.value.trim()); } },
      { t: "جماعي (دفعات)", fn: function(){
        var list = listOf(ex, grp); if (!list.length){ toast("الفئة فارغة"); return false; }
        var S2 = ACHIEVE_THEMES[PREF.get("exBoardTheme", "أزرق")] || ACHIEVE_THEMES["أزرق"];
        MTAX.batchSizeDialog(function(bs){
          MTAX.batch({ list: list, batch: bs, width: 1100, title: "تقارير أولياء الأمور",
            htmlOf: function(st){ return parentHtml(ex, st, "", S2); },
            nameOf: function(st){ return "تقرير_" + safeFile(st.name) + ".png"; },
            shareTitleOf: function(st){ return "تقرير " + st.name; } });
        });
      } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     الرسائل (فردي + جماعي) — تعيد استخدام محرّك startSend
     ========================================================================= */
  function kindTplFor(groupKey){
    if (groupKey === "notattempt") return "notattempt";
    if (groupKey === "inprogress") return "inprogress";
    if (groupKey === "top") return "top";
    if (groupKey === "support") return "support";
    return "done";
  }
  function buildSel(ex, list, tplKind){
    var t = tplText(tplKind);
    return list.map(function(st){ return { name: st.name, phone: phonesFor(st), id: st.sid, _text: fillTpl(t, ex, st) }; });
  }
  function msgGroupDialog(ex, groupKey, list){
    var tplKind = kindTplFor(groupKey);
    var ta = h("textarea", { rows: 5, style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;font-family:inherit" }, tplText(tplKind));
    var body = h("div", null, '<p class="mut">إرسال تسلسلي: يظهر طالب تلو الآخر، تفتح واتساب ثم «أُرسلت/تخطّ/السابق» ويأتي التالي تلقائياً.</p>');
    body.appendChild(h("p", { class: "mut", style: "margin:4px 0 2px;font-size:12.5px" }, "قالب الرسالة ({الاسم} {الاختبار} {النسبة} {الدرجة} {الشعبة} {المعلم}):"));
    body.appendChild(ta);
    body.appendChild(h("p", { class: "mut", style: "font-size:12.5px;margin-top:6px" }, arNum(list.length) + " طالباً — يُجلب رقم كل واحد من كشوفاتك."));
    function go2(kind){ PREF.set("exTpl_" + tplKind, ta.value); preSendCheck(list, function(ovr){ startSend(buildSel2(ex, list, ta.value, ovr), function(s){ return s._text; }, kind); }); }
    modal("إرسال جماعي: " + (GROUP_LABEL[groupKey] || ""), body, [
      { t: "واتساب (تسلسلي)", pri: true, fn: function(){ go2("wa"); } },
      { t: "SMS تسلسلي", fn: function(){ go2("sms"); } },
      { t: "SMS تلقائي (جماعي)", fn: function(){ go2("auto"); } },
      { t: "حفظ القالب", fn: function(){ PREF.set("exTpl_" + tplKind, ta.value); toast("حُفظ القالب"); return false; } },
      { t: "إلغاء" }
    ]);
  }
  /* تقرير ما قبل الإرسال: من بلا رقم مطابق — قابل للتخطّي ولتعديل الأرقام */
  function preSendCheck(list, cb){
    var missing = list.filter(function(st){ return !phonesFor(st); });
    if (!missing.length){ cb({}); return; }
    var ovr = {};
    var body = h("div", null, '<p class="mut">' + arNum(missing.length) + ' طالباً بلا رقم مطابق في كشوفاتك. أدخل أرقامهم (اختياري)، أو تخطَّ وأرسِل للبقية.</p>');
    var wrap = h("div", { style: "max-height:40vh;overflow:auto" });
    missing.forEach(function(st){
      var row = h("div", { class: "list-item" });
      row.appendChild(h("div", { class: "grow" }, '<b>' + esc(st.name) + '</b>'));
      var inp = h("input", { type: "tel", placeholder: "رقم الجوال", style: "width:140px;border:1px solid var(--line);border-radius:8px;padding:6px" });
      inp.oninput = function(){ var v = digits(inp.value); if (v) ovr[st.name] = v; else delete ovr[st.name]; };
      row.appendChild(inp); wrap.appendChild(row);
    });
    body.appendChild(wrap);
    modal("قبل الإرسال", body, [
      { t: "تخطٍّ وأرسل", pri: true, fn: function(){ cb(ovr); } },
      { t: "إلغاء" }
    ]);
  }
  function buildSel2(ex, list, t, ovr){ ovr = ovr || {}; return list.map(function(st){ return { name: st.name, phone: ovr[st.name] || phonesFor(st), id: st.sid, _text: fillTpl(t, ex, st) }; }); }
  function msgOneDialog(ex, groupKey, st){
    var tplKind = kindTplFor(groupKey);
    var ta = h("textarea", { rows: 5, style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;font-family:inherit" }, fillTpl(tplText(tplKind), ex, st));
    var body = h("div", null, '<p class="mut"><b>' + esc(st.name) + '</b> <span dir="ltr" class="mut">' + esc(phonesFor(st) || "بلا رقم") + '</span></p>');
    body.appendChild(ta);
    modal("رسالة فردية", body, [
      { t: "واتساب", pri: true, fn: function(){ startSend([{ name: st.name, phone: phonesFor(st), id: st.sid, _text: ta.value }], function(s){ return s._text; }, "wa"); } },
      { t: "رسالة SMS", fn: function(){ startSend([{ name: st.name, phone: phonesFor(st), id: st.sid, _text: ta.value }], function(s){ return s._text; }, "sms"); } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     قائمة اتصال بأولوية + «تم التواصل»
     ========================================================================= */
  var OUTCOMES = ["وعد بالحل", "لم يرد", "مسافر", "متوفّى", "مسجّل بمرحلة أخرى", "الرقم خاطئ"];
  function outcomeText(v){ if (!v) return ""; if (typeof v === "object") return v.outcome || "تمّ"; return "تمّ"; }
  SCREENS.excall = function(id){
    var ex = examById(id); if (!ex){ go("prep"); return; }
    $("ttl").textContent = "قائمة الاتصال";
    var m = $("main"); m.innerHTML = "";
    CONTACTED[ex.id] = CONTACTED[ex.id] || {};
    var done = CONTACTED[ex.id];
    var g = groupsOf(ex);
    /* الأولوية: حاول ولم يُكمل أولاً، ثم لم يحاول فقط (بلا ضعاف) */
    var order = g.inprogress.concat(g.notattempt);
    var info = h("div", { class: "card" }, '<h2>بالأولوية</h2><p class="mut">الأهم أولاً: من حاول ولم يُكمل، ثم من لم يحاول. سجّل نتيجة كل تواصل.</p>');
    m.appendChild(info);
    if (!order.length){ m.appendChild(h("div", { class: "card" }, '<p class="mut">لا أحد يحتاج متابعة. أحسنت!</p>')); return; }
    var card = h("div", { class: "card" });
    function key(st){ return (st.sid || st.name); }
    function kindOf(st){ return st.state === "inprogress" ? "inprogress" : "notattempt"; }
    function row(st){
      var k = key(st), ph = phonesFor(st), oc = outcomeText(done[k]);
      var it = h("div", { class: "list-item", style: done[k] ? "opacity:.6" : "" });
      var tag = st.state === "inprogress" ? "لم يُكمل" : "لم يحاول";
      it.appendChild(h("div", { class: "grow" }, '<b>' + esc(st.name) + '</b><span class="mut">' + esc(tag) + ' • ' + (ph ? '<span dir="ltr">' + esc(ph) + '</span>' : 'بلا رقم') + (oc ? ' • <b style="color:#1d6b3a">' + esc(oc) + '</b>' : '') + '</span>'));
      var msg = function(){ return fillTpl(tplText(kindOf(st)), ex, st); };
      var first = ph ? (splitPhones(ph)[0] || ph) : "";
      if (ph){
        var call = h("button", { class: "btn sm pri" }, "اتصال"); call.onclick = function(){ openU("tel:" + localPhone(first)); };
        var wa = h("button", { class: "btn sm" }, "واتساب"); wa.onclick = function(){ openU("https://wa.me/" + waNum(first) + "?text=" + encodeURIComponent(msg())); };
        var sms = h("button", { class: "btn sm" }, "SMS"); sms.onclick = function(){ openU("sms:" + localPhone(first) + "?body=" + encodeURIComponent(msg())); };
        it.appendChild(call); it.appendChild(wa); it.appendChild(sms);
      }
      var ed = h("button", { class: "btn sm" }, "✎ رقم"); ed.onclick = function(){ MTAX.editPhone(st.sid, st.name, function(){ SCREENS.excall(id); }); };
      it.appendChild(ed);
      var mk = h("button", { class: "btn sm" + (done[k] ? " pri" : "") }, done[k] ? "✎ النتيجة" : "النتيجة"); mk.onclick = function(){ outcomeMenu(st.name, function(val){ if (val === null) delete done[k]; else done[k] = { outcome: val, at: Date.now() }; saveContacted(); SCREENS.excall(id); }); };
      it.appendChild(mk); card.appendChild(it);
    }
    order.forEach(row); m.appendChild(card);
    var dn = 0; order.forEach(function(st){ if (done[key(st)]) dn++; });
    info.appendChild(h("p", { class: "mut", style: "margin-top:8px" }, "تمّ التواصل مع " + arNum(dn) + " من " + arNum(order.length)));
  };
  function openU(u){ if (window.MTA && MTA.openUrl) MTA.openUrl(u); else window.open(u); }
  function outcomeMenu(name, cb){
    var body = h("div", null, '<p class="mut">نتيجة التواصل مع ' + esc(name) + ':</p>');
    OUTCOMES.forEach(function(o){ body.appendChild(btn(o, "wide", function(){ box.remove(); cb(o); })); });
    var custom = h("input", { placeholder: "أو اكتب نتيجة بيدك", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:8px" });
    body.appendChild(custom);
    var box = modal("نتيجة التواصل", body, [
      { t: "حفظ المكتوب", pri: true, fn: function(){ if (!custom.value.trim()){ toast("اكتب نتيجة أو اختر"); return false; } cb(custom.value.trim()); } },
      { t: "مسح النتيجة", fn: function(){ cb(null); } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     تذكير متابعة (منبّه على الهاتف)
     ========================================================================= */
  function remindDialog(ex){
    var g = groupsOf(ex), n = g.notattempt.length;
    var body = h("div", null, '<p class="mut">تذكير على هاتفك لمتابعة من لم يحاولوا (' + arNum(n) + ').</p>');
    var sel = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" });
    [["1","بعد يوم"],["2","بعد يومين"],["3","بعد ٣ أيام"]].forEach(function(o){ sel.appendChild(h("option", { value: o[0] }, o[1])); });
    sel.value = "2"; body.appendChild(sel);
    modal("تذكير متابعة", body, [
      { t: "ذكّرني", pri: true, fn: function(){
        if (!(window.MTA && MTA.scheduleReminder)){ toast("التذكير يعمل داخل التطبيق على الهاتف"); return; }
        var at = Date.now() + (+sel.value) * 86400000;
        MTA.scheduleReminder("exr_" + ex.id, String(at), "متابعة اختبار", "تابع " + arNum(n) + " طالباً لم يؤدّوا «" + ex.title + "»");
        toast("ضُبط التذكير");
      } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     التصدير (قائمة/صورة/Excel/PDF)
     ========================================================================= */
  function exportDialog(ex){
    var group = "all", fmt = "xlsx";
    var body = h("div", null);
    body.appendChild(h("p", { class: "mut", style: "margin:2px 0" }, "الفئة:"));
    var gr = h("div", { class: "row", style: "flex-wrap:wrap" });
    [["all","الكل"],["done","أتمّوا"],["notattempt","لم يحاول"],["inprogress","لم يُكمل"],["top","متفوقون"],["support","بحاجة دعم"]].forEach(function(k){ var b = h("button", { class: "chip" + (group === k[0] ? " on" : "") }, k[1]); b.onclick = function(){ group = k[0]; [].forEach.call(gr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; gr.appendChild(b); });
    body.appendChild(gr);
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "الصيغة:"));
    var fr = h("div", { class: "row", style: "flex-wrap:wrap" });
    [["xlsx","Excel"],["csv","CSV"],["pdf","PDF"],["image","صورة"]].forEach(function(k){ var b = h("button", { class: "chip" + (fmt === k[0] ? " on" : "") }, k[1]); b.onclick = function(){ fmt = k[0]; [].forEach.call(fr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; fr.appendChild(b); });
    body.appendChild(fr);
    modal("تصدير القائمة", body, [{ t: "صدّر", pri: true, fn: function(){ doExport(ex, group, fmt); } }, { t: "إلغاء" }]);
  }
  function doExport(ex, group, fmt){
    var list = listOf(ex, group);
    var cols = ["الطالب", "الحالة", "الدرجة", "النسبة", "الهاتف"];
    var stLbl = { done: "أتمّ", inprogress: "لم يُكمل", notattempt: "لم يحاول" };
    var rows = list.map(function(st){ return { "الطالب": st.name, "الحالة": stLbl[st.state] || "", "الدرجة": st.scoreStr || "", "النسبة": st.pct != null ? arNum(Math.round(st.pct)) + "%" : "", "الهاتف": phonesFor(st) }; });
    var color = function(r){ return r["الحالة"] === "لم يحاول" ? "red" : (r["الحالة"] === "لم يُكمل" ? "yellow" : "green"); };
    exportTable(fmt, ex.title + " - " + (GROUP_LABEL[group] || ""), ex.section || "", cols, rows, color, [["green","أتمّ"],["yellow","لم يُكمل"],["red","لم يحاول"]]);
  }

  /* =========================================================================
     مقارنة الشعب
     ========================================================================= */
  function comparePick(){
    var body = h("div", null, '<p class="mut">اختر استيرادين أو أكثر للمقارنة.</p>');
    var wrap = h("div", null);
    EXAMS.slice().sort(function(a,b){ return b.at - a.at; }).forEach(function(ex){ var l = h("label", { class: "check-row", style: "display:flex;gap:8px;align-items:center;margin:4px 0" }); var c = h("input", { type: "checkbox", value: ex.id }); l.appendChild(c); l.appendChild(h("span", null, esc(ex.title) + " — " + esc(ex.section || "") )); wrap.appendChild(l); });
    body.appendChild(wrap);
    modal("مقارنة الشعب", body, [{ t: "قارن", pri: true, fn: function(){ var ids = [].slice.call(wrap.querySelectorAll("input:checked")).map(function(i){ return i.value; }); if (ids.length < 2){ toast("اختر استيرادين على الأقل"); return false; } showCompare(ids); } }, { t: "إلغاء" }]);
  }
  function showCompare(ids){
    var rows = ids.map(function(id){ var ex = examById(id), g = groupsOf(ex), n = ex.students.length, done = g.done.length;
      var scored = g.done.filter(function(s){ return s.pct != null; }); var avg = scored.length ? Math.round(scored.reduce(function(a,s){ return a + s.pct; }, 0) / scored.length) : 0;
      return { "الشعبة": ex.section || ex.title, "الطلبة": arNum(n), "أتمّوا": arNum(done), "لم يحاول": arNum(g.notattempt.length), "المشاركة": (n ? Math.round(done/n*100) : 0) + "%", "المتوسط": avg + "%" };
    });
    var cols = ["الشعبة","الطلبة","أتمّوا","لم يحاول","المشاركة","المتوسط"];
    var body = h("div", { class: "out" });
    body.innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:14px">' +
      '<tr>' + cols.map(function(c){ return '<th style="border:1px solid #ddd;padding:6px;background:#3f3d9e;color:#fff">' + c + '</th>'; }).join("") + '</tr>' +
      rows.map(function(r){ return '<tr>' + cols.map(function(c){ return '<td style="border:1px solid #ddd;padding:6px;text-align:center">' + esc(r[c]) + '</td>'; }).join("") + '</tr>'; }).join("") + '</table>';
    modal("مقارنة الشعب", body, [{ t: "تصدير Excel", pri: true, fn: function(){ exportTable("xlsx", "مقارنة الشعب", "", cols, rows); } }, { t: "إغلاق" }]);
  }

  /* =========================================================================
     ملف الطالب التراكمي + تكرار الغياب
     ========================================================================= */
  function cumuKey(st){ return nmTokens(st.name).join(" "); }
  function buildCumu(){
    var map = {};
    EXAMS.slice().sort(function(a,b){ return a.at - b.at; }).forEach(function(ex){
      ex.students.forEach(function(st){ var k = cumuKey(st); if (!k) return; var e = map[k] || (map[k] = { name: st.name, exams: 0, attempted: 0, missed: 0, pcts: [] }); e.exams++; if (st.state === "notattempt") e.missed++; else e.attempted++; if (st.pct != null) e.pcts.push(st.pct); });
    });
    return map;
  }
  function cumulative(){
    var map = buildCumu(), keys = Object.keys(map).sort(function(a,b){ return map[b].missed - map[a].missed; });
    if (!keys.length){ toast("لا بيانات"); return; }
    var cols = ["الطالب","اختبارات","أدّى","غاب","متوسط النسبة"];
    var rows = keys.map(function(k){ var e = map[k]; var avg = e.pcts.length ? Math.round(e.pcts.reduce(function(a,x){ return a+x; },0)/e.pcts.length) : null; return { "الطالب": e.name, "اختبارات": arNum(e.exams), "أدّى": arNum(e.attempted), "غاب": arNum(e.missed), "متوسط النسبة": avg != null ? arNum(avg) + "%" : "—" }; });
    var body = h("div", { class: "out", style: "max-height:55vh;overflow:auto" });
    body.innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:13px"><tr>' + cols.map(function(c){ return '<th style="border:1px solid #ddd;padding:5px;background:#3f3d9e;color:#fff">' + c + '</th>'; }).join("") + '</tr>' + rows.map(function(r){ return '<tr>' + cols.map(function(c){ return '<td style="border:1px solid #ddd;padding:5px;text-align:center">' + esc(r[c]) + '</td>'; }).join("") + '</tr>'; }).join("") + '</table>';
    modal("ملف الطالب التراكمي", body, [{ t: "تصدير Excel", pri: true, fn: function(){ exportTable("xlsx", "الملف التراكمي", "", cols, rows); } }, { t: "إغلاق" }]);
  }
  function repeatAbsent(){
    var map = buildCumu(), keys = Object.keys(map).filter(function(k){ return map[k].missed >= 2; }).sort(function(a,b){ return map[b].missed - map[a].missed; });
    if (!keys.length){ toast("لا يوجد من تكرر غيابه (مرتين فأكثر)"); return; }
    var body = h("div", { class: "out" });
    body.innerHTML = '<p class="mut">غابوا عن مرتين فأكثر:</p>' + keys.map(function(k){ var e = map[k]; return '<div style="padding:6px 0;border-bottom:1px solid #eee">' + esc(e.name) + ' — غاب ' + arNum(e.missed) + ' من ' + arNum(e.exams) + '</div>'; }).join("");
    modal("تكرار الغياب", body, [{ t: "إغلاق" }]);
  }

  /* =========================================================================
     إعدادات: الحدود والقوالب
     ========================================================================= */
  function settingsDialog(){
    var body = h("div", null);
    body.appendChild(h("p", { class: "mut", style: "margin:2px 0" }, "حدّ التفوّق (% فأعلى):"));
    var top = h("input", { type: "number", value: topCut(), style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" }); body.appendChild(top);
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "حدّ الحاجة للدعم (أقل من %):"));
    var sup = h("input", { type: "number", value: supCut(), style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" }); body.appendChild(sup);
    body.appendChild(h("hr"));
    body.appendChild(h("p", { class: "mut", style: "margin:4px 0" }, "قوالب الرسائل:"));
    var tas = {};
    Object.keys(DEF_TPL).forEach(function(kind){ body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px;font-weight:700" }, TPL_LABEL[kind])); var ta = h("textarea", { rows: 2, style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;font-family:inherit;font-size:13px" }, tplText(kind)); tas[kind] = ta; body.appendChild(ta); });
    modal("الحدود والقوالب", body, [
      { t: "حفظ", pri: true, fn: function(){ var tc = +top.value || 90, sc = +sup.value || 50; PREF.set("exTop", tc); PREF.set("exSup", sc); Object.keys(tas).forEach(function(k){ PREF.set("exTpl_" + k, tas[k].value); }); toast("حُفظ"); } },
      { t: "استعادة القوالب", fn: function(){ Object.keys(DEF_TPL).forEach(function(k){ PREF.set("exTpl_" + k, DEF_TPL[k]); }); toast("أُعيدت القوالب"); return false; } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     الالتزام بالتعميم: شاشة الموديل تصبح «الموديل الرسمي» فقط (بلا أتمتة)
     ========================================================================= */
  SCREENS.moodle = function(){
    $("ttl").textContent = "الموديل الرسمي";
    var m = $("main"); m.innerHTML = "";
    var url = PREF.get("mUrl", "https://moodle.unrwa.org/moodle");
    var c = h("div", { class: "card" }, '<h2>الوصول الرسمي فقط</h2><p class="mut">التزاماً بتعميم الأونروا، يتعامل هذا التطبيق مع التحضير والمتابعة على جهازك فقط، ولا يدخل الموديل ولا ينفّذ عليه عمليات آلية. ادخل المنصة من تطبيق الموديل الرسمي أو موقعه مباشرة.</p>');
    c.appendChild(btn("افتح موقع الموديل الرسمي", "pri wide", function(){ if (window.MTA && MTA.openUrl) MTA.openUrl(url); else window.open(url, "_blank"); }));
    m.appendChild(c);
    var c2 = h("div", { class: "card" }, '<h2>تنظيف</h2><p class="mut">امسح أي بيانات دخول قديمة محفوظة من الإصدارات السابقة.</p>');
    c2.appendChild(btn("امسح بيانات الموديل المحفوظة", "", function(){
      try { if (typeof MD !== "undefined" && MD.logout) MD.logout(); } catch(e){}
      try { if (window.MTA && MTA.secretDel) MTA.secretDel("mpass"); } catch(e){}
      try { if (window.MTA && MTA.bgDisable) MTA.bgDisable(); } catch(e){}
      toast("تمّ المسح");
    }));
    m.appendChild(c2);
  };

  /* =========================================================================
     ربط القائمة الرئيسية: متابعة + الموديل الرسمي، وإخفاء أدوات الأتمتة
     ========================================================================= */
  var _home = SCREENS.home;
  SCREENS.home = function(){
    _home();
    var m = $("main");
    /* ملاحظة التزام */
    if (!m.querySelector("#prepNote")){
      var note = h("div", { class: "card", id: "prepNote", style: "border-inline-start:5px solid #1d6b3a" }, '<p class="mut" style="margin:0">نسخة التحضير والمتابعة: تعمل على جهازك فقط، ولا تتصل بالموديل. للوصول للمنصة استخدم الموديل الرسمي.</p>');
      m.insertBefore(note, m.children[1] || null);
    }
    /* أعِد بناء بطاقة القائمة */
    var card = Array.prototype.filter.call(m.querySelectorAll(".card"), function(x){ var hh = x.querySelector("h2"); return hh && /الطلاب والموديل/.test(hh.textContent); })[0];
    var tilesHost = card && (card.querySelector(".tiles") || card.querySelector(".row"));
    if (card && tilesHost){
      tilesHost.innerHTML = "";
      function tile(ic, t, sub, bg, fg, fn){ var b = h("button", { class: "tile", style: "background:" + bg + ";color:" + fg }, (ICON[ic] || "") + '<b>' + t + '</b>' + (sub ? '<small>' + sub + '</small>' : '')); b.onclick = fn; tilesHost.appendChild(b); }
      var h2 = card.querySelector("h2"); if (h2) h2.textContent = "المتابعة والتحضير";
      tile("chart", "متابعة الاختبارات", arNum(EXAMS.length) + " استيراد", "#E1F5EE", "#085041", function(){ go("prep"); });
      tile("msg", "الطلاب والرسائل", arNum(CLASSES.length) + " كشوف", "#FBEAF0", "#72243E", function(){ go("students"); });
      tile("books", "مكتبتي", "", "#FAEEDA", "#633806", function(){ go("library"); });
      tile("school", "الموديل الرسمي", "فتح المنصة", "#3f3d9e", "#fff", function(){ go("moodle"); });
    }
    /* إزالة مؤشّر التسجيل المسبق (متعلّق بالموديل) */
    var pre = m.querySelector("#preInd"); if (pre) pre.remove();
  };
  if (CUR && CUR.s === "home") SCREENS.home();

})();
