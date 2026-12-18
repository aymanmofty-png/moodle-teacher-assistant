/* ===========================================================================
   admin.js — تقارير مدير المدرسة (على مستوى المدرسة)
   يستورد كشف «حالة تقدم الطلاب» (الوكالة): كل الشعب، عمود الحالة
   (أتمّ الجميع / أتمّ البعض / لم يحاول). لا اتصال بالموديل.
   تقرير المدرسة + فرز (جاهز/مرن/ذكاء) + قوائم بالهواتف + تقارير المعلمين
   + شهادات شكر المربّين + لوحة/رسم/زمن/هدف/PDF/نسخ احتياطي/PIN.
   =========================================================================== */
(function(){
  "use strict";

  var MASTER = DB.get("statusMaster", null);
  var SNAPS = DB.get("statusSnaps", []);
  var MURABBI = DB.get("murabbiMap", {});
  var MURABBI_PH = DB.get("murabbiPhones", {});
  function saveMurabbiPh(){ try { DB.set("murabbiPhones", MURABBI_PH); } catch(e){} }
  /* القائمة الكاملة للطلاب في الشعبة (كل الأشهر)؛ sec.students = طلاب الشهر المعروض فقط */
  function fullStuds(sec){ return (sec && (sec.all || sec.students)) || []; }
  function saveMaster(){
    try {
      var filt = [];
      if (MASTER && MASTER.sections){ MASTER.sections.forEach(function(sec){ filt.push(sec.students); if (sec.all){ sec.students = sec.all; delete sec.all; } }); }
      try { sortSections(); } catch(e){}
      DB.set("statusMaster", MASTER);
      if (MASTER && MASTER.sections){ MASTER.sections.forEach(function(sec, i){ sec.all = sec.students; sec.students = filt[i] || sec.students; }); }
    } catch(e){ alert("تعذّر الحفظ: المساحة ممتلئة."); }
  }
  function saveSnaps(){ try { DB.set("statusSnaps", SNAPS.slice(-24)); } catch(e){} }
  function saveMurabbi(){ try { DB.set("murabbiMap", MURABBI); } catch(e){} }
  function principal(){ return PREF.get("principal", ""); }
  function schoolName(){ return PREF.get("schoolName", ""); }
  function target(){ return +PREF.get("adminTarget", 85); }

  /* مستويات الألوان (كأسطورة تقرير المدير) */
  var LEVELS = [
    { min: 90, key: "lv90", bg: "#bfe6c2", bar: "#1e7d34", t: "٩٠٪ فأعلى" },
    { min: 80, key: "lv80", bg: "#dcefc9", bar: "#4faa3f", t: "٨٠–٨٩٪" },
    { min: 70, key: "lv70", bg: "#fff2c0", bar: "#d4a017", t: "٧٠–٧٩٪" },
    { min: 60, key: "lv60", bg: "#ffe1bf", bar: "#e08a2e", t: "٦٠–٦٩٪" },
    { min: 50, key: "lv50", bg: "#ffcfae", bar: "#d9702a", t: "٥٠–٥٩٪" },
    { min: 30, key: "lv30", bg: "#f7cccc", bar: "#d85c5c", t: "٣٠–٤٩٪" },
    { min: 0,  key: "lv0",  bg: "#f0b0b0", bar: "#c0392b", t: "أقل من ٣٠٪" }
  ];
  LEVELS.forEach(function(l){ ROWBG[l.key] = l.bg; });
  function levelOf(pct){ for (var i=0;i<LEVELS.length;i++) if (pct >= LEVELS[i].min) return LEVELS[i]; return LEVELS[LEVELS.length-1]; }

  /* ---------- تصنيف الحالة ---------- */
  function classify(s){
    s = normAr(s || "");
    if (!s) return "none";
    if (/اتم جميع|واتم|اتم الجميع|متقدم واتم|مكتمل الكل|انجز الكل/.test(s)) return "all";
    if (/غير متقدم|لم يحاول|لم يتقدم|لم يبدا|غائب/.test(s)) return "none";
    if (/غير متم|بعض|لم يتم|لم يكمل|ناقص/.test(s)) return "some";
    return "none";
  }
  function findCol(cols, re){ for (var i=0;i<cols.length;i++){ if (re.test(normAr(cols[i]))) return cols[i]; } return null; }

  /* مفتاح شعبة موحّد مهما اختلفت الصياغة: «الصف السابع ١» = «السابع الأساسي»/«1» */
  var GRADEW = { اول: 1, الاول: 1, ثاني: 2, الثاني: 2, ثالث: 3, الثالث: 3, رابع: 4, الرابع: 4, خامس: 5, الخامس: 5, سادس: 6, السادس: 6, سابع: 7, السابع: 7, ثامن: 8, الثامن: 8, تاسع: 9, التاسع: 9, عاشر: 10, العاشر: 10 };
  function toLatinDigits(s){ return String(s == null ? "" : s).replace(/[٠-٩]/g, function(c){ return "٠١٢٣٤٥٦٧٨٩".indexOf(c); }); }
  function secCanon(gradeText, numText){
    var s = normAr((gradeText || "") + " " + (numText || ""));
    var g = 0; for (var w in GRADEW){ if (s.indexOf(w) > -1){ if (GRADEW[w] > g || !g) g = GRADEW[w]; } }
    var dm = toLatinDigits(numText || gradeText || "").match(/\d+/);
    if (!dm){ dm = toLatinDigits(s).match(/\d+/); }
    return (g || "?") + "|" + (dm ? dm[0] : "?");
  }

  /* ---------- استيراد الكشف الأصلي ---------- */
  function parseMaster(sheets){
    var sections = [], murabbiFound = false;
    sheets.forEach(function(sh){
      if (!sh.rows || sh.rows.length < 2) return;
      var t = tableFromRows(sh.rows), cols = t.cols, rows = t.rows;
      var cName = findCol(cols, /اسم الطالب|^الاسم|student|^name/) || findCol(cols, /اسم/);
      if (!cName) return;
      var cGrade = findCol(cols, /^الصف|grade/);
      var cSec = findCol(cols, /^الشعبه|section/);
      var cId = findCol(cols, /بطاقه التعريف|رقم الهويه|^الهويه|^id|رقم الطالب/);
      var cStat = findCol(cols, /الحاله|status|state|^اتم/);
      var cNote = findCol(cols, /ملاحظات حول|ملاحظه/);
      var cActive = findCol(cols, /نشط|مجموعه الواتساب|مجموعة/);
      var cMurab = findCol(cols, /مربي الشعبه$|^مربي/);
      var phoneCols = cols.filter(function(c){ return /جوال|هاتف|موبايل|phone/.test(normAr(c)); });
      var first = rows[0] || {};
      var grade = clean(cGrade ? first[cGrade] : (sh.name || "").replace(/_.*/, ""));
      var secNo = clean(cSec ? first[cSec] : (sh.name || "").replace(/.*_/, ""));
      var secKey = normAr(grade) + "|" + normAr(secNo);
      var murab = "";
      var students = rows.map(function(r){
        var phones = [];
        phoneCols.forEach(function(pc){ var d = digits(r[pc]); if (d && !/^0+$/.test(d) && d.length >= 7) phones.push(d); });
        if (cMurab && clean(r[cMurab]) && !/#n\/a/i.test(r[cMurab]) && clean(r[cMurab]).length > 2 && !/^[0-9]/.test(clean(r[cMurab]))) { if (!murab) murab = clean(r[cMurab]); }
        return {
          name: clean(cName ? r[cName] : ""),
          sid: cId ? digits(r[cId]) : "",
          phones: phones,
          status: classify(cStat ? r[cStat] : ""),
          statusText: clean(cStat ? r[cStat] : ""),
          note: cNote ? clean(r[cNote]) : "",
          active: cActive ? clean(r[cActive]) : ""
        };
      }).filter(function(s){ return s.name; });
      if (!students.length) return;
      var canonKey = secCanon(grade, secNo);
      if (murab){ MURABBI[canonKey] = murab; murabbiFound = true; }
      sections.push({ secKey: secKey, canonKey: canonKey, grade: grade, section: secNo, label: (grade + " " + secNo).trim(), students: students });
    });
    if (murabbiFound) saveMurabbi();
    return sections;
  }
  /* بناء الشعب من استيراد مُطابَق (يطبّق نفس الربط على كل الأوراق) */
  function parseMasterMapped(res){
    var sections = [];
    res.sheets.forEach(function(sh){
      var rows = res.rowsOf(sh.rows);
      var students = rows.map(function(r){
        var phones = []; [r.phone1, r.phone2, r.phone3].forEach(function(p){ var d = digits(p); if (d && !/^0+$/.test(d) && d.length >= 7) phones.push(d); });
        return { name: clean(r.name), sid: r.sid ? digits(r.sid) : "", phones: phones, status: classify(r.status), statusText: clean(r.status), note: clean(r.note), active: clean(r.active) };
      }).filter(function(s){ return s.name; });
      if (!students.length) return;
      var first = rows[0] || {};
      var grade = clean(first.grade) || (sh.name || "").replace(/_.*/, "");
      var secNo = clean(first.section) || (sh.name || "").replace(/.*_/, "");
      var secKey = normAr(grade) + "|" + normAr(secNo), canonKey = secCanon(grade, secNo);
      sections.push({ secKey: secKey, canonKey: canonKey, grade: grade, section: secNo, label: (grade + " " + secNo).trim(), students: students });
    });
    return sections;
  }
  function clean(s){ return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }

  /* =========================================================================
     التقرير الرسمي الدقيق: عمود لكل اختبار (تم التسليم/تمت المحاولة/لا توجد محاولات)
     القاعدة الرسمية: الإكمال = (عدد الاختبارات المُسلَّمة) ÷ (الطلاب × عدد الاختبارات)
     ========================================================================= */
  var ST_DONE = "done", ST_TRIED = "tried", ST_NONE = "none", ST_NA = "na";
  function cellState(v){
    var s = normAr(v);
    if (!s) return ST_NONE;
    if (/غير منطبق|لا ينطبق/.test(s)) return ST_NA;
    if (/تم التسليم|^سلم|مسلم|مكتمل|انجز|اتم/.test(s)) return ST_DONE;
    if (/لا توجد محاولات|لم يحاول|بدون محاوله|لا محاوله|غائب|غياب/.test(s)) return ST_NONE;
    if (/تمت المحاوله|محاول|قيد|جاري|لم يكمل|لم يتم|غير متم|بعض|ناقص/.test(s)) return ST_TRIED;
    return ST_NONE;
  }
  var SUBJECTS = [
    { re: /رياضي/, label: "رياضيات" },
    { re: /احياء|فيزيا|كيميا|علوم/, label: "علوم" },
    { re: /انجليزي|انكليزي|english/, label: "إنجليزي" },
    { re: /لغه عربيه|^عربي|اللغه العربيه|عربي/, label: "عربي" },
    { re: /اجتماعي|تاريخ|جغرافي|وطنيه/, label: "اجتماعيات" },
    { re: /اسلامي|تربيه اسلاميه|قران|دين/, label: "إسلامية" },
    { re: /تكنولوجي|حاسوب|معلومات/, label: "تكنولوجيا" }
  ];
  function subjectOf(colName){
    var s = normAr(colName);
    var m = s.match(/ماده (.+?)(?: للصف| للصفوف| الصف|$)/);
    var base = m ? m[1] : s;
    for (var i = 0; i < SUBJECTS.length; i++) if (SUBJECTS[i].re.test(base) || SUBJECTS[i].re.test(s)) return SUBJECTS[i].label;
    return clean((m ? m[1] : colName).replace(/للصف.*/, "")) || clean(colName);
  }
  /* كشف الشهر من اسم عمود الاختبار (الشهر الأول/الثاني...) */
  var MONTHW = { الاول: 1, اول: 1, الثاني: 2, ثاني: 2, الثالث: 3, ثالث: 3, الرابع: 4, رابع: 4, الخامس: 5, خامس: 5, السادس: 6, سادس: 6 };
  var MONTH_LABEL = { "1": "الشهر الأول", "2": "الشهر الثاني", "3": "الشهر الثالث", "4": "الشهر الرابع", "5": "الشهر الخامس", "6": "الشهر السادس", "0": "غير محدّد" };
  function monthOf(colName){ var s = normAr(colName); var m = s.match(/الشهر (\S+)/); if (m && MONTHW[m[1]] != null) return MONTHW[m[1]]; for (var w in MONTHW){ if (s.indexOf("الشهر " + w) > -1) return MONTHW[w]; } return 0; }
  /* الشهر النشط المختار (افتراضياً الأحدث) */
  var AM_SEL = null;
  function monthsOf(){ return (MASTER && MASTER.months && MASTER.months.length) ? MASTER.months.slice().sort(function(a, b){ return a - b; }) : [0]; }
  function activeMonth(){ var ms = monthsOf(); if (AM_SEL != null && ms.indexOf(AM_SEL) > -1) return AM_SEL; return ms[ms.length - 1]; }
  /* تثبيت حقول الشهر النشط على كل طالب (ليبقى بقية الكود دون تغيير) */
  function applyMonth(){
    if (!MASTER || !MASTER.sections) return; var m = activeMonth();
    var multi = MASTER.months && MASTER.months.length > 1;
    MASTER.sections.forEach(function(sec){
      if (!sec.all) sec.all = sec.students || [];            /* القائمة الكاملة المرجعية (كل الأشهر) */
      sec.all.forEach(function(s){
        var e = s.exByMonth && s.exByMonth[m];
        if (e){ s.exStates = e.states || []; s.exComp = e.comp || 0; s.exAtt = e.att || 0; s.exDen = e.den || 0; s.nex = (e.states || []).length; s.status = e.den ? (e.comp === e.den ? "all" : e.att === 0 ? "none" : "some") : "none"; }
        else { s.exStates = []; s.exComp = 0; s.exAtt = 0; s.exDen = 0; s.nex = 0; s.status = "none"; }
      });
      /* طلاب الشهر المعروض فقط: من ورد اسمه في كشف هذا الشهر (نقل/حذف/جدد = كل شهر بروستره) */
      sec.students = multi ? sec.all.filter(function(s){ return s.exByMonth && s.exByMonth[m]; }) : sec.all.slice();
    });
  }
  /* يستقبل نتيجة importMap، يكتشف أعمدة الاختبارات تلقائياً، ويبني الشعب */
  function parseAssessment(res){
    var rows = res.sheets[res.sheetIdx].rows || [], hi = res.headerIdx, head = rows[hi] || [], ci = res.colIdx;
    var mapped = {}; Object.keys(ci).forEach(function(k){ if (ci[k] != null && ci[k] >= 0) mapped[ci[k]] = 1; });
    var data = rows.slice(hi + 1).filter(function(r){ return r && clean(r[ci.name]) && !/^الاجمالي|^اجمالي|^المجموع/.test(normAr(clean(r[ci.name]))); });
    var cand = [];
    for (var c = 0; c < head.length; c++){ if (mapped[c]) continue; var nm = clean(head[c]); if (!nm) continue; cand.push({ idx: c, name: nm }); }
    var exCols = cand.filter(function(cc){
      var hits = 0, tot = 0;
      data.forEach(function(r){ var v = clean(r[cc.idx]); if (v){ tot++; if (cellState(v)) hits++; } });
      return tot > 0 && hits / tot >= 0.5;
    });
    exCols.forEach(function(cc){ cc.sub = subjectOf(cc.name); cc.month = monthOf(cc.name); });
    var monthsSet = {}; exCols.forEach(function(cc){ monthsSet[cc.month] = 1; });
    var fileMonths = Object.keys(monthsSet).map(Number);
    var map = {};
    data.forEach(function(r){
      var name = clean(r[ci.name]); if (!name) return;
      var grade = ci.grade != null ? clean(r[ci.grade]) : "", secNo = ci.section != null ? clean(r[ci.section]) : "";
      var canonKey = secCanon(grade, secNo), sidv = ci.sid != null ? digits(r[ci.sid]) : "";
      var byM = {};
      exCols.forEach(function(cc){ var st = cellState(r[cc.idx]); var e = byM[cc.month] || (byM[cc.month] = { states: [], comp: 0, att: 0, den: 0 }); e.states.push({ sub: cc.sub, name: cc.name, state: st }); if (st !== ST_NA){ e.den++; if (st === ST_DONE){ e.comp++; e.att++; } else if (st === ST_TRIED) e.att++; } });
      var g = map[canonKey] || (map[canonKey] = { grade: grade, section: secNo, students: [], subjects: exCols.map(function(cc){ return cc.sub; }) });
      g.students.push({ name: name, sid: sidv, phones: [], exByMonth: byM, statusText: "" });
    });
    var sections = Object.keys(map).map(function(k){ var g = map[k]; return { secKey: normAr(g.grade) + "|" + normAr(g.section), canonKey: k, grade: g.grade, section: g.section, label: (g.grade + " " + g.section).trim(), students: g.students, subjects: g.subjects }; });
    return { sections: sections, examCols: exCols.map(function(cc){ return { name: cc.name, sub: cc.sub, month: cc.month }; }), months: fileMonths };
  }
  /* هل الطالبان شخص واحد؟ الهوية قطعية، ثم الاسم مع مراعاة المركّب ورفض اختلاف الاسم الأول (الإخوة) */
  function sameStudent(aT, aId, bT, bId){
    if (aId && bId){ if (aId === bId) return true; return false; }   /* هويتان مختلفتان = طالبان مختلفان */
    if (!aT.length || !bT.length) return false;
    if (!famEq(famUnit(aT), famUnit(bT))) return false;
    var bothFirst = aT[0] && bT[0];
    if (bothFirst && !tokEq(aT[0], bT[0])) return false;
    if (bothFirst && tokEq(aT[0], bT[0])) return true;
    return tokEq(aT[1] || "", bT[1] || "") || isSubseq(aT, bT) || isSubseq(bT, aT) || sharedCount(meaningfulToks(aT), meaningfulToks(bT)) >= 2;
  }
  /* دمج شهور متعددة في كشف واحد — يطابق الطالب بالهوية/الاسم فلا يتكرّر، ولا يحذف أحداً */
  function mergeSections(newSecs, months){
    if (!MASTER || !MASTER.sections) MASTER = { at: Date.now(), file: "", sections: [], months: [] };
    if (!MASTER.months) MASTER.months = [];
    (months || []).forEach(function(m){ if (MASTER.months.indexOf(m) < 0) MASTER.months.push(m); });
    var byKey = {}; MASTER.sections.forEach(function(s){ byKey[s.canonKey || secCanon(s.grade, s.section)] = s; });
    newSecs.forEach(function(ns){
      var old = byKey[ns.canonKey];
      if (!old){ ns.all = ns.students.slice(); byKey[ns.canonKey] = ns; return; }
      if (!old.all) old.all = old.students || [];
      var info = old.all.map(function(s){ return { s: s, t: nameToks(s.name), id: digits(s.sid), used: false }; });
      ns.students.forEach(function(s){
        var nt = nameToks(s.name), nid = digits(s.sid), m = null;
        for (var k = 0; k < info.length; k++){ if (info[k].used) continue; if (sameStudent(nt, nid, info[k].t, info[k].id)){ m = info[k]; break; } }
        if (m){ m.used = true; var o = m.s;
          if (!o.sid && s.sid) o.sid = s.sid;
          o.exByMonth = o.exByMonth || {};
          for (var mm in s.exByMonth){ o.exByMonth[mm] = s.exByMonth[mm]; }   /* يستبدل بيانات هذا الشهر */
        } else { old.all.push(s); info.push({ s: s, t: nt, id: nid, used: true }); }
      });
      old.students = old.all;
      if (ns.subjects && ns.subjects.length) old.subjects = ns.subjects;
      byKey[ns.canonKey] = old;
    });
    MASTER.sections = Object.keys(byKey).map(function(k){ return byKey[k]; });
    MASTER.at = Date.now(); MASTER.exact = true; MASTER.official = true;
    applyMonth(); saveMaster(); pushSnapshot();
  }
  /* تجميع لكل مادة: مصفوفة الشعب × المواد + إجمالي المدرسة لكل مادة */
  function subjectAgg(){
    var subs = [], seen = {};
    MASTER.sections.forEach(function(sec){ (sec.students || []).forEach(function(s){ (s.exStates || []).forEach(function(e){ if (!seen[e.sub]){ seen[e.sub] = 1; subs.push(e.sub); } }); }); });
    var school = {}; subs.forEach(function(x){ school[x] = { comp: 0, att: 0, den: 0 }; });
    var secRows = MASTER.sections.map(function(sec){
      var per = {}; subs.forEach(function(x){ per[x] = { comp: 0, att: 0, den: 0 }; });
      (sec.students || []).forEach(function(s){ (s.exStates || []).forEach(function(e){ if (e.state === ST_NA) return; per[e.sub].den++; school[e.sub].den++; if (e.state === ST_DONE){ per[e.sub].comp++; per[e.sub].att++; school[e.sub].comp++; school[e.sub].att++; } else if (e.state === ST_TRIED){ per[e.sub].att++; school[e.sub].att++; } }); });
      return { sec: sec, per: per, st: stats(sec) };
    });
    secRows.sort(function(a, b){ return b.st.comp - a.st.comp; });
    return { subs: subs, school: school, rows: secRows };
  }
  function pct(o){ return o && o.den ? Math.round(o.comp / o.den * 100) : 0; }

  /* ---------- إحصاء شعبة ---------- */
  function stats(sec){
    var all = 0, some = 0, none = 0, tot = sec.students.length;
    var exC = 0, exA = 0, exD = 0, exact = false;
    sec.students.forEach(function(s){
      if (s.status === "all") all++; else if (s.status === "some") some++; else none++;
      if (s.nex){ exact = true; exC += (s.exComp || 0); exA += (s.exAtt || 0); exD += (s.exDen != null ? s.exDen : s.nex); }
    });
    var att, comp;
    if (exact && exD){ att = exA / exD * 100; comp = exC / exD * 100; }    /* القاعدة الرسمية: المُسلَّم ÷ (الطلاب×الاختبارات) */
    else { att = tot ? (all + some) / tot * 100 : 0; comp = tot ? (all + 0.5 * some) / tot * 100 : 0; }
    return { total: tot, all: all, some: some, none: none, att: Math.round(att), comp: Math.round(comp), exComp: exC, exAtt: exA, exDen: exD, exact: exact };
  }
  function schoolTotals(){
    var a = 0, s = 0, n = 0, t = 0, exC = 0, exA = 0, exD = 0, exact = false;
    MASTER.sections.forEach(function(sec){ var st = stats(sec); a += st.all; s += st.some; n += st.none; t += st.total; if (st.exact){ exact = true; exC += st.exComp; exA += st.exAtt; exD += st.exDen; } });
    var att, comp;
    if (exact && exD){ att = exA / exD * 100; comp = exC / exD * 100; }
    else { att = t ? (a + s) / t * 100 : 0; comp = t ? (a + 0.5 * s) / t * 100 : 0; }
    return { all: a, some: s, none: n, total: t, att: Math.round(att), comp: Math.round(comp), exComp: exC, exAtt: exA, exDen: exD, exact: exact, sections: MASTER.sections.length };
  }
  function monLabel(m){ return PREF.get("monthLabel_" + m, MONTH_LABEL[m] || ("شهر " + m)); }
  function longPress(el, fn){ var t; el.addEventListener("touchstart", function(){ t = setTimeout(fn, 600); }, { passive: true }); el.addEventListener("touchend", function(){ clearTimeout(t); }); el.addEventListener("touchmove", function(){ clearTimeout(t); }); el.oncontextmenu = function(e){ e.preventDefault(); fn(); return false; }; }
  function deleteMonth(m){ MASTER.sections.forEach(function(sec){ fullStuds(sec).forEach(function(s){ if (s.exByMonth) delete s.exByMonth[m]; }); if (sec.all) sec.all = sec.all.filter(function(s){ return s.exByMonth && Object.keys(s.exByMonth).length; }); }); MASTER.months = (MASTER.months || []).filter(function(x){ return x !== m; }); AM_SEL = null; try { applyMonth(); } catch(e){} saveMaster(); toast("حُذف الاختبار"); drawAdmin(); }
  function monthMenu(m){ modal(monLabel(m), h("div", null, '<p class="mut">ماذا تريد بهذا الاختبار؟</p>'), [
    { t: "إعادة التسمية", pri: true, fn: function(){ var nm = prompt("الاسم الجديد لهذا الاختبار:", monLabel(m)); if (nm != null){ PREF.set("monthLabel_" + m, nm.trim() || (MONTH_LABEL[m] || ("شهر " + m))); drawAdmin(); } } },
    { t: "حذف الاختبار (تبقى أسماء الطلاب)", fn: function(){ if (confirm("حذف «" + monLabel(m) + "» وكل نتائجه؟ (تبقى أسماء الطلاب وأرقامهم)")) deleteMonth(m); } },
    { t: "حذف الاختبار + كل الطلاب", fn: function(){ if (confirm("حذف «" + monLabel(m) + "» وجميع أسماء الطلاب والاختبارات؟ لا يمكن التراجع.")){ MASTER = null; try { DB.set("statusMaster", null); } catch(e){} SNAPS.length = 0; saveSnaps(); _autoDeduped = true; toast("حُذف كل شيء"); drawAdmin(); } } },
    { t: "إغلاق" }
  ]); }
  function ckOf(sec){ return sec.canonKey || secCanon(sec.grade, sec.section); }
  function secRank(sec){ var p = String(ckOf(sec)).split("|"); var g = parseInt(p[0], 10), n = parseInt(p[1], 10); return [isNaN(g) ? 999 : g, isNaN(n) ? 999 : n]; }
  function sortSections(){ if (!MASTER || !MASTER.sections) return; MASTER.sections.sort(function(a, b){ var ra = secRank(a), rb = secRank(b); return (ra[0] - rb[0]) || (ra[1] - rb[1]) || normAr(a.label || "").localeCompare(normAr(b.label || "")); }); }
  var UNMATCHED = [];
  var CAND_LABEL = { 4: "تطابق رقم الهوية", 3: "نفس الاسم والأب والعائلة", 2: "نفس الاسم الأول ونفس العائلة", 1: "قريب — نفس العائلة" };
  function bestCandidate(u){
    if (!MASTER) return null;
    var ut = u.toks || [], fam = famUnit(ut), um = meaningfulToks(ut), ids = u.ids || [], best = null, bestScore = -1;
    MASTER.sections.forEach(function(sec){ fullStuds(sec).forEach(function(s){
      var st = nameToks(s.name); if (!famEq(famUnit(st), fam)) return;
      var idMatch = ids.length && digits(s.sid) && ids.indexOf(digits(s.sid)) > -1;
      var bothFirst = st[0] && ut[0], firstMatch = bothFirst && tokEq(st[0], ut[0]);
      if (bothFirst && !firstMatch && !idMatch) return;                   /* اسمان أوّلان مختلفان ← ليس نفسه (ولو تطابق الأب) */
      var fatherMatch = st.length > 1 && ut.length > 1 && tokEq(st[1], ut[1]);
      var shared = sharedCount(um, meaningfulToks(st));
      var lvl = idMatch ? 4 : (firstMatch && fatherMatch) ? 3 : firstMatch ? 2 : (fatherMatch || shared >= 2) ? 1 : 0;
      if (!lvl) return;
      var score = lvl * 100 + shared * 10 + (uniqNums(s).length ? 0 : 2);
      if (score > bestScore){ bestScore = score; best = { s: s, sec: sec, shared: shared, lvl: lvl }; }
    }); });
    return best;
  }
  function candDetail(cand){ var id = digits(cand.s.sid); return esc(cand.s.name) + ' — ' + esc(cand.sec.label) + (id ? ' — هوية: ' + esc(cand.s.sid) : ''); }
  function applyMatch(u, cand){ if (!cand) return false; try { MTAX.setFix(cand.s.sid, cand.s.name, u.phs); clearWrong(cand.s); u._done = true; return true; } catch(e){ return false; } }
  function matchUnmatchedScreen(){
    var list = UNMATCHED.filter(function(u){ return !u._done; });
    var body = h("div", null, '<p class="mut">أرقام لم تُطابَق تلقائياً. لكل رقم أقرب طالب مرشّح — اضغط «طابِق» لإسناده، أو «طابِق الكل» للمرشّحين الأقوياء.</p>');
    if (!list.length){ body.appendChild(h("p", { class: "mut" }, "لا يوجد أرقام غير مطابقة.")); modal("مطابقة الأرقام", body, [{ t: "إغلاق" }]); return; }
    var wrap = h("div", { style: "max-height:56vh;overflow:auto" });
    list.forEach(function(u){
      var cand = bestCandidate(u);
      var row = h("div", { style: "border:1px solid var(--line);border-radius:10px;padding:9px;margin-bottom:7px" });
      var uid = (u.ids && u.ids.length) ? ' <span style="color:#7a8694">· هوية: ' + esc(u.ids[0]) + '</span>' : '';
      row.innerHTML = '<b style="font-size:13.5px">' + esc(u.name) + '</b>' + uid + '<div dir=ltr style="color:#0F6E56;font-weight:700;font-size:12.5px">' + esc(u.phs) + '</div>' + (cand ? '<div class="mut" style="font-size:12.5px;margin-top:3px">المرشّح: <b>' + candDetail(cand) + '</b><br><span style="color:' + (cand.lvl >= 2 ? '#0F6E56' : '#9a6a00') + ';font-weight:700">' + (CAND_LABEL[cand.lvl] || '') + '</span></div>' : '<div style="font-size:12.5px;margin-top:3px;color:#b0375e">لا مرشّح من نفس العائلة</div>');
      var act = h("div", { class: "row", style: "gap:6px;margin-top:6px" });
      if (cand) act.appendChild(btn("طابِق", "sm pri", function(){ if (applyMatch(u, cand)){ toast("طُوبِق على " + cand.s.name); row.remove(); } }));
      act.appendChild(btn("تجاهل", "sm", function(){ u._done = true; row.remove(); }));
      row.appendChild(act); wrap.appendChild(row);
    });
    body.appendChild(wrap);
    modal("مطابقة الأرقام (" + arNum(list.length) + ")", body, [
      { t: "✓ طابِق الكل (المؤكّدون فقط)", pri: true, fn: function(){ var n = 0; list.forEach(function(u){ if (u._done) return; var c = bestCandidate(u); if (c && c.lvl >= 2 && applyMatch(u, c)) n++; }); try { if (window.PHONEDIR && PHONEDIR.reset) PHONEDIR.reset(); } catch(e){} alert("طُوبِق " + arNum(n) + " رقماً على المرشّحين المؤكّدين (نفس الاسم/الهوية)."); drawAdmin(); } },
      { t: "إغلاق", fn: function(){ try { if (window.PHONEDIR && PHONEDIR.reset) PHONEDIR.reset(); } catch(e){} drawAdmin(); } }
    ]);
  }
  function importAux(){
    MTAX.importMap({
      title: "استيراد الأسماء والأرقام", pick: "اختر كشفاً فيه أرقام الطلاب و/أو أسماء المربّين", mapKey: "map_aux",
      fields: [
        { key: "sid", label: "رقم الطالب", re: /رقم الطالب|student ?id|^رقم$/ },
        { key: "nid", label: "رقم الهوية", re: /هوي|بطاقه|national|^id/ },
        { key: "name", label: "اسم الطالب", re: /اسم الطالب|^الاسم|student|^الطالب/ },
        { key: "phone1", label: "جوال الطالب 1", re: /جوال ?1|هاتف ?1|^جوال|^هاتف|موبايل|phone|ولي/ },
        { key: "phone2", label: "جوال 2", re: /جوال ?2|هاتف ?2/ },
        { key: "phone3", label: "جوال 3", re: /جوال ?3|هاتف ?3/ },
        { key: "murabbi", label: "اسم المربّي", re: /^مربي|مربي ال/ },
        { key: "grade", label: "الصف (للمربّي)", re: /^الصف/ },
        { key: "section", label: "الشعبة (للمربّي)", re: /الشعبه|section/ },
        { key: "mphone", label: "جوال المربّي", re: /جوال المربي|هاتف المربي|جوال المعلم/ }
      ],
      onDone: function(res){
        function nmKey(x){ return normAr(String(x == null ? "" : x)).replace(/\s+/g, " ").trim(); }
        var pr = [], nm = 0, seen = {};
        res.sheets.forEach(function(sh){ res.rowsOf(sh.rows).forEach(function(r){
          var phs = [r.phone1, r.phone2, r.phone3].map(function(x){ return String(x == null ? "" : x).replace(/\s/g, ""); }).filter(function(x){ return x && x.replace(/\D/g, "").length >= 6; });
          if (phs.length){ pr.push({ ids: [digits(r.sid), digits(r.nid)].filter(Boolean), nk: nmKey(r.name), name: clean(r.name) || "(بلا اسم)", toks: nameToks(r.name), phs: phs.join(" / "), matched: false }); }
          var mn = clean(r.murabbi);
          if (isMurabbiName(mn)){ var ck = secCanon(r.grade || r.section, r.section); if (ck.indexOf("?") < 0){ var sg2 = "m:" + ck; if (!seen[sg2]){ seen[sg2] = 1; if (MURABBI[ck] !== mn){ MURABBI[ck] = mn; } if (r.mphone) MURABBI_PH[ck] = String(r.mphone).replace(/\s/g, ""); nm++; } } }
        }); });
        /* مطابقة على طلاب الكشف الرسمي أنفسهم (بأي معرّف أو بالاسم) لضمان الظهور */
        var np = 0, unmatched = 0;
        if (MASTER && MASTER.sections){ MASTER.sections.forEach(function(sec){ fullStuds(sec).forEach(function(s){
          var sd = digits(s.sid), snk = nmKey(s.name), stoks = nameToks(s.name), sfam = famUnit(stoks), hit = null;
          /* 1) مطابقة بالمعرّف أو الاسم الكامل المطابق */
          for (var i = 0; i < pr.length; i++){ var x = pr[i]; if ((sd && x.ids.indexOf(sd) > -1) || (snk && x.nk && x.nk === snk)){ hit = x; break; } }
          /* 2) الاعتماد الأساسي على الاسم: نفس العائلة + (الاسم المختصر داخل الكامل ولو كان مركّباً، أو تشارك كلمتين فأكثر) — دون اشتراط تطابق أول كلمة لمراعاة الأسماء المركّبة */
          if (!hit && stoks.length >= 2){ var sMean = meaningfulToks(stoks);
            for (var j = 0; j < pr.length; j++){ var y = pr[j]; var yt = y.toks || []; if (yt.length < 2 || !famEq(famUnit(yt), sfam)) continue;
              var bothFirst = yt[0] && stoks[0];
              if (bothFirst && !tokEq(yt[0], stoks[0])) continue;          /* اسمان أوّلان مختلفان (أخوان) ← ليس نفسه */
              if (bothFirst && tokEq(yt[0], stoks[0])){ hit = y; break; }   /* نفس الاسم الأول + نفس العائلة */
              if (tokEq(yt[1], stoks[1]) || isSubseq(yt, stoks) || isSubseq(stoks, yt) || sharedCount(sMean, meaningfulToks(yt)) >= 2){ hit = y; break; }
            } }
          if (hit){ try { MTAX.setFix(s.sid, s.name, hit.phs); np++; hit.matched = true; } catch(e){} }
        }); }); }
        UNMATCHED = pr.filter(function(p){ return !p.matched && (p.toks || []).length; });
        unmatched = UNMATCHED.length;
        try { saveMurabbi(); saveMurabbiPh(); } catch(e){}
        try { if (window.PHONEDIR && PHONEDIR.reset) PHONEDIR.reset(); } catch(e){}
        if (!pr.length && !nm){ alert("لم أجد أرقاماً أو أسماء مربّين. في شاشة الربط اختر عمود «جوال الطالب» يدوياً."); return; }
        var msg = h("div", null, '<p style="line-height:1.9">تمّ الدمج:<br>• طابقتُ أرقام <b>' + arNum(np) + '</b> طالب على كشفك الرسمي.' + (unmatched > 0 ? '<br>• <b>' + arNum(unmatched) + '</b> رقم بلا مطابقة (هوية/اسم مختلف).' : '') + '<br>• <b>' + arNum(nm) + '</b> مربّي.<br><span class="mut">محفوظة دائماً وغير محتسبة اختباراً.</span></p>');
        var acts = [{ t: "حسناً", pri: true, fn: function(){ drawAdmin(); } }];
        var noPh = studentsWithoutPhone().length;
        if (noPh > 0) acts.unshift({ t: "📵 طلاب بلا أرقام (" + arNum(noPh) + ")", fn: function(){ noPhoneList(); } });
        if (unmatched > 0) acts.unshift({ t: "🔎 طابِق غير المطابقين (" + arNum(unmatched) + ")", fn: function(){ matchUnmatchedScreen(); } });
        modal("نتيجة الاستيراد", msg, acts);
        return;
      }
    });
  }
  function murabbiOf(sec){ return MURABBI[ckOf(sec)] || MURABBI[sec.secKey] || ""; }
  /* قراءة جدول مع تحديد صف العناوين الحقيقي (يتجاوز ترويسة العنوان/التاريخ) */
  function tableFind(rows, mustHaveRe){
    var hi = -1;
    for (var i = 0; i < Math.min(rows.length, 15); i++){ if (rows[i] && rows[i].some(function(c){ return mustHaveRe.test(normAr(c || "")); })){ hi = i; break; } }
    if (hi < 0) return tableFromRows(rows);
    var head = rows[hi] || [], cols = [];
    for (var c = 0; c < head.length; c++){ var nm = clean(head[c]) || ("عمود" + (c + 1)); while (cols.indexOf(nm) > -1) nm += "*"; cols.push(nm); }
    var data = rows.slice(hi + 1).map(function(r){ var o = {}; cols.forEach(function(cc, j){ o[cc] = r[j] == null ? "" : String(r[j]); }); return o; });
    return { cols: cols, rows: data };
  }
  /* ---------- جمع أسماء المربّين بذكاء من أي جدول ---------- */
  function isMurabbiName(name){ return name && !/#n\/a/i.test(name) && name.length >= 3 && !/^\d/.test(name) && !/^0/.test(name); }
  function murabbiFromTable(cols, rows, into){
    /* أي عمود يحوي «مربي» وليس «ملاحظات»، وأي عمود شعبة/صف للمطابقة */
    var cM = cols.filter(function(c){ var nc = normAr(c); return /مربي/.test(nc) && !/ملاحظ/.test(nc); })[0];
    if (!cM) return false;
    var cSec = findCol(cols, /الشعبه|section/) || findCol(cols, /^الصف|الصف$/);
    var cGrade = findCol(cols, /^الصف/);
    if (!cSec) return false;
    rows.forEach(function(r){ var name = clean(r[cM]); if (!isMurabbiName(name)) return; var ck = secCanon(cGrade ? r[cGrade] : r[cSec], r[cSec]); if (ck.indexOf("?") > -1) return; into[ck] = name; });
    return true; /* وُجد عمود مربّي */
  }
  function scanClassesMurabbi(into){ var any = false; (typeof CLASSES !== "undefined" ? CLASSES : []).forEach(function(cl){ if (cl && cl.cols && cl.rows && murabbiFromTable(cl.cols, cl.rows, into)) any = true; }); return any; }
  /* تحديث تلقائي من كل الكشوف الموجودة */
  function autoMurabbi(){ var into = {}; scanClassesMurabbi(into); var n = 0; Object.keys(into).forEach(function(ck){ if (into[ck] && MURABBI[ck] !== into[ck]){ MURABBI[ck] = into[ck]; } if (into[ck]) n++; }); if (n) saveMurabbi(); return n; }
  /* استيراد ملف فيه أسماء المربّين عبر الطبقة الموحّدة (اختيار العمود يدوياً متاح) */
  function importMurabbi(cb){
    MTAX.importMap({
      title: "استيراد أسماء المربّين", pick: "اختر أي كشف فيه أسماء المربّين", mapKey: "map_murabbi",
      fields: [
        { key: "murabbi", label: "اسم المربّي", req: true, re: /^مربي|مربي الشعبه|مربي الفصل/ },
        { key: "section", label: "الشعبة", req: true, re: /الشعبه|^الصف|section/ },
        { key: "grade", label: "الصف", re: /^الصف/ }
      ],
      onDone: function(res){
        var into = {};
        res.sheets.forEach(function(sh){ res.rowsOf(sh.rows).forEach(function(r){ var name = clean(r.murabbi); if (!isMurabbiName(name)) return; var ck = secCanon(r.grade || r.section, r.section); if (ck.indexOf("?") > -1) return; into[ck] = name; }); });
        scanClassesMurabbi(into);
        var n = 0; Object.keys(into).forEach(function(ck){ if (into[ck]){ MURABBI[ck] = into[ck]; n++; } });
        if (!n){ alert("لم أجد أسماء مربّين قابلة للمطابقة. تأكد من ربط عمودَي «اسم المربّي» و«الشعبة»."); return; }
        saveMurabbi(); toast("طابقتُ أسماء " + arNum(n) + " مربٍّ"); if (cb) cb();
      }
    });
  }

  /* ---------- كل الطلاب مسطّحين (للفرز) ---------- */
  function allStudents(){
    var out = [];
    MASTER.sections.forEach(function(sec){ sec.students.forEach(function(s){ out.push({ name: s.name, sid: s.sid, phones: s.phones, status: s.status, statusText: s.statusText, note: s.note, active: s.active, grade: sec.grade, section: sec.section, secKey: sec.secKey, murabbi: murabbiOf(sec) }); }); });
    return out;
  }
  var STAT_AR = { all: "أتمّ الجميع", some: "أتمّ البعض", none: "لم يحاول" };

  /* =========================================================================
     شاشة المدير (بوابة PIN)
     ========================================================================= */
  var adminUnlocked = false;
  SCREENS.admin = function(){
    var pin = PREF.get("adminPin", "");
    if (pin && !adminUnlocked){ askPin(pin); return; }
    drawAdmin();
  };
  function askPin(pin){
    $("ttl").textContent = "قسم المدير";
    var m = $("main"); m.innerHTML = "";
    var c = h("div", { class: "card" }, '<h2>الدخول محمي</h2><p class="mut">أدخل رمز المدير.</p>');
    var inp = h("input", { type: "password", inputmode: "numeric", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:10px;font-size:18px;text-align:center" });
    c.appendChild(inp);
    c.appendChild(btn("دخول", "pri wide", function(){ if (inp.value === pin){ adminUnlocked = true; drawAdmin(); } else toast("رمز خاطئ"); }));
    m.appendChild(c);
  }
  /* الدمج التلقائي أُلغي نهائياً — الكشف الرسمي مرجع لا يُحذف منه أي طالب */
  function autoDedupe(){ }
  function drawAdmin(){
    autoDedupe();
    $("ttl").textContent = "تقارير المدير";
    var m = $("main"); m.innerHTML = "";

    var imp = h("div", { class: "card" }, '<h2>استيراد الكشوف الرسمية</h2><p class="mut">تقرير «حالة التقييم» من الموديل الرسمي (عمودٌ لكل اختبار). يُحسب بنفس قاعدة الوكالة، ويبقى على جهازك. يُكتشف الشهر تلقائياً.</p>');
    catCard(imp, "#0F6E56", "#E3F4EE", CIC.chart, "استيراد متعدد للكشوف الرسمية", "كشوف الحالة/الاختبارات — تُحتسب أشهراً", importOfficialMulti);
    catCard(imp, "#8A4B12", "#F3E6D6", CIC.check, "استيراد الأسماء والأرقام", "مربّون + هواتف · يُحفظ ولا يُحتسب اختباراً", importAux);
    m.appendChild(imp);

    if (!MASTER){
      var info = h("div", { class: "card" }, '<p class="mut">بعد الاستيراد ستظهر هنا: تقرير المدرسة، الفرز، تقارير المعلمين، وشهادات الشكر.</p>');
      m.appendChild(info);
      cfgCard(m); return;
    }

    try { var mig = false; MASTER.sections.forEach(function(sec){ if (!sec.canonKey){ sec.canonKey = secCanon(sec.grade, sec.section); mig = true; } }); if (mig) saveMaster(); } catch(e){}
    try { sortSections(); } catch(e){}
    try { applyMonth(); } catch(e){}
    try { autoMurabbi(); } catch(e){}

    /* اختيار الشهر عند تعدّد الشهور */
    if (MASTER.months && MASTER.months.length >= 1){
      var ms = monthsOf(), am = activeMonth();
      var mc = h("div", { class: "card" }, '<h2>الاختبار المعروض</h2><p class="mut" style="margin:-4px 0 9px">اضغط مطوّلاً على أي اختبار لإعادة تسميته أو حذفه.</p>');
      var mrow = h("div", { class: "row", style: "flex-wrap:wrap" });
      ms.forEach(function(mm){ var b = h("button", { class: "chip" + (mm === am ? " on" : "") }, monLabel(mm)); b.onclick = function(){ AM_SEL = mm; applyMonth(); drawAdmin(); }; longPress(b, function(){ monthMenu(mm); }); mrow.appendChild(b); });
      mc.appendChild(mrow);
      m.appendChild(mc);
    }

    var tot = schoolTotals();
    var sum = h("div", { class: "card" }, '<h2>' + esc(schoolName() || "المدرسة") + '</h2><p class="mut">' + arNum(tot.sections) + ' شعبة • ' + arNum(tot.total) + ' طالب • آخر استيراد ' + esc(new Date(MASTER.at).toLocaleDateString("ar")) + '</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      pill("نسبة الإكمال", arNum(tot.comp) + "%", "#E1F5EE") + pill("نسبة المحاولة", arNum(tot.att) + "%", "#E6F1FB") +
      pill("أتمّوا الجميع", arNum(tot.all), "#eef") + pill("لم يحاولوا", arNum(tot.none), "#FBEAF0") + '</div>');
    m.appendChild(sum);

    var rep = h("div", { class: "card" }, '<h2>التقارير</h2>');
    catCard(rep, "#1F3A63", "#E7ECF5", CIC.image, "تقرير نسب المعلمين", "ترتيب الشعب — جدول فاخر", schoolReportDialog);
    catCard(rep, "#0F6E56", "#E3F4EE", CIC.check, "تقارير المعلمين", "تقرير لكل مربٍّ + إرسال على واتسه", teacherReports);
    catCard(rep, "#C9A24A", "#F7EFD9", CIC.chart, "كشف حالة التقدم", "شبكة أنيقة · ٥ تنسيقات", function(){ unifiedExport({ baseName: "حالة_التقدم", title: "حالة تقدّم الطلاب", phones: false, bodies: function(t){ return progressGridBodies(t); }, excel: function(){ progressExport(); } }); });
    catCard(rep, "#534AB7", "#EDEBFA", CIC.half, "لوحة المؤشّرات", "نِسب ورسوم", dashboard);
    catCard(rep, "#b0375e", "#FBE9EF", CIC.cap, "شهادات شكر المربّين", "للمربّين المتميّزين", thanksCerts);
    catCard(rep, "#1F3A63", "#E7ECF5", CIC.image, "التقرير الشامل", "كل الأوراق في ملف", comprehensiveReport);
    m.appendChild(rep);

    if (MASTER.exact){
      var ex = h("div", { class: "card" }, '<h2>التحليل الدقيق</h2>');
      catCard(ex, "#0F6E56", "#E3F4EE", CIC.chart, "تحليل لكل مادة", "المنجز والمتبقّي لكل مادة", subjectReport);
      catCard(ex, "#C9A24A", "#F7EFD9", CIC.half, "على بُعد اختبار واحد", "القريبون من الإكمال", almostDone);
      catCard(ex, "#1F3A63", "#E7ECF5", CIC.image, "حاسبة «ماذا لو»", "تقدير أثر إكمال طلاب", whatIf);
      catCard(ex, "#0b5a43", "#D9F0E6", CIC.checkd, "كشف «أتمّوا بعض»", "مع المواد الناقصة", partialReport);
      m.appendChild(ex);
    }

    var fil = h("div", { class: "card" }, '<h2>الفرز والقوائم</h2>');
    catCard(fil, "#0F6E56", "#E3F4EE", CIC.check, "تجهيز كشف مخصّص", "اختر الأعمدة (الاسم/الهاتف/الهوية…)", flexFilter);
    catCard(fil, "#1F3A63", "#E7ECF5", CIC.chart, "فرز جاهز", "قوائم سريعة", presetFilters);
    if (SNAPS.length > 1) catCard(fil, "#534AB7", "#EDEBFA", CIC.half, "مقارنة وتطوّر", "مقارنة زمنية بين الاستيرادات", timeCompare);
    m.appendChild(fil);

    var tools = h("div", { class: "card" }, '<h2>أدوات</h2>');
    tools.appendChild(btn("🧹 البيانات والتصفير (إزالة التكرار / تصفير)", "pri wide", dataToolsMenu));
    var t1 = h("div", { class: "row" });
    t1.appendChild(btn("مربّو الشعب", "", murabbiEditor));
    t1.appendChild(btn("المعلمون والشعب", "", teachersEditor));
    tools.appendChild(t1);
    var t2 = h("div", { class: "row" });
    t2.appendChild(btn("نسخة احتياطية", "", backup));
    t2.appendChild(btn("استعادة", "", restore));
    tools.appendChild(t2);
    m.appendChild(tools);
    cfgCard(m);
  }
  function pill(lbl, val, col){ return '<div style="flex:1;min-width:84px;background:' + col + ';border-radius:14px;padding:10px;text-align:center"><div style="font-size:21px;font-weight:800">' + val + '</div><div class="mut" style="font-size:12px">' + lbl + '</div></div>'; }
  function cfgCard(m){
    var c = h("div", { class: "card" }, '<h2>الإعدادات</h2>');
    c.appendChild(btn("اسم المدرسة والمدير والهدف والرمز", "", adminSettings));
    m.appendChild(c);
  }

  /* =========================================================================
     تقرير المدرسة
     ========================================================================= */
  var REP_COLS = ["م", "الشعبة", "مربي الشعبة", "أتمّوا الجميع", "أتمّوا البعض", "لم يحاولوا", "عدد الطلاب", "نسبة المحاولة", "نسبة الإكمال"];
  function schoolRows(){
    var arr = MASTER.sections.map(function(sec){ var st = stats(sec); return { sec: sec, st: st }; });
    arr.sort(function(a, b){ return b.st.comp - a.st.comp; });
    var rows = arr.map(function(o, i){ var st = o.st; return {
      "م": arNum(i + 1), "الشعبة": o.sec.label, "مربي الشعبة": murabbiOf(o.sec) || "—",
      "أتمّوا الجميع": arNum(st.all), "أتمّوا البعض": arNum(st.some), "لم يحاولوا": arNum(st.none),
      "عدد الطلاب": arNum(st.total), "نسبة المحاولة": arNum(st.att) + "%", "نسبة الإكمال": arNum(st.comp) + "%",
      __lvl: levelOf(st.comp).key, __comp: st.comp
    }; });
    return rows;
  }
  function schoolReportDialog(){
    unifiedExport({ baseName: "تقرير_نسب_المعلمين", title: "تقرير نسب المعلمين", phones: false,
      bodies: function(t){ return rankingBodies(t); },
      excel: function(){ makeSchoolReport("xlsx", PREF.get("repTheme2", "royal")); } });
  }
  function makeSchoolReport(fmt, theme){
    var rows = schoolRows(), tot = schoolTotals();
    if (fmt === "xlsx" || fmt === "pdf"){
      var legend = LEVELS.map(function(l){ return [l.key, l.t]; });
      var xrows = rows.concat([{ "م": "", "الشعبة": "المدرسة", "مربي الشعبة": "", "أتمّوا الجميع": arNum(tot.all), "أتمّوا البعض": arNum(tot.some), "لم يحاولوا": arNum(tot.none), "عدد الطلاب": arNum(tot.total), "نسبة المحاولة": arNum(tot.att) + "%", "نسبة الإكمال": arNum(tot.comp) + "%", __lvl: "" }]);
      exportTable(fmt, "ترتيب الشعب حسب نسبة الإكمال", schoolName() + " • " + new Date().toLocaleDateString("ar"), REP_COLS, xrows, function(r){ return r.__lvl; }, legend);
      return;
    }
    var S2 = ACHIEVE_THEMES[theme] || ACHIEVE_THEMES["بنفسجي"];
    var head = '<div style="background:' + S2.pri + ';color:#fff;border-radius:16px;padding:16px;text-align:center;margin-bottom:14px"><div style="font-size:24px;font-weight:800">ترتيب الشعب حسب نسبة الإكمال</div><div style="font-size:15px;opacity:.9;margin-top:4px">' + esc(schoolName() || "المدرسة") + ' • ' + esc(new Date().toLocaleDateString("ar")) + '</div><div style="font-size:14px;opacity:.85;margin-top:3px">العدد: ' + arNum(tot.total) + ' طالباً في ' + arNum(tot.sections) + ' شعبة</div></div>';
    function cell(v, b){ return '<td style="border:1px solid #d9d9e3;padding:7px 6px;text-align:center;font-size:14px' + (b ? ';font-weight:800' : '') + '">' + esc(v) + '</td>'; }
    function bar(pct, color){ return '<div style="display:flex;align-items:center;gap:5px;justify-content:center"><div style="flex:1;max-width:60px;height:8px;background:#fff;border-radius:5px;overflow:hidden"><div style="width:' + pct + '%;height:100%;background:' + color + '"></div></div><b>' + arNum(pct) + '%</b></div>'; }
    var thead = '<tr style="background:' + S2.ink + ';color:#fff">' + REP_COLS.map(function(c){ return '<th style="padding:9px 6px;font-size:13px">' + c + '</th>'; }).join("") + '</tr>';
    var tbody = rows.map(function(r){ var lv = levelOf(r.__comp); return '<tr style="background:' + lv.bg + '">' + cell(r["م"]) + cell(r["الشعبة"], true) + cell(r["مربي الشعبة"]) + cell(r["أتمّوا الجميع"]) + cell(r["أتمّوا البعض"]) + cell(r["لم يحاولوا"]) + cell(r["عدد الطلاب"]) + cell(r["نسبة المحاولة"]) + '<td style="border:1px solid #d9d9e3;padding:7px 6px;text-align:center">' + bar(r.__comp, lv.bar) + '</td></tr>'; }).join("");
    var trow = '<tr style="background:' + S2.ink + ';color:#fff;font-weight:800">' + cell("") + cell("المدرسة", true) + cell("") + cell(arNum(tot.all)) + cell(arNum(tot.some)) + cell(arNum(tot.none)) + cell(arNum(tot.total)) + cell(arNum(tot.att) + "%") + cell(arNum(tot.comp) + "%") + '</tr>';
    var legend = '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:12px;font-size:12px">' + LEVELS.map(function(l){ return '<span style="background:' + l.bg + ';padding:3px 8px;border-radius:6px">' + l.t + '</span>'; }).join("") + '</div>';
    var html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '</head><body style="margin:0"><div dir="rtl" style="font-family:Tahoma,Arial;background:' + S2.soft + ';padding:22px;box-sizing:border-box;width:100%">' + head + '<table style="width:100%;border-collapse:collapse;background:#fff;border-radius:10px;overflow:hidden">' + thead + tbody + trow + '</table>' + legend + '</div></body></html>';
    if (!htmlImage(html, "تقرير_المدرسة.png", "تقرير المدرسة", 1600)) toast("التصدير يعمل داخل التطبيق");
  }

  /* =========================================================================
     لوحة المؤشّرات
     ========================================================================= */
  function dashboardBody(t){
    var tot = schoolTotals(), rows = schoolRows();
    var best = rows[0], worst = rows[rows.length - 1];
    var byGrade = {};
    MASTER.sections.forEach(function(sec){ var st = stats(sec), g = sec.grade; var e = byGrade[g] || (byGrade[g] = { all: 0, some: 0, none: 0, total: 0 }); e.all += st.all; e.some += st.some; e.none += st.none; e.total += st.total; });
    function dcard(lbl, val, sub){ return '<div style="flex:1;min-width:150px;background:#fff;border-radius:14px;padding:16px;text-align:center;border:1px solid #eef1f5;box-shadow:0 2px 8px rgba(0,0,0,.04)"><div style="font-size:30px;font-weight:900;color:' + t.h1 + '">' + val + '</div><div style="font-size:13px;color:#55616d;margin-top:3px">' + lbl + '</div>' + (sub ? '<div style="font-size:12px;color:' + t.gold + ';font-weight:700;margin-top:3px">' + esc(sub) + '</div>' : '') + '</div>'; }
    function bar(label, pct){ return '<div style="display:flex;align-items:center;gap:10px;margin:7px 0"><div style="width:100px;font-size:13px;font-weight:600;color:#17202a">' + esc(label) + '</div><div style="flex:1;height:16px;background:#eef1f5;border-radius:8px;overflow:hidden"><div style="width:' + pct + '%;height:100%;background:linear-gradient(90deg,' + t.h2 + ',' + t.h1 + ')"></div></div><b style="font-size:13px;color:' + t.h1 + ';width:42px;text-align:left">' + arNum(pct) + '%</b></div>'; }
    var gradeHtml = Object.keys(byGrade).map(function(g){ var e = byGrade[g], comp = e.total ? Math.round((e.all + 0.5 * e.some) / e.total * 100) : 0; return bar(g, comp); }).join("");
    var secComp = MASTER.sections.map(function(sec){ return { label: sec.label, comp: stats(sec).comp }; }).sort(function(a, b){ return b.comp - a.comp; });
    var secHtml = secComp.map(function(x){ return bar(x.label, x.comp); }).join("");
    var panel = function(title, inner){ return '<div style="background:#fff;border-radius:14px;padding:16px;margin-top:14px;border:1px solid #eef1f5"><div style="font-weight:800;color:' + t.h1 + ';margin-bottom:8px;border-right:4px solid ' + t.gold + ';padding-right:10px">' + title + '</div>' + inner + '</div>'; };
    return pageHead(t, "لوحة مؤشّرات المدرسة", 1, 1) +
      '<div style="padding:18px 26px;background:' + t.soft + '">' +
      '<div style="display:flex;gap:12px;flex-wrap:wrap">' + dcard("نسبة الإكمال", arNum(tot.comp) + "%") + dcard("نسبة المحاولة", arNum(tot.att) + "%") + dcard("لم يحاولوا", arNum(tot.none)) + '</div>' +
      '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:12px">' + dcard("أعلى شعبة", best["الشعبة"], best["نسبة الإكمال"]) + dcard("أدنى شعبة", worst["الشعبة"], worst["نسبة الإكمال"]) + dcard("عدد الشعب", arNum(tot.sections)) + '</div>' +
      panel("نسبة الإكمال حسب الصف", gradeHtml) +
      panel("ترتيب الشعب", secHtml) +
      '</div>' + repFoot(t, "");
  }
  function dashboard(){
    unifiedExport({ baseName: "لوحة_المؤشرات", title: "لوحة مؤشّرات المدرسة", phones: false, bodies: function(t){ return [dashboardBody(t)]; } });
  }

  /* =========================================================================
     رسم بياني لنسبة الإكمال لكل شعبة
     ========================================================================= */
  function chartView(){
    var rows = schoolRows();
    var S2 = ACHIEVE_THEMES[PREF.get("repTheme", "بنفسجي")] || ACHIEVE_THEMES["بنفسجي"];
    var bars = rows.map(function(r){ var lv = levelOf(r.__comp); return '<div style="display:flex;align-items:center;gap:8px;margin:4px 0"><div style="width:110px;font-size:12.5px;text-align:left;white-space:nowrap;overflow:hidden">' + esc(r["الشعبة"]) + '</div><div style="flex:1;height:18px;background:#eee;border-radius:9px;overflow:hidden"><div style="width:' + r.__comp + '%;height:100%;background:' + lv.bar + '"></div></div><b style="width:40px;font-size:13px">' + arNum(r.__comp) + '%</b></div>'; }).join("");
    var html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '</head><body style="margin:0"><div dir="rtl" style="font-family:Tahoma,Arial;background:' + S2.soft + ';padding:22px;box-sizing:border-box;width:100%">' +
      '<div style="background:' + S2.pri + ';color:#fff;border-radius:16px;padding:14px;text-align:center;margin-bottom:12px"><div style="font-size:21px;font-weight:800">نسبة الإكمال لكل شعبة</div></div>' +
      '<div style="background:#fff;border-radius:14px;padding:14px">' + bars + '</div></div></body></html>';
    if (!htmlImage(html, "رسم_الشعب.png", "الرسم البياني", 1200)) toast("يعمل داخل التطبيق");
  }

  /* =========================================================================
     الفرز الجاهز
     ========================================================================= */
  function presetFilters(){
    var body = h("div", null);
    function add(lbl, fn){ body.appendChild(btn(lbl, "wide", fn)); }
    add("لم يحاولوا — كل المدرسة", function(){ studentList("لم يحاولوا (المدرسة)", allStudents().filter(function(s){ return s.status === "none"; })); });
    add("أتمّوا البعض — كل المدرسة", function(){ studentList("أتمّوا البعض (المدرسة)", allStudents().filter(function(s){ return s.status === "some"; })); });
    add("أتمّوا الجميع — كل المدرسة", function(){ studentList("أتمّوا الجميع (المدرسة)", allStudents().filter(function(s){ return s.status === "all"; })); });
    add("حسب شعبة محدّدة", sectionPick);
    add("حسب صف", gradePick);
    add("شعب تحت الهدف (" + arNum(target()) + "%)", function(){ var bad = MASTER.sections.filter(function(sec){ return stats(sec).comp < target(); }); if (!bad.length){ toast("كل الشعب فوق الهدف"); return; } sectionsSummary("شعب تحت الهدف", bad); });
    add("ليسوا في مجموعة الواتساب", function(){ studentList("ليسوا في المجموعة", allStudents().filter(function(s){ return s.active && /لا|غير|no/i.test(normAr(s.active)); })); });
    modal("فرز جاهز", body, [{ t: "إغلاق" }]);
  }
  function sectionPick(){
    var body = h("div", null, '<p class="mut">اختر شعبة.</p>');
    MASTER.sections.forEach(function(sec){ var st = stats(sec); body.appendChild(btn(sec.label + " — إكمال " + arNum(st.comp) + "%", "wide", function(){ sectionDrill(sec); })); });
    modal("الشعب", body, [{ t: "إغلاق" }]);
  }
  function gradePick(){
    var grades = {}; MASTER.sections.forEach(function(s){ grades[s.grade] = 1; });
    var body = h("div", null);
    Object.keys(grades).forEach(function(g){ body.appendChild(btn(g, "wide", function(){ var list = allStudents().filter(function(s){ return s.grade === g; }); studentList(g, list); })); });
    modal("الصفوف", body, [{ t: "إغلاق" }]);
  }
  function sectionDrill(sec){
    var st = stats(sec);
    var body = h("div", null, '<div class="out">إكمال ' + arNum(st.comp) + '% • محاولة ' + arNum(st.att) + '% • الطلبة ' + arNum(st.total) + '</div>');
    body.appendChild(btn("لم يحاولوا (" + arNum(st.none) + ")", "wide", function(){ studentList(sec.label + " - لم يحاول", sec.students.filter(function(s){ return s.status === "none"; }).map(withSec(sec))); }));
    body.appendChild(btn("أتمّوا البعض (" + arNum(st.some) + ")", "wide", function(){ studentList(sec.label + " - البعض", sec.students.filter(function(s){ return s.status === "some"; }).map(withSec(sec))); }));
    body.appendChild(btn("أتمّوا الجميع (" + arNum(st.all) + ")", "wide", function(){ studentList(sec.label + " - الجميع", sec.students.filter(function(s){ return s.status === "all"; }).map(withSec(sec))); }));
    body.appendChild(btn("الكل", "wide", function(){ studentList(sec.label, sec.students.map(withSec(sec))); }));
    modal(sec.label, body, [{ t: "إغلاق" }]);
  }
  function withSec(sec){ return function(s){ return { name: s.name, sid: s.sid, phones: s.phones, status: s.status, statusText: s.statusText, note: s.note, active: s.active, grade: sec.grade, section: sec.section, secKey: sec.secKey, murabbi: murabbiOf(sec) }; }; }
  function sectionsSummary(title, secs){
    var rows = secs.map(function(sec, i){ var st = stats(sec); return { "م": arNum(i + 1), "الشعبة": sec.label, "مربي الشعبة": murabbiOf(sec) || "—", "نسبة الإكمال": arNum(st.comp) + "%", "لم يحاولوا": arNum(st.none), __lvl: levelOf(st.comp).key }; });
    var body = h("div", { class: "out", style: "max-height:50vh;overflow:auto" });
    body.innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:13px"><tr>' + ["م", "الشعبة", "مربي الشعبة", "نسبة الإكمال", "لم يحاولوا"].map(function(c){ return '<th style="border:1px solid #ddd;padding:5px;background:#3f3d9e;color:#fff">' + c + '</th>'; }).join("") + '</tr>' + rows.map(function(r){ return '<tr style="background:' + (ROWBG[r.__lvl] || "") + '">' + ["م", "الشعبة", "مربي الشعبة", "نسبة الإكمال", "لم يحاولوا"].map(function(c){ return '<td style="border:1px solid #ddd;padding:5px;text-align:center">' + esc(r[c]) + '</td>'; }).join("") + '</tr>'; }).join("") + '</table>';
    modal(title, body, [{ t: "تصدير Excel", pri: true, fn: function(){ exportTable("xlsx", title, "", ["م", "الشعبة", "مربي الشعبة", "نسبة الإكمال", "لم يحاولوا"], rows, function(r){ return r.__lvl; }); } }, { t: "إغلاق" }]);
  }

  /* =========================================================================
     قائمة طلاب: عرض + تصدير + إرسال
     ========================================================================= */
  var LIST_COLS = ["الصف", "الشعبة", "الاسم", "رقم الهوية", "جوال 1", "جوال 2", "جوال 3", "الحالة"];
  function fixOf(s){ try { return (window.MTAX && MTAX.getFix) ? MTAX.getFix(s.sid, s.name) : ""; } catch(e){ return ""; } }
  function phonesArr(s){ var fx = fixOf(s); if (fx) return fx.split(/[\/,،]+/).map(function(x){ return x.trim(); }).filter(Boolean); return s.phones || []; }
  function phonesStr(s){ var a = phonesArr(s); return a.join(" / "); }
  function rowOf(s){ var p = phonesArr(s); return { "الصف": s.grade, "الشعبة": s.section, "الاسم": s.name, "رقم الهوية": s.sid, "جوال 1": p[0] || "", "جوال 2": p[1] || "", "جوال 3": p[2] || "", "الحالة": STAT_AR[s.status] || s.statusText, __sk: s.grade + " " + s.section }; }
  function listRows(list){ return list.map(rowOf); }
  function secOrder(list){ var seen = {}, ord = []; list.forEach(function(s){ var k = s.grade + " " + s.section; if (!seen[k]){ seen[k] = 1; ord.push(k); } }); return ord; }
  function secColorFn(list){ var ord = secOrder(list), idx = {}; ord.forEach(function(k, i){ idx[k] = i % 2 ? "secB" : "secA"; }); return function(r){ return idx[r.__sk]; }; }
  function studentList(title, list){
    if (!list.length){ toast("لا يوجد طلاب"); return; }
    $("ttl").textContent = title;
    var m = $("main"); m.innerHTML = "";
    var secs = secOrder(list);
    var top = h("div", { class: "card" }, '<h2>' + esc(title) + ' (' + arNum(list.length) + ')</h2>' + (secs.length > 1 ? '<p class="mut">' + arNum(secs.length) + ' شعبة</p>' : ''));
    top.appendChild(btn("تصدير (Excel / صورة / PDF)", "pri wide", function(){ exportListDialog(title, list); }));
    top.appendChild(btn("إرسال واتساب جماعي", "wide", function(){ sendList(title, list); }));
    m.appendChild(top);
    /* عرض مجمّع حسب الشعبة مع عنوان ولون */
    var c = h("div", { class: "card" });
    var shown = 0, curSec = null;
    for (var i = 0; i < list.length && shown < 500; i++){ var s = list[i], sk = s.grade + " " + s.section;
      if (sk !== curSec){ curSec = sk; var idx = secs.indexOf(sk); c.appendChild(h("div", { style: "background:" + (idx % 2 ? "#eaf4ff" : "#edebff") + ";border-radius:10px;padding:6px 10px;margin:8px 0 4px;font-weight:800" }, esc(sk) + " (" + arNum(list.filter(function(x){ return (x.grade + " " + x.section) === sk; }).length) + ")")); }
      var ph = phonesStr(s);
      var it = h("div", { class: "list-item" }, '<div class="grow"><b>' + esc(s.name) + '</b><span class="mut">' + esc(STAT_AR[s.status] || "") + ' • ' + (ph ? '<span dir="ltr">' + esc(ph) + '</span>' : 'بلا رقم') + '</span></div>');
      (function(st){ var ed = h("button", { class: "btn sm" }, "✎ رقم"); ed.onclick = function(){ if (window.MTAX && MTAX.editPhone) MTAX.editPhone(st.sid, st.name, function(){ studentList(title, list); }); }; it.appendChild(ed); })(s);
      c.appendChild(it); shown++;
    }
    if (list.length > shown) c.appendChild(h("p", { class: "mut" }, "عُرض أول " + arNum(shown) + " (التصدير يشمل الكل)."));
    m.appendChild(c);
    var back = h("div", { class: "card" }); back.appendChild(btn("رجوع لقسم المدير", "wide", function(){ go("admin"); })); m.appendChild(back);
  }
  function exportListDialog(title, list){
    var fmt = "xlsx", org = "one";
    var body = h("div", null, '<p class="mut">الصيغة:</p>');
    var fr = h("div", { class: "row", style: "flex-wrap:wrap" });
    [["xlsx","Excel"],["image","صورة"],["pdf","PDF"]].forEach(function(k){ var b = h("button", { class: "chip" + (fmt === k[0] ? " on" : "") }, k[1]); b.onclick = function(){ fmt = k[0]; [].forEach.call(fr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); orgWrap.style.display = fmt === "xlsx" ? "block" : "none"; }; fr.appendChild(b); });
    body.appendChild(fr);
    var orgWrap = h("div", null); orgWrap.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "تنظيم Excel:"));
    var or = h("div", { class: "row", style: "flex-wrap:wrap" });
    [["one","ورقة واحدة"],["sec","ورقة لكل شعبة"],["grade","ورقة لكل صف"]].forEach(function(k){ var b = h("button", { class: "chip" + (org === k[0] ? " on" : "") }, k[1]); b.onclick = function(){ org = k[0]; [].forEach.call(or.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; or.appendChild(b); });
    orgWrap.appendChild(or); body.appendChild(orgWrap);
    modal("تصدير القائمة", body, [
      { t: "صدّر", pri: true, fn: function(){
        if (fmt === "image"){ exportTable("image", title, new Date().toLocaleDateString("ar"), LIST_COLS, listRows(list), secColorFn(list)); return; }
        if (fmt === "pdf"){ exportTable("pdf", title, "", LIST_COLS, listRows(list), secColorFn(list)); return; }
        if (org === "one"){ exportTable("xlsx", title, "", LIST_COLS, listRows(list), secColorFn(list)); return; }
        var groups = {}, order = [];
        list.forEach(function(s){ var k = org === "grade" ? s.grade : (s.grade + " " + s.section); if (!groups[k]){ groups[k] = []; order.push(k); } groups[k].push(s); });
        exportMultiSheet(title, order.map(function(k){ return { name: k, cols: LIST_COLS, rows: listRows(groups[k]) }; }));
      } },
      { t: "إلغاء" }
    ]);
  }
  function sendList(title, list){
    var dtpl = PREF.get("admMsgTpl", "السلام عليكم، بخصوص ابنكم {الاسم} في {الشعبة}: نرجو المتابعة. شكراً لتعاونكم.");
    var ta = h("textarea", { rows: 4, style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;font-family:inherit" }, dtpl);
    var body = h("div", null, '<p class="mut">متغيّرات: {الاسم} {الشعبة} {الصف} {الحالة}</p>');
    body.appendChild(ta);
    function sel(){ return list.map(function(s){ return { name: s.name, phone: phonesStr(s), id: s.sid, _text: ta.value.replace(/\{الاسم\}/g, s.name).replace(/\{الشعبة\}/g, s.grade + " " + s.section).replace(/\{الصف\}/g, s.grade).replace(/\{الحاله\}|\{الحالة\}/g, STAT_AR[s.status] || "") }; }); }
    modal("إرسال: " + title, body, [
      { t: "واتساب (تسلسلي)", pri: true, fn: function(){ PREF.set("admMsgTpl", ta.value); startSend(sel(), function(s){ return s._text; }, "wa"); } },
      { t: "SMS تسلسلي", fn: function(){ PREF.set("admMsgTpl", ta.value); startSend(sel(), function(s){ return s._text; }, "sms"); } },
      { t: "SMS تلقائي (جماعي)", fn: function(){ PREF.set("admMsgTpl", ta.value); startSend(sel(), function(s){ return s._text; }, "auto"); } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     فرز مرن مخصّص
     ========================================================================= */
  var FIELDS = [["grade","الصف"],["section","الشعبة"],["name","الاسم"],["sid","رقم الهوية"],["status","الحالة"],["active","مجموعة الواتساب"],["note","ملاحظات"],["murabbi","مربي الشعبة"],["phone","الهاتف"]];
  var OPS = [["eq","يساوي"],["contains","يحتوي"],["neq","لا يساوي"],["nonempty","غير فارغ"]];
  function fieldVal(s, f){ if (f === "status") return STAT_AR[s.status] || s.statusText; if (f === "phone") return s.phones.join(" "); return s[f] == null ? "" : String(s[f]); }
  function applyFilters(list, specs, logic){
    if (!specs.length) return list.slice();
    return list.filter(function(s){
      var res = specs.map(function(f){ var v = normAr(fieldVal(s, f.field)), val = normAr(f.value || ""); if (f.op === "nonempty") return !!v; if (f.op === "eq") return v === val; if (f.op === "neq") return v !== val; if (f.op === "contains") return v.indexOf(val) > -1; return true; });
      return logic === "or" ? res.some(Boolean) : res.every(Boolean);
    });
  }
  function flexFilter(){
    var specs = [{ field: "status", op: "eq", value: "لم يحاول" }], logic = "and";
    var body = h("div", null);
    var rowsWrap = h("div", null);
    function draw(){
      rowsWrap.innerHTML = "";
      specs.forEach(function(f, idx){
        var row = h("div", { class: "row", style: "gap:4px;margin-bottom:6px;flex-wrap:wrap" });
        var fs = h("select", { style: "flex:1;border:1px solid var(--line);border-radius:8px;padding:6px" }); FIELDS.forEach(function(x){ fs.appendChild(h("option", { value: x[0] }, x[1])); }); fs.value = f.field; fs.onchange = function(){ f.field = fs.value; };
        var os = h("select", { style: "border:1px solid var(--line);border-radius:8px;padding:6px" }); OPS.forEach(function(x){ os.appendChild(h("option", { value: x[0] }, x[1])); }); os.value = f.op; os.onchange = function(){ f.op = os.value; };
        var vi = h("input", { value: f.value || "", placeholder: "القيمة", style: "flex:1;min-width:80px;border:1px solid var(--line);border-radius:8px;padding:6px" }); vi.oninput = function(){ f.value = vi.value; };
        var del = h("button", { class: "btn sm" }, "×"); del.onclick = function(){ specs.splice(idx, 1); draw(); };
        row.appendChild(fs); row.appendChild(os); row.appendChild(vi); row.appendChild(del); rowsWrap.appendChild(row);
      });
    }
    draw(); body.appendChild(rowsWrap);
    var ctl = h("div", { class: "row" });
    ctl.appendChild(btn("+ شرط", "sm", function(){ specs.push({ field: "grade", op: "eq", value: "" }); draw(); }));
    var lg = h("select", { style: "border:1px solid var(--line);border-radius:8px;padding:6px" }); [["and","مطابقة الكل (و)"],["or","أيّ شرط (أو)"]].forEach(function(x){ lg.appendChild(h("option", { value: x[0] }, x[1])); }); lg.onchange = function(){ logic = lg.value; };
    ctl.appendChild(lg); body.appendChild(ctl);
    modal("فرز مرن", body, [
      { t: "عرض النتيجة", pri: true, fn: function(){ var res = applyFilters(allStudents(), specs, logic); if (!res.length){ toast("لا نتائج"); return false; } studentList("نتيجة الفرز", res); } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     تقارير المعلمين (لكل مربّي شعبة) — بدفعات
     ========================================================================= */
  function teacherReportInner(sec, S2){
    var st = stats(sec), rows = schoolRows(), rank = 0; for (var i=0;i<rows.length;i++){ if (rows[i]["الشعبة"] === sec.label){ rank = i + 1; break; } }
    function listBlock(ttl, arr, color){ if (!arr.length) return ''; return '<div style="margin-top:12px"><div style="font-weight:800;color:' + color + ';margin-bottom:5px">' + ttl + ' (' + arNum(arr.length) + ')</div>' + arr.map(function(s){ var ph = phoneStr(s); ph = ph === "—" ? "" : ph; var miss = (s.exStates || []).filter(function(e){ return e.state !== ST_DONE && e.state !== ST_NA; }).map(function(e){ return e.sub; }).join("، "); return '<div style="font-size:14px;padding:3px 0;border-bottom:1px solid #eee">' + esc(s.name) + (miss && s.status === "some" ? ' <span style="color:#9a6a00;font-size:12px">(' + esc(miss) + ')</span>' : '') + (ph ? ' <span dir="ltr" style="color:#555">' + esc(ph) + '</span>' : ' <span style="color:#b00">بلا رقم</span>') + '</div>'; }).join("") + '</div>'; }
    var none = sec.students.filter(function(s){ return s.status === "none"; });
    var some = sec.students.filter(function(s){ return s.status === "some"; });
    return '<div dir="rtl" style="font-family:Tahoma,Arial;background:' + S2.soft + ';padding:22px;box-sizing:border-box;width:100%">' +
      '<div style="background:' + S2.pri + ';color:#fff;border-radius:16px;padding:16px;text-align:center"><div style="font-size:22px;font-weight:800">تقرير متابعة الشعبة</div><div style="font-size:16px;margin-top:4px">' + esc(sec.label) + '</div><div style="font-size:14px;opacity:.9;margin-top:2px">مربّي الشعبة: ' + esc(murabbiOf(sec) || "—") + '</div>' + (MASTER.months && MASTER.months.length > 1 ? '<div style="font-size:13px;opacity:.85">' + esc(MONTH_LABEL[activeMonth()] || "") + '</div>' : '') + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<div style="flex:1;background:#fff;border-radius:12px;padding:10px;text-align:center"><b style="font-size:20px;color:' + S2.pri + '">' + arNum(st.comp) + '%</b><div style="font-size:12px">نسبة الإكمال</div></div>' +
      '<div style="flex:1;background:#fff;border-radius:12px;padding:10px;text-align:center"><b style="font-size:20px;color:' + S2.pri + '">' + arNum(st.att) + '%</b><div style="font-size:12px">نسبة المحاولة</div></div>' +
      '<div style="flex:1;background:#fff;border-radius:12px;padding:10px;text-align:center"><b style="font-size:20px;color:' + S2.pri + '">' + arNum(rank) + '</b><div style="font-size:12px">الترتيب بين الشعب</div></div>' +
      '</div>' +
      '<div style="background:#fff;border-radius:12px;padding:14px;margin-top:10px">' + listBlock("لم يحاولوا", none.map(withSec(sec)), "#b3261e") + listBlock("أتمّوا البعض", some.map(withSec(sec)), "#9a6a00") + '</div>' +
      '<div style="background:' + S2.ink + ';color:#fff;border-radius:12px;padding:10px;text-align:center;font-size:13px;margin-top:12px">' + esc(schoolName() || "إدارة المدرسة") + ' • ' + esc(new Date().toLocaleDateString("ar")) + '</div>' +
      '</div>';
  }
  function teacherReportHtml(sec, S2){ return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '</head><body style="margin:0">' + teacherReportInner(sec, S2) + '</body></html>'; }
  function teacherReportText(sec){
    var st = stats(sec), none = sec.students.filter(function(s){ return s.status === "none"; }), some = sec.students.filter(function(s){ return s.status === "some"; });
    var t = "تقرير متابعة " + sec.label + "\nمربّي الشعبة: " + (murabbiOf(sec) || "—") + "\nنسبة الإكمال: " + arNum(st.comp) + "% • المحاولة: " + arNum(st.att) + "%\n";
    if (some.length){ t += "\nأتمّوا بعض (" + arNum(some.length) + "):\n" + some.map(function(s){ var miss = (s.exStates || []).filter(function(e){ return e.state !== ST_DONE && e.state !== ST_NA; }).map(function(e){ return e.sub; }).join("، "); return "• " + s.name + " — ناقص: " + (miss || "—") + " — " + phoneStr(s); }).join("\n"); }
    if (none.length){ t += "\n\nلم يحاولوا (" + arNum(none.length) + "):\n" + none.map(function(s){ return "• " + s.name + " — " + phoneStr(s); }).join("\n"); }
    t += "\n\n" + (schoolName() || "إدارة المدرسة");
    return t;
  }
  function firstMurabbiPhone(sec){ return MURABBI_PH[ckOf(sec)] || ""; }

  /* ========== تقارير المعلّم: الفئات + الشهادات ========== */
  function teacherSubjects(){ var set = {}, arr = []; if (!MASTER) return arr;
    MASTER.sections.forEach(function(sec){ (sec.students || []).forEach(function(s){ (s.exStates || []).forEach(function(e){ if (e.sub && !set[e.sub]){ set[e.sub] = 1; arr.push(e.sub); } }); }); }); return arr; }
  function teacherSubject(){ var p = PREF.get("teacherSubject", ""); if (p) return p; var a = teacherSubjects(); return a.length === 1 ? a[0] : ""; }
  function missSubs(s){ return (s.exStates || []).filter(function(e){ return e.state !== ST_DONE && e.state !== ST_NA; }).map(function(e){ return e.sub; }); }
  function didSubject(s, sub){ return (s.exStates || []).some(function(e){ return e.sub === sub && e.state === ST_DONE; }); }
  function credFooter(sec){ return "مربّي الشعبة: " + (murabbiOf(sec) || "—"); }
  function catSub(sec){ var sj = teacherSubject(); return sec.label + (sj ? " · " + sj : ""); }
  function catExport(sec, title, arr, withMiss){
    if (!arr.length){ toast("لا طلاب في هذه الفئة"); return; }
    var cols = withMiss ? ["الاسم", "المواد الناقصة", "الجوال"] : ["الاسم", "الجوال"];
    var rows = arr.map(function(s){ var o = { "الاسم": s.name, "الجوال": phDispStr(s) }; if (withMiss) o["المواد الناقصة"] = missSubs(s).join("، ") || "—"; return o; });
    MTAX.reportExport({ title: title, sub: catSub(sec), fileBase: safeFile(title + "_" + sec.label), cols: cols, rows: rows, telCol: "الجوال", accent: "#0F6E56", footer: credFooter(sec) });
  }
  function progressReport(sec){
    var order = [["لم يحاولوا نهائياً", "none"], ["أتمّوا بعض المواد", "some"], ["أكملوا جميع المواد", "all"]], rows = [];
    order.forEach(function(g){ sec.students.filter(function(s){ return s.status === g[1]; }).forEach(function(s){
      rows.push({ "الفئة": g[0], "الاسم": s.name, "الحالة": g[0], "المواد الناقصة": (s.status === "some" ? (missSubs(s).join("، ") || "—") : (s.status === "none" ? "الكل" : "—")), "الجوال": phDispStr(s) }); }); });
    if (!rows.length){ toast("لا بيانات"); return; }
    var GC = { "لم يحاولوا نهائياً": ["#FBE9EF", "#b0375e", "#b0375e"], "أتمّوا بعض المواد": ["#F7EFD9", "#9a6a00", "#C9A24A"], "أكملوا جميع المواد": ["#E3F4EE", "#0F6E56", "#0F6E56"] };
    MTAX.reportExport({ title: "كشف حالة التقدم", sub: catSub(sec), fileBase: safeFile("كشف_التقدم_" + sec.label), cols: ["الفئة", "الاسم", "الحالة", "المواد الناقصة", "الجوال"], rows: rows, telCol: "الجوال", groupCol: "الفئة", groupColors: GC, accent: "#0F6E56", footer: credFooter(sec) });
  }
  MTAX.subjects = teacherSubjects;
  function certsFor(sec, kind){
    var S2 = ACHIEVE_THEMES[PREF.get("repTheme", "أخضر")] || ACHIEVE_THEMES["أخضر"];
    var stat = kind === "all" ? "all" : kind === "some" ? "some" : "none";
    var arr = sec.students.filter(function(s){ return s.status === stat; });
    if (!arr.length){ toast("لا طلاب في هذه الفئة"); return; }
    var sj = teacherSubject();
    var H = kind === "all" ? "شهادة تقدير" : kind === "some" ? "شهادة تشجيع" : "بطاقة تحفيز";
    var BADGE = kind === "none" ? "✦" : "🎓";
    MTAX.batchSizeDialog(function(bs){
      MTAX.batch({ list: arr, batch: bs, width: 1200, title: H,
        htmlOf: function(s){
          var body;
          if (kind === "all") body = 'تقديراً لإنجازه <b>جميع الاختبارات</b>' + (sj ? ' في مادة ' + esc(sj) : '') + ' بتفوّقٍ والتزام، سائلين له دوام التميّز والنجاح.';
          else if (kind === "some") body = 'تقديراً لإنجازه <b>عدداً من الاختبارات</b>، ونتطلّع إلى إكماله بقيّة المواد، فالخطوة الأولى بداية التميّز.' + (missSubs(s).length ? '<div style="margin-top:12px;background:' + S2.soft + ';border-radius:12px;padding:8px 16px;font-size:15px;display:inline-block"><b>المواد المتبقّية:</b> ' + esc(missSubs(s).join("، ")) + '</div>' : '');
          else body = '<b>نحن بانتظارك طالبنا النجيب…</b><br>ما زالت الفرصة متاحة، ومقعدك محفوظٌ بيننا، ونحن على ثقة بقدرتك على التميّز. نتطلّع لرؤية اسمك بين المتألّقين.';
          return MTAX.certHtml({ S2: S2, badge: BADGE, heading: H, sub: kind === "none" ? "إلى طالبنا العزيز" : "تُمنح للطالب", name: s.name, body: body, sign: murabbiOf(sec) || "—", signRole: "مربّي الشعبة", date: new Date().toLocaleDateString("ar") });
        },
        nameOf: function(s){ return safeFile(H + "_" + s.name) + ".png"; }, shareTitleOf: function(s){ return H + " — " + s.name; } });
    });
  }
  var CIC = {
    chart: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#0F6E56"><rect x="3" y="10" width="4" height="10" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><rect x="17" y="13" width="4" height="7" rx="1"/></svg>',
    check: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#0F6E56"><path d="M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.5-1.5z"/></svg>',
    checkd: '<svg width="24" height="22" viewBox="0 0 26 24" fill="#0b5a43"><path d="M7 15.2l-3-3L2.5 13.7l4.5 4.5 9-9-1.5-1.5z"/><path d="M13.5 15.2l-1.4-1.4 1.5-1.5 1.4 1.4 6.5-6.5L23 8.7z"/></svg>',
    half: '<svg width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="#C9A24A" stroke-width="2.4"/><path d="M12 3a9 9 0 0 1 0 18z" fill="#C9A24A"/></svg>',
    warn: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#b0375e"><path d="M12 2L1 21h22z"/><rect x="11" y="9" width="2" height="6" fill="#fff"/><rect x="11" y="16.5" width="2" height="2" fill="#fff"/></svg>',
    cap: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#9c7a1e"><path d="M12 3L1 9l11 5 9-4.09V17h2V8z"/><path d="M5 13v3l7 3 7-3v-3l-7 3z"/></svg>',
    star: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#0F6E56"><path d="M12 2l2.9 6.9L22 9.3l-5.5 4.6L18.2 22 12 18l-6.2 4 1.7-8.1L2 9.3l7.1-.4z"/></svg>',
    starG: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#C9A24A"><path d="M12 2l2.9 6.9L22 9.3l-5.5 4.6L18.2 22 12 18l-6.2 4 1.7-8.1L2 9.3l7.1-.4z"/></svg>',
    image: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#1F3A63"><path d="M4 5h16v14H4zm2 2v7l4-4 3 3 3-3 2 2V7z"/><circle cx="9" cy="10" r="1.6"/></svg>'
  };
  function catCard(host, color, bg, icon, title, sub, fn){
    var ic = h("span", { style: "width:42px;height:42px;border-radius:12px;background:" + bg + ";display:flex;align-items:center;justify-content:center;flex-shrink:0" }); ic.innerHTML = icon;
    var tx = h("span", { style: "flex:1;min-width:0" }); tx.appendChild(h("b", { style: "display:block;font-size:14.5px;color:var(--ink,#1b2733)" }, title)); if (sub) tx.appendChild(h("small", { style: "color:var(--mut,#7b8691);font-size:12px" }, sub));
    var ch = h("span", { style: "color:#c3ccd5;font-size:22px;font-weight:800" }, "‹");
    var row = h("button", { style: "display:flex;align-items:center;gap:12px;width:100%;text-align:right;background:var(--card,#fff);border:1px solid var(--line,#eef1f5);border-right:5px solid " + color + ";border-radius:14px;padding:12px;margin-bottom:10px;font-family:inherit;box-shadow:0 2px 8px rgba(20,30,45,.05)" });
    row.appendChild(ic); row.appendChild(tx); row.appendChild(ch); row.onclick = fn; host.appendChild(row);
  }
  MTAX.catCard = catCard; MTAX.CIC = CIC;
  SCREENS.myreport = function(){
    $("ttl").textContent = "تقارير شعبتي";
    var m = $("main"); m.innerHTML = "";
    if (!MASTER){ m.appendChild(h("div", { class: "card" }, '<p class="mut">لم تصل بيانات بعد. استورد تقرير شعبتك أو اطلب من المدير رفعه إليك.</p>')); return; }
    var mine = role() === "teacher" ? teacherSecKeys() : null;
    var secs = MASTER.sections.filter(function(sec){ return !mine || mine.indexOf(ckOf(sec)) > -1; });
    if (!secs.length){ m.appendChild(h("div", { class: "card" }, '<p class="mut">لا توجد شعب مخصّصة لك بعد.</p>')); return; }
    var selSec = secs[0];
    var picker = h("div", { class: "card" }, '<h2>شعبتي</h2>');
    if (secs.length > 1){ var ss = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:9px" }); secs.forEach(function(sec){ ss.appendChild(h("option", { value: MASTER.sections.indexOf(sec) }, sec.label)); }); ss.onchange = function(){ selSec = MASTER.sections[+ss.value]; render(); }; picker.appendChild(ss); }
    var subs = teacherSubjects();
    if (!teacherSubject() && subs.length > 1){ picker.appendChild(h("p", { class: "mut", style: "margin:9px 0 4px" }, "اختر مادتك:")); var sub = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:9px" }); sub.appendChild(h("option", { value: "" }, "كل المواد")); subs.forEach(function(x){ sub.appendChild(h("option", { value: x }, x)); }); sub.onchange = function(){ PREF.set("teacherSubject", sub.value); render(); }; picker.appendChild(sub); }
    m.appendChild(picker);
    var host = h("div", null); m.appendChild(host);
    function render(){ host.innerHTML = ""; var sec = selSec, st = stats(sec), sj = teacherSubject();
      var rows = schoolRows(), rank = 0; for (var i = 0; i < rows.length; i++){ if (rows[i]["الشعبة"] === sec.label){ rank = i + 1; break; } }
      var hd = h("div", { class: "card" }); hd.innerHTML = '<h2>' + esc(sec.label) + (sj ? ' · ' + esc(sj) : '') + '</h2>' +
        '<div class="row" style="display:flex;gap:8px"><div class="stat" style="flex:1;background:#E3F4EE;border-radius:12px;padding:11px;text-align:center"><b style="font-size:20px;color:#0F6E56">' + arNum(st.comp) + '%</b><div style="font-size:11px;color:#55616d">الإكمال</div></div>' +
        '<div class="stat" style="flex:1;background:#E7ECF5;border-radius:12px;padding:11px;text-align:center"><b style="font-size:20px;color:#1F3A63">' + arNum(st.att) + '%</b><div style="font-size:11px;color:#55616d">المحاولة</div></div>' +
        '<div class="stat" style="flex:1;background:#F7EFD9;border-radius:12px;padding:11px;text-align:center"><b style="font-size:20px;color:#9c7a1e">' + (rank ? arNum(rank) : "—") + '</b><div style="font-size:11px;color:#55616d">الترتيب</div></div></div>';
      host.appendChild(hd);
      var none = sec.students.filter(function(s){ return s.status === "none"; });
      var some = sec.students.filter(function(s){ return s.status === "some"; });
      var all = sec.students.filter(function(s){ return s.status === "all"; });
      var didS = sj ? sec.students.filter(function(s){ return didSubject(s, sj); }) : all;
      var cat = h("div", { class: "card" }, '<h2>التقارير حسب الفئة</h2>');
      catCard(cat, "#0F6E56", "#E3F4EE", CIC.chart, "كشف حالة التقدم", "فاخر · ٥ تنسيقات · صورة/PDF/إكسل", function(){ unifiedExport({ baseName: "كشف_التقدم_" + sec.label, title: "كشف التقدم " + sec.label, bodies: function(t, hide){ return sectionBodies(sec, t, hide); }, excel: function(){ progressReport(sec); } }); });
      catCard(cat, "#0F6E56", "#E3F4EE", CIC.check, "أنجزوا " + (sj ? "مادتك" : "الكل"), arNum(didS.length) + " طالب", function(){ catExport(sec, "أنجزوا " + (sj || "الكل"), didS, false); });
      catCard(cat, "#0b5a43", "#D9F0E6", CIC.checkd, "أتمّوا جميع المواد", arNum(all.length) + " طالب", function(){ catExport(sec, "أتمّوا جميع المواد", all, false); });
      catCard(cat, "#C9A24A", "#F7EFD9", CIC.half, "أتمّوا بعض المواد + الناقص", arNum(some.length) + " طالب", function(){ catExport(sec, "أتمّوا بعض المواد", some, true); });
      catCard(cat, "#b0375e", "#FBE9EF", CIC.warn, "لم يحاولوا نهائياً", arNum(none.length) + " طالب", function(){ catExport(sec, "لم يحاولوا نهائياً", none, false); });
      host.appendChild(cat);
      var cert = h("div", { class: "card" }, '<h2>الشهادات والتحفيز</h2>');
      cert.appendChild(btn("🎨 تصميم الشهادة", "wide", certDesignPicker));
      catCard(cert, "#C9A24A", "#F7EFD9", CIC.cap, "شهادات تقدير — المكمِلون", arNum(all.length) + " طالب", function(){ certsFor(sec, "all"); });
      catCard(cert, "#0F6E56", "#E3F4EE", CIC.star, "شهادات تشجيع — المنجزون بعضاً", arNum(some.length) + " طالب", function(){ certsFor(sec, "some"); });
      catCard(cert, "#C9A24A", "#FFF4D6", CIC.starG, "بطاقات تحفيز — لم يحاولوا", arNum(none.length) + " طالب", function(){ certsFor(sec, "none"); });
      host.appendChild(cert);
      var more = h("div", { class: "card" }, '<h2>التقرير المصوّر وجهات الاتصال</h2>');
      catCard(more, "#1F3A63", "#E7ECF5", CIC.image, "التقرير المصوّر للشعبة", "٥ تنسيقات فاخرة · صفحات مستقلة", function(){ unifiedExport({ baseName: "تقرير_" + sec.label, title: "تقرير " + sec.label, bodies: function(t, hide){ return sectionBodies(sec, t, hide); } }); });
      var wa = h("button", { style: "display:flex;align-items:center;justify-content:center;gap:9px;width:100%;background:#25D366;color:#fff;border:0;border-radius:12px;padding:13px;font-size:14px;font-weight:800;font-family:inherit;margin-top:4px" }, "📲 أضف طلاب الشعبة إلى الواتساب");
      wa.onclick = function(){ addToWhatsapp([sec], sec.label); }; more.appendChild(wa);
      host.appendChild(more);
    }
    render();
  };
  MTAX.roleSummary = function(){
    if (!MASTER) return null;
    if (role() === "teacher"){ var mine = teacherSecKeys(); var secs = MASTER.sections.filter(function(sec){ return mine.indexOf(ckOf(sec)) > -1; }); if (!secs.length) return null; var sec = secs[0], st = stats(sec); var rows = schoolRows(), rank = 0; for (var i = 0; i < rows.length; i++){ if (rows[i]["الشعبة"] === sec.label){ rank = i + 1; break; } } return { role: "teacher", label: sec.label, comp: st.comp, att: st.att, rank: rank, students: sec.students.length, multi: secs.length > 1 }; }
    var t = schoolTotals(); return { role: "manager", sections: t.sections, students: t.total, comp: t.comp };
  };
  function teacherReports(){
    try { autoMurabbi(); } catch(e){}
    var theme = PREF.get("repTheme2", "royal"), hide = false;
    var body = h("div", null, '<p class="mut">تقرير فاخر لكل شعبة (لمربّيها)، مع إرسال مباشر لواتس المربّي.</p>');
    var cr = h("div", { class: "row", style: "flex-wrap:wrap;gap:7px;margin:4px 0 8px" });
    Object.keys(REPORT_THEMES).forEach(function(k){ var th = REPORT_THEMES[k]; var b = h("button", { class: "chip" + (theme === k ? " on" : ""), style: "border:2px solid " + th.h1 + ";color:" + th.h1 }, th.name); b.onclick = function(){ theme = k; [].forEach.call(cr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; cr.appendChild(b); });
    body.appendChild(cr);
    var chk = h("label", { style: "display:flex;align-items:center;gap:8px;font-size:14px;margin-bottom:6px" });
    var cb = h("input", { type: "checkbox" }); cb.onchange = function(){ hide = cb.checked; }; chk.appendChild(cb); chk.appendChild(document.createTextNode("بلا أرقام")); body.appendChild(chk);
    var pickWrap = h("div", { style: "max-height:30vh;overflow:auto" });
    MASTER.sections.forEach(function(sec, i){ var l = h("label", { class: "check-row", style: "display:flex;gap:8px;align-items:center;margin:4px 0" }); var c = h("input", { type: "checkbox", value: i }); c.checked = true; l.appendChild(c); l.appendChild(h("span", null, esc(sec.label) + " — " + esc(murabbiOf(sec) || "بلا مربٍّ"))); pickWrap.appendChild(l); });
    body.appendChild(pickWrap);
    function selected(){ return [].slice.call(pickWrap.querySelectorAll("input:checked")).map(function(i){ return MASTER.sections[+i.value]; }); }
    var box = modal("تقارير المعلمين", body, [
      { t: "تصدير / إرسال", pri: true, fn: function(){
        var sel = selected(); if (!sel.length){ toast("اختر شعبة"); return false; }
        PREF.set("repTheme2", theme); var t = REPORT_THEMES[theme] || REPORT_THEMES.royal;
        MTAX.exportMenu({
          title: "تقارير المعلمين (" + arNum(sel.length) + " شعبة)",
          image: function(){ var imgs = []; sel.forEach(function(sec){ sectionBodies(sec, t, hide).forEach(function(b){ imgs.push(repShell(t, b)); }); }); MTAX.pagedImages(imgs, "تقارير_المعلمين", "تقارير المعلمين", 1240); },
          pdf: function(){ var pages = []; sel.forEach(function(sec){ sectionBodies(sec, t, hide).forEach(function(b){ pages.push(b); }); }); var html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '<style>@page{size:A4;margin:0}*{box-sizing:border-box;font-family:sans-serif}body{margin:0}table{border-collapse:collapse}</style></head><body>' + pages.map(function(b, i){ return '<div style="page-break-after:' + (i < pages.length - 1 ? 'always' : 'auto') + '">' + b + '</div>'; }).join('') + '</body></html>'; MTAX.makePdf(html, "تقارير_المعلمين", "تقارير المعلمين"); },
          excel: function(){ var sheets = sel.map(function(sec){ var none = sec.students.filter(function(s){ return s.status === "none"; }), some = sec.students.filter(function(s){ return s.status === "some"; });
            var rows = some.map(function(s){ return { "الاسم": s.name, "الحالة": "أتمّ بعض", "الناقص": (s.exStates || []).filter(function(e){ return e.state !== ST_DONE && e.state !== ST_NA; }).map(function(e){ return e.sub; }).join("، "), "الجوال": phDispStr(s) }; })
              .concat(none.map(function(s){ return { "الاسم": s.name, "الحالة": "لم يحاول", "الناقص": "الكل", "الجوال": phDispStr(s) }; }));
            return { name: sec.label, cols: ["الاسم", "الحالة", "الناقص", "الجوال"], rows: rows, rowColor: function(r){ return r["الحالة"] === "لم يحاول" ? "red" : "yellow"; } }; });
            exportMultiSheet("تقارير_المعلمين", sheets); },
          wa: function(){ box.close(); sendTeacherWa(sel); }
        });
      } },
      { t: "إلغاء" }
    ]);
  }
  /* إرسال تقرير نصّي لواتس مربّي كل شعبة مختارة (الرقم من سجلّ المربّين) */
  function sendTeacherWa(secs){
    var body = h("div", null, '<p class="mut">يُفتح واتساب لمربّي كل شعبة برسالة التقرير جاهزة. أضِف رقم المربّي إن لم يوجد.</p>');
    var wrap = h("div", { style: "max-height:50vh;overflow:auto" });
    secs.forEach(function(sec){ var row = h("div", { class: "row", style: "margin-bottom:6px;align-items:center" });
      row.appendChild(h("div", { style: "flex:1;font-size:13px" }, esc(sec.label) + " — " + esc(murabbiOf(sec) || "بلا مربٍّ")));
      var ph = h("input", { type: "tel", value: firstMurabbiPhone(sec), placeholder: "رقم المربّي", style: "width:130px;border:1px solid var(--line);border-radius:8px;padding:6px;direction:ltr" });
      ph.oninput = function(){ MURABBI_PH[ckOf(sec)] = ph.value.trim(); saveMurabbiPh(); };
      var send = h("button", { class: "btn sm pri" }, "إرسال");
      send.onclick = function(){ var n = ph.value.trim(); if (!n){ toast("أدخل رقم المربّي"); return; } MURABBI_PH[ckOf(sec)] = n; saveMurabbiPh(); MTAX.waText(n, teacherReportText(sec)); };
      row.appendChild(ph); row.appendChild(send); wrap.appendChild(row);
    });
    body.appendChild(wrap);
    modal("إرسال لواتس المربّين", body, [{ t: "إغلاق" }]);
  }

  /* =========================================================================
     شهادات شكر المربّين (≥ الحد) باسم المدير
     ========================================================================= */
  function thanksCerts(){
    try { autoMurabbi(); } catch(e){}
    var cut = +PREF.get("thanksCut", 90);
    var qualify = MASTER.sections.filter(function(sec){ return stats(sec).comp >= cut && murabbiOf(sec); });
    var theme = PREF.get("repTheme", "ذهبي");
    var body = h("div", null, '<p class="mut">شهادة شكر فاخرة باسم مدير المدرسة لمربّي الشعب التي بلغ إكمالها الحدّ.</p>');
    var cutRow = h("div", { class: "row" }, '<span class="mut" style="align-self:center">الحدّ:</span>');
    var cutIn = h("input", { type: "number", value: cut, style: "width:80px;border:1px solid var(--line);border-radius:8px;padding:6px" }); cutRow.appendChild(cutIn);
    cutRow.appendChild(h("span", { class: "mut", style: "align-self:center" }, "%")); body.appendChild(cutRow);
    var info = h("p", { class: "mut", style: "margin-top:8px" }, "المؤهّلون حالياً: " + arNum(qualify.length) + " مربٍّ");
    body.appendChild(info);
    if (!principal()){ body.appendChild(h("p", { class: "mut", style: "color:#b00" }, "أدخل اسم المدير والمدرسة من الإعدادات أولاً.")); }
    var cr = h("div", { class: "row", style: "flex-wrap:wrap;margin-top:6px" });
    Object.keys(ACHIEVE_THEMES).forEach(function(nm){ var p = ACHIEVE_THEMES[nm]; var b = h("button", { class: "chip" + (theme === nm ? " on" : ""), style: "border:2px solid " + p.pri + ";color:" + p.pri }, nm); b.onclick = function(){ theme = nm; [].forEach.call(cr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; cr.appendChild(b); });
    body.appendChild(cr);
    cutIn.oninput = function(){ var c = +cutIn.value || 90; qualify = MASTER.sections.filter(function(sec){ return stats(sec).comp >= c && murabbiOf(sec); }); info.textContent = "المؤهّلون حالياً: " + arNum(qualify.length) + " مربٍّ"; };
    modal("شهادات شكر المربّين", body, [
      { t: "ابدأ", pri: true, fn: function(){
        PREF.set("thanksCut", +cutIn.value || 90); PREF.set("repTheme", theme);
        if (!qualify.length){ toast("لا مربّين مؤهّلين"); return false; }
        var S2 = ACHIEVE_THEMES[theme];
        MTAX.batchSizeDialog(function(bs){ MTAX.batch({ list: qualify, batch: bs, width: 1200, title: "شهادات شكر المربّين",
          htmlOf: function(sec){ var st = stats(sec); return MTAX.certHtml({ S2: S2, badge: "🏆", heading: "شهادة شكر وتقدير", sub: "يتقدّم مدير المدرسة بالشكر إلى", name: murabbiOf(sec), body: "مربّي الشعبة " + esc(sec.label) + "؛ تقديراً لجهوده المتميّزة التي رفعت نسبة إكمال شعبته إلى " + arNum(st.comp) + "%.<br>مع خالص التقدير وأطيب التمنيات بدوام التفوّق.", sign: principal(), signRole: "مدير مدرسة " + schoolName(), date: new Date().toLocaleDateString("ar") }); },
          nameOf: function(sec){ return "شكر_" + safeFile(murabbiOf(sec)) + ".png"; }, shareTitleOf: function(sec){ return "شهادة شكر " + murabbiOf(sec); } }); });
      } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     حزمة PDF شاملة
     ========================================================================= */
  function pdfPack(){
    var rows = schoolRows(), tot = schoolTotals();
    function tbl(){ return '<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:8px"><tr>' + REP_COLS.map(function(c){ return '<th style="border:1px solid #999;padding:4px;background:#eee">' + c + '</th>'; }).join("") + '</tr>' + rows.map(function(r){ return '<tr style="background:' + (ROWBG[r.__lvl] || "") + '">' + REP_COLS.map(function(c){ return '<td style="border:1px solid #999;padding:4px;text-align:center">' + esc(r[c]) + '</td>'; }).join("") + '</tr>'; }).join("") + '<tr style="font-weight:800;background:#ddd">' + ['', 'المدرسة', '', arNum(tot.all), arNum(tot.some), arNum(tot.none), arNum(tot.total), arNum(tot.att) + '%', arNum(tot.comp) + '%'].map(function(v){ return '<td style="border:1px solid #999;padding:4px;text-align:center">' + esc(v) + '</td>'; }).join("") + '</tr></table>'; }
    var none = allStudents().filter(function(s){ return s.status === "none"; });
    function noneTbl(){ return '<h3 style="margin-top:14px">لم يحاولوا (' + arNum(none.length) + ')</h3><table style="width:100%;border-collapse:collapse;font-size:11px"><tr>' + ["الصف", "الشعبة", "الاسم", "جوال 1", "جوال 2"].map(function(c){ return '<th style="border:1px solid #999;padding:3px;background:#eee">' + c + '</th>'; }).join("") + '</tr>' + none.map(function(s){ return '<tr>' + [s.grade, s.section, s.name, s.phones[0] || "", s.phones[1] || ""].map(function(v){ return '<td style="border:1px solid #999;padding:3px">' + esc(v) + '</td>'; }).join("") + '</tr>'; }).join("") + '</table>'; }
    var html = '<div style="font-family:Tahoma,Arial" dir="rtl"><h1 style="text-align:center">تقرير المدرسة الشامل</h1><div style="text-align:center;color:#555">' + esc(schoolName() || "") + ' • ' + esc(new Date().toLocaleDateString("ar")) + '</div><h3>ترتيب الشعب حسب نسبة الإكمال</h3>' + tbl() + noneTbl() + '</div>';
    printPdf(html, "تقرير المدرسة الشامل");
  }
  function comprehensiveReport(){
    unifiedExport({ baseName: "التقرير_الشامل", title: "التقرير الشامل",
      bodies: function(t, hide){ return comprehensiveBodies(t, hide); },
      excel: function(){
        var none = allStudents().filter(function(s){ return s.status === "none"; }), some = allStudents().filter(function(s){ return s.status === "some"; });
        exportMultiSheet("التقرير الشامل", [
          { name: "لم يحاولوا", cols: LIST_COLS, rows: listRows(none), rowColor: secColorFn(none) },
          { name: "أتمّوا بعض", cols: LIST_COLS, rows: listRows(some), rowColor: secColorFn(some) }
        ]);
      } });
  }

  /* =========================================================================
     مقارنة زمنية (لقطات)
     ========================================================================= */
  function pushSnapshot(){
    var tot = schoolTotals(), per = {};
    MASTER.sections.forEach(function(sec){ per[sec.secKey] = stats(sec).comp; });
    SNAPS.push({ at: Date.now(), date: new Date().toLocaleDateString("ar"), comp: tot.comp, att: tot.att, none: tot.none, per: per });
    saveSnaps();
  }
  function timeCompare(){
    if (SNAPS.length < 2){ toast("تحتاج استيرادين بتاريخين"); return; }
    var a = SNAPS[SNAPS.length - 2], b = SNAPS[SNAPS.length - 1];
    var body = h("div", null, '<div class="out">نسبة المدرسة: ' + arNum(a.comp) + '% ← ' + arNum(b.comp) + '% (' + (b.comp - a.comp >= 0 ? "▲ +" : "▼ ") + arNum(b.comp - a.comp) + ')</div>');
    var up = [], down = [];
    MASTER.sections.forEach(function(sec){ var pa = a.per[sec.secKey], pb = b.per[sec.secKey]; if (pa == null || pb == null) return; var d = pb - pa; if (d > 0) up.push({ l: sec.label, d: d }); else if (d < 0) down.push({ l: sec.label, d: d }); });
    up.sort(function(x, y){ return y.d - x.d; }); down.sort(function(x, y){ return x.d - y.d; });
    function blk(ttl, arr, col){ return '<div style="margin-top:8px"><b style="color:' + col + '">' + ttl + '</b>' + (arr.length ? arr.map(function(x){ return '<div style="font-size:14px">' + esc(x.l) + ' (' + (x.d > 0 ? "+" : "") + arNum(x.d) + ')</div>'; }).join("") : '<div class="mut">لا شيء</div>') + '</div>'; }
    var wrap = h("div", null); wrap.innerHTML = blk("تحسّنت ▲", up, "#1b7f3b") + blk("تراجعت ▼", down, "#b3261e");
    body.appendChild(wrap);
    modal("التطوّر الزمني", body, [{ t: "إغلاق" }]);
  }

  /* =========================================================================
     استيراد ككشوف هواتف + مربّو الشعب + نسخ احتياطي + إعدادات
     ========================================================================= */
  function importAsPhones(){
    if (!confirm("إضافة " + arNum(MASTER.sections.length) + " شعبة إلى كشوف الهواتف؟")) return;
    var n = 0;
    MASTER.sections.forEach(function(sec){
      var cols = ["الاسم", "رقم الهوية", "جوال 1", "جوال 2", "جوال 3"];
      var rows = sec.students.map(function(s){ return { "الاسم": s.name, "رقم الهوية": s.sid, "جوال 1": s.phones[0] || "", "جوال 2": s.phones[1] || "", "جوال 3": s.phones[2] || "" }; });
      var name = "حالة التقدم - " + sec.label;
      var same = CLASSES.filter(function(c){ return c.name === name; })[0];
      var map = { name: "الاسم", id: "رقم الهوية", phone: "جوال 1" };
      if (same){ same.cols = cols; same.rows = rows; same.map = map; same.at = Date.now(); }
      else CLASSES.push({ id: uid(), name: name, cols: cols, rows: rows, map: map, created: Date.now(), at: Date.now(), src: "حالة التقدم" });
      n++;
    });
    saveClasses(); try { if (window.PHONEDIR && PHONEDIR.reset) PHONEDIR.reset(); } catch(e){}
    toast("أُضيف " + arNum(n) + " كشفاً. صار جلب الأرقام متاحاً لكل الشعب.");
  }
  function murabbiEditor(){
    try { autoMurabbi(); } catch(e){}
    var body = h("div", null, '<p class="mut">أسماء مربّي الشعب (تظهر في التقارير والشهادات). استوردها تلقائياً من كشف «أتمّوا بعض»، أو اكتبها يدوياً.</p>');
    body.appendChild(btn("استيراد أسماء المربّين من كشف", "pri wide", function(){ importMurabbi(function(){ box.close(); murabbiEditor(); }); }));
    var wrap = h("div", { style: "max-height:46vh;overflow:auto;margin-top:8px" });
    MASTER.sections.forEach(function(sec){ var row = h("div", { class: "row", style: "margin-bottom:6px" }); row.appendChild(h("div", { style: "width:92px;align-self:center;font-size:13px" }, esc(sec.label))); var inp = h("input", { value: murabbiOf(sec), placeholder: "اسم المربّي", style: "flex:1;border:1px solid var(--line);border-radius:8px;padding:6px" }); inp.oninput = function(){ MURABBI[ckOf(sec)] = inp.value.trim(); }; row.appendChild(inp); var ph = h("input", { type: "tel", value: firstMurabbiPhone(sec), placeholder: "جواله", style: "width:104px;border:1px solid var(--line);border-radius:8px;padding:6px;direction:ltr" }); ph.oninput = function(){ MURABBI_PH[ckOf(sec)] = ph.value.trim(); saveMurabbiPh(); }; row.appendChild(ph); wrap.appendChild(row); });
    body.appendChild(wrap);
    var box = modal("مربّو الشعب", body, [{ t: "حفظ", pri: true, fn: function(){ saveMurabbi(); toast("حُفظ"); } }, { t: "إغلاق" }]);
  }
  function backup(){
    var data = { v: 1, at: Date.now(), classes: DB.get("classes", []), examImports: DB.get("examImports", []), statusMaster: MASTER, statusSnaps: SNAPS, murabbiMap: MURABBI };
    var blob = new Blob([JSON.stringify(data)], { type: "application/json" });
    fileDialog(blob, "نسخة_احتياطية_" + new Date().toISOString().slice(0, 10) + ".json", "النسخة الاحتياطية جاهزة");
  }
  function restore(){
    var inp = h("input", { type: "file", accept: ".json,application/json", style: "display:none" });
    document.body.appendChild(inp);
    inp.onchange = function(e){ var f = e.target.files[0]; if (!f) { inp.remove(); return; } var fr = new FileReader(); fr.onload = function(){ try { var d = JSON.parse(fr.result); if (!confirm("استعادة البيانات؟ ستُدمج مع الحالية.")) { inp.remove(); return; } if (d.classes) DB.set("classes", d.classes); if (d.examImports) DB.set("examImports", d.examImports); if (d.statusMaster) { MASTER = d.statusMaster; saveMaster(); } if (d.statusSnaps) { SNAPS = d.statusSnaps; saveSnaps(); } if (d.murabbiMap) { MURABBI = d.murabbiMap; saveMurabbi(); } toast("تمّت الاستعادة. أعد فتح التطبيق."); drawAdmin(); } catch (err) { alert("ملف غير صالح: " + err.message); } inp.remove(); }; fr.readAsText(f); };
    inp.click();
  }
  function adminSettings(){
    var body = h("div", null);
    function fld(lbl, key, def, type){ body.appendChild(h("p", { class: "mut", style: "margin:6px 0 2px" }, lbl)); var i = h("input", { type: type || "text", value: PREF.get(key, def || ""), style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px" }); body.appendChild(i); return i; }
    var sc = fld("اسم المدرسة", "schoolName");
    var pr = fld("اسم مدير المدرسة", "principal");
    var tg = fld("هدف نسبة الإكمال %", "adminTarget", "85", "number");
    var pin = fld("رمز حماية قسم المدير (فارغ = بلا حماية)", "adminPin", "", "number");
    var cr = fld("سطر الإعداد في المخرجات (اتركه فارغاً لإخفائه)", "repCredit", PREF.get("repCredit", "إعداد: " + ((window.S && S.teacher) || "")));
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "تنسيق أرقام الهاتف في الكشوف:"));
    var pf = PREF.get("repPhoneFmt", "inline");
    var pfRow = h("div", { class: "row" });
    var pfInline = h("button", { class: "chip" + (pf === "inline" ? " on" : "") }, "بجانب بعضها ( / )");
    var pfStack = h("button", { class: "chip" + (pf === "stacked" ? " on" : "") }, "سطر لكل رقم");
    pfInline.onclick = function(){ pf = "inline"; pfInline.classList.add("on"); pfStack.classList.remove("on"); };
    pfStack.onclick = function(){ pf = "stacked"; pfStack.classList.add("on"); pfInline.classList.remove("on"); };
    pfRow.appendChild(pfInline); pfRow.appendChild(pfStack); body.appendChild(pfRow);
    modal("إعدادات المدير", body, [
      { t: "حفظ", pri: true, fn: function(){ PREF.set("schoolName", sc.value.trim()); PREF.set("principal", pr.value.trim()); PREF.set("adminTarget", +tg.value || 85); PREF.set("adminPin", pin.value.trim()); PREF.set("repCredit", cr.value.trim()); PREF.set("repPhoneFmt", pf); toast("حُفظ"); } },
      { t: "إلغاء" }
    ]);
  }

  /* =========================================================================
     التصدير الثلاثي + شاشات التحليل الدقيق
     ========================================================================= */
  function triExport(cfg){
    var btns = [];
    if (cfg.image) btns.push({ t: "🖼️ صورة", pri: true, fn: cfg.image });
    if (cfg.pdf) btns.push({ t: "📄 PDF", fn: cfg.pdf });
    if (cfg.excel) btns.push({ t: "📊 Excel", fn: cfg.excel });
    btns.push({ t: "إلغاء" });
    modal(cfg.title || "تصدير", h("div", null, '<p class="mut">' + esc(cfg.hint || "اختر صيغة التصدير. للقوائم الطويلة يُفضَّل PDF: أوضح وأخفّ ولا يفقد الدقة.") + '</p>'), btns);
  }
  function phoneStr(s){ var p = ""; try { p = MTAX.getFix(s.sid, s.name); } catch(e){} if (!p){ try { p = (PHONEDIR.find({ id: s.sid, name: s.name }) || []).join(" / "); } catch(e){} } return p || "—"; }

  function importOfficial(){
    MTAX.importMap({
      title: "استيراد التقرير الرسمي", pick: "اختر تقرير مرحلة (عمود لكل اختبار)", mapKey: "map_assess",
      fields: [
        { key: "name", label: "اسم الطالب", req: true, re: /اسم الطالب|^الاسم|^الطالب|student/ },
        { key: "grade", label: "الصف", re: /^الصف|grade/ },
        { key: "section", label: "الشعبة", re: /الشعبه|section/ },
        { key: "sid", label: "رقم الطالب", re: /رقم الطالب|الهويه|بطاقه|^id/ }
      ],
      onDone: function(res){
        var r = parseAssessment(res);
        if (!r.examCols.length){ alert("لم أتعرّف على أعمدة الاختبارات (القيم المتوقّعة: تم التسليم / تمت المحاولة / لا توجد محاولات). تأكد أنك اخترت صفّ العناوين الصحيح."); return; }
        if (!r.sections.length){ alert("لم أجد بيانات طلاب. تأكد من ربط عمود الاسم."); return; }
        function proceed(){
          mergeSections(r.sections, r.months);
          var ns = r.sections.reduce(function(a, s){ return a + s.students.length; }, 0);
          var mlbl = r.months.map(function(m){ return monLabel(m); }).filter(Boolean).join("، ");
          toast("تمّ " + arNum(r.sections.length) + " شعبة (" + arNum(ns) + " طالباً" + (mlbl ? " • " + mlbl : "") + ").");
          drawAdmin();
        }
        var overlap = (r.months || []).filter(function(mm){ return MASTER && MASTER.months && MASTER.months.indexOf(mm) > -1; });
        if (overlap.length){ modal("اختبار موجود مسبقاً", h("div", null, '<p class="mut">يوجد مسبقاً: <b>' + esc(overlap.map(function(mm){ return monLabel(mm); }).join("، ")) + '</b>. هل تريد تحديث نتائجه بالكشف الجديد؟</p>'), [{ t: "تحديث النتائج", pri: true, fn: proceed }, { t: "إلغاء" }]); }
        else proceed();
      }
    });
  }
  /* بناء res تلقائي (بلا ربط يدوي) لملفات التقرير الرسمي المتطابقة البنية */
  function autoAssessRes(sheets, fname){
    var si = 0; sheets.forEach(function(sh, i){ if ((sh.rows || []).length > (sheets[si].rows || []).length) si = i; });
    var rows = sheets[si].rows || [], hi = 0;
    for (var i = 0; i < Math.min(rows.length, 15); i++){ var r = rows[i] || []; if (r.some(function(c){ return /اسم الطالب|^الطالب|^الاسم/.test(normAr(clean(c))); })){ hi = i; break; } }
    var head = rows[hi] || [];
    function find(re){ for (var c = 0; c < head.length; c++){ if (re.test(normAr(clean(head[c])))) return c; } return null; }
    var colIdx = { name: find(/اسم الطالب|^الطالب|^الاسم|student/), grade: find(/^الصف|grade/), section: find(/الشعبه|section/), sid: find(/رقم الطالب|الهويه|بطاقه|^id/) };
    if (colIdx.name == null) return null;
    Object.keys(colIdx).forEach(function(k){ if (colIdx[k] == null) delete colIdx[k]; });
    return { sheets: sheets, sheetIdx: si, headerIdx: hi, colIdx: colIdx, file: fname };
  }
  /* استيراد عدّة تقارير دفعة واحدة (كشف تلقائي للأعمدة) */
  function importOfficialMulti(){
    var lab = h("label", { class: "drop" }, '<input type="file" accept=".xlsx,.xls,.csv,.txt" multiple><div style="font-weight:700">اختر تقارير المراحل (يمكن اختيار عدّة ملفات)</div><div class="mut">كشف تلقائي للأعمدة. لأي ملف غريب استعمل الاستيراد العادي.</div>');
    var box = modal("استيراد عدّة تقارير دفعة واحدة", lab, [{ t: "إلغاء" }]);
    lab.querySelector("input").onchange = function(e){
      var files = [].slice.call(e.target.files); if (!files.length) return; box.close(); busy(true, "جارٍ قراءة الملفات…");
      var allSecs = [], allMonths = {}, okN = 0, failN = 0, exN = 0;
      (function step(k){
        if (k >= files.length){ busy(false);
          if (!allSecs.length){ alert("لم أتمكّن من قراءة أي تقرير تلقائياً. جرّب الاستيراد العادي (ربط الأعمدة)."); return; }
          mergeSections(allSecs, Object.keys(allMonths).map(Number));
          toast("أُضيف من " + arNum(okN) + " ملف" + (failN ? " (تعذّر " + arNum(failN) + ")" : "") + " — الإجمالي " + arNum(MASTER.sections.length) + " شعبة");
          drawAdmin(); return;
        }
        readSheetFile(files[k]).then(function(sheets){
          try { var res = autoAssessRes(sheets, files[k].name); if (res){ var r = parseAssessment(res); if (r.sections.length && r.examCols.length){ allSecs = allSecs.concat(r.sections); r.months.forEach(function(m){ allMonths[m] = 1; }); okN++; exN += r.examCols.length; } else failN++; } else failN++; } catch(e){ failN++; }
          step(k + 1);
        }, function(){ failN++; step(k + 1); });
      })(0);
    };
  }

  function subjectReport(){
    var ag = subjectAgg();
    if (!ag.subs.length){ toast("لا توجد بيانات مواد"); return; }
    var sc = schoolTotals();
    var cols = ["الشعبة"].concat(ag.subs).concat(["إكمال عام"]);
    var xrows = ag.rows.map(function(o){ var row = { "الشعبة": o.sec.label }; ag.subs.forEach(function(s){ row[s] = arNum(pct(o.per[s])) + "%"; }); row["إكمال عام"] = arNum(o.st.comp) + "%"; row.__comp = o.st.comp; return row; });
    var totRow = { "الشعبة": "المدرسة" }; ag.subs.forEach(function(s){ totRow[s] = arNum(pct(ag.school[s])) + "%"; }); totRow["إكمال عام"] = arNum(sc.comp) + "%";
    function cellTd(v, b, bg){ return '<td style="border:1px solid #d9d9e3;padding:7px 6px;text-align:center;font-size:13px' + (b ? ';font-weight:800' : '') + (bg ? ';background:' + bg : '') + '">' + esc(v) + '</td>'; }
    function imageHtml(){
      var head = '<tr style="background:#3f3d9e;color:#fff">' + cols.map(function(x){ return '<th style="padding:9px 6px;font-size:13px">' + esc(x) + '</th>'; }).join('') + '</tr>';
      var body = ag.rows.map(function(o){ return '<tr>' + cellTd(o.sec.label, true) + ag.subs.map(function(s){ var p = pct(o.per[s]); return cellTd(arNum(p) + '%', false, levelOf(p).bg); }).join('') + cellTd(arNum(o.st.comp) + '%', true, levelOf(o.st.comp).bg) + '</tr>'; }).join('');
      var tr = '<tr style="background:#2a2970;color:#fff;font-weight:800">' + cellTd('المدرسة', true) + ag.subs.map(function(s){ return cellTd(arNum(pct(ag.school[s])) + '%'); }).join('') + cellTd(arNum(sc.comp) + '%', true) + '</tr>';
      var ttl = '<div style="background:#3f3d9e;color:#fff;border-radius:16px;padding:16px;text-align:center;margin-bottom:14px"><div style="font-size:23px;font-weight:800">نسبة الإكمال لكل مادة</div><div style="font-size:14px;opacity:.9;margin-top:3px">' + esc(schoolName() || 'المدرسة') + ' • ' + esc(new Date().toLocaleDateString('ar')) + '</div></div>';
      return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '</head><body style="margin:0"><div dir="rtl" style="font-family:Tahoma,Arial;background:#f3f2fb;padding:22px;width:100%;box-sizing:border-box">' + ttl + '<table style="width:100%;border-collapse:collapse;background:#fff;border-radius:10px;overflow:hidden">' + head + body + tr + '</table></div></body></html>';
    }
    triExport({
      title: "تحليل لكل مادة",
      image: function(){ if (!htmlImage(imageHtml(), "تحليل_المواد.png", "تحليل المواد", 1600)) toast("التصدير يعمل داخل التطبيق"); },
      pdf: function(){ printPdf(imageHtml(), "تحليل المواد"); },
      excel: function(){ exportTable("xlsx", "نسبة الإكمال لكل مادة", schoolName(), cols, xrows.concat([totRow]), function(r){ return r.__comp != null ? levelOf(r.__comp).key : ""; }); }
    });
  }

  function almostDone(){
    var list = [];
    MASTER.sections.forEach(function(sec){ (sec.students || []).forEach(function(s){ if (!s.nex) return; var den = s.exDen != null ? s.exDen : s.nex; if (den && s.exComp === den - 1){ var miss = (s.exStates || []).filter(function(e){ return e.state !== ST_DONE && e.state !== ST_NA; }).map(function(e){ return e.sub + (e.state === ST_TRIED ? " (بدأه)" : ""); }); list.push({ sec: sec.label, s: s, miss: miss.join("، ") || "—" }); } }); });
    list.sort(function(a, b){ return a.sec.localeCompare(b.sec, "ar") || a.s.name.localeCompare(b.s.name, "ar"); });
    if (!list.length){ toast("لا يوجد طلاب على بُعد اختبار واحد"); return; }
    var cols = ["الشعبة", "الطالب", "الاختبار المتبقّي", "الهاتف"];
    var rows = list.map(function(o){ return { "الشعبة": o.sec, "الطالب": o.s.name, "الاختبار المتبقّي": o.miss, "الهاتف": phoneStr(o.s) }; });
    var body = h("div", null, '<p class="mut">' + arNum(list.length) + ' طالباً أكملوا كل الاختبارات إلا واحداً. اتصال واحد يرفع نسبة الإكمال. الأقرب للإنجاز أولاً.</p>');
    body.appendChild(gridEl({ cols: cols, rows: rows.map(function(r, i){ r.__id = i; return r; }) }, 600));
    modal("على بُعد اختبار واحد", body, [
      { t: "تصدير", pri: true, fn: function(){ triExport({ title: "على بُعد اختبار واحد", image: function(){ exportTable("image", "على بُعد اختبار واحد", schoolName(), cols, rows); }, pdf: function(){ exportTable("pdf", "على بُعد اختبار واحد", schoolName() + " • " + new Date().toLocaleDateString("ar"), cols, rows); }, excel: function(){ exportTable("xlsx", "على بُعد اختبار واحد", schoolName(), cols, rows); } }); return false; } },
      { t: "إغلاق" }
    ]);
  }

  function scopeDen(scope){
    if (scope === "__all"){ var t = schoolTotals(); return { comp: t.exComp, att: t.exAtt, den: t.exDen, students: [].concat.apply([], MASTER.sections.map(function(s){ return s.students; })) }; }
    var sec = MASTER.sections[+scope]; var st = stats(sec); return { comp: st.exComp, att: st.exAtt, den: st.exDen, students: sec.students.slice() };
  }
  function whatIf(){
    var body = h("div", null, '<p class="mut">كم اختباراً إضافياً يلزم إكماله للوصول إلى هدفٍ ما، ومَن أقرب الطلاب لتحقيقه.</p>');
    body.appendChild(h("p", { class: "mut", style: "margin:6px 0 2px" }, "النطاق:"));
    var sel = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:8px" });
    sel.appendChild(h("option", { value: "__all" }, "المدرسة كلها"));
    MASTER.sections.forEach(function(sec, i){ sel.appendChild(h("option", { value: i }, sec.label)); });
    body.appendChild(sel);
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "الهدف %:"));
    var tin = h("input", { type: "number", value: target(), style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:8px" });
    body.appendChild(tin);
    var out = h("div", { class: "out", style: "margin-top:10px;font-size:15px" });
    body.appendChild(out);
    function calc(){
      var sp = scopeDen(sel.value), tg = Math.min(100, Math.max(0, +tin.value || 0));
      if (!sp.den){ out.innerHTML = "لا توجد بيانات دقيقة لهذا النطاق."; return; }
      var cur = Math.round(sp.comp / sp.den * 100), need = Math.max(0, Math.ceil(tg / 100 * sp.den) - sp.comp);
      var html = "الحالي: <b>" + arNum(cur) + "%</b> (" + arNum(sp.comp) + " من " + arNum(sp.den) + ")<br>";
      if (!need){ html += "<b style='color:#1e7d34'>الهدف " + arNum(tg) + "% محقّق بالفعل ✅</b>"; out.innerHTML = html; return; }
      html += "للوصول إلى <b>" + arNum(tg) + "%</b> يلزم إكمال <b style='color:#c0392b'>" + arNum(need) + "</b> اختباراً إضافياً.<br><br><b>أقرب الطلاب (كل واحد ينقصه القليل):</b><br>";
      var cand = sp.students.filter(function(s){ return s.nex && (s.exDen != null ? s.exDen : s.nex) > s.exComp; }).map(function(s){ var den = s.exDen != null ? s.exDen : s.nex; return { s: s, rem: den - s.exComp }; });
      cand.sort(function(a, b){ return a.rem - b.rem; });
      var acc = 0, lines = [];
      for (var i = 0; i < cand.length && acc < need; i++){ acc += cand[i].rem; lines.push("• " + esc(cand[i].s.name) + " — ينقصه " + arNum(cand[i].rem) + " اختبار"); }
      html += lines.join("<br>") || "لا يوجد طلاب قابلون.";
      out.innerHTML = html;
    }
    sel.onchange = calc; tin.oninput = calc; calc();
    modal("حاسبة «ماذا لو»", body, [{ t: "إغلاق" }]);
  }

  function auditStat(){
    var body = h("div", null, '<p class="mut">قارن رقماً منشوراً بما يحسبه التطبيق بالقاعدة الرسمية.</p>');
    body.appendChild(h("p", { class: "mut", style: "margin:6px 0 2px" }, "الشعبة:"));
    var sel = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:8px" });
    MASTER.sections.forEach(function(sec, i){ sel.appendChild(h("option", { value: i }, sec.label)); });
    body.appendChild(sel);
    var info = h("div", { class: "out", style: "margin:8px 0;font-size:15px" });
    body.appendChild(info);
    body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "النسبة المنشورة للإكمال %:"));
    var pin = h("input", { type: "number", placeholder: "مثال: 86", style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:8px" });
    body.appendChild(pin);
    var res = h("div", { style: "margin-top:8px;font-size:16px;font-weight:700" });
    body.appendChild(res);
    function show(){ var st = stats(MASTER.sections[+sel.value]); info.innerHTML = "المحسوب: إكمال <b>" + arNum(st.comp) + "%</b> • محاولة <b>" + arNum(st.att) + "%</b>" + (st.exact ? " (" + arNum(st.exComp) + " من " + arNum(st.exDen) + ")" : " — تقريبي"); res.innerHTML = ""; pin.value = ""; }
    function check(){ var st = stats(MASTER.sections[+sel.value]), p = +pin.value; if (!pin.value){ res.innerHTML = ""; return; } if (Math.abs(p - st.comp) <= 1) res.innerHTML = "<span style='color:#1e7d34'>✅ مطابقة (" + arNum(st.comp) + "%)</span>"; else res.innerHTML = "<span style='color:#c0392b'>✗ غير مطابقة — المحسوب " + arNum(st.comp) + "% والمنشور " + arNum(p) + "% (فرق " + arNum(Math.abs(p - st.comp)) + ")</span>"; }
    sel.onchange = show; pin.oninput = check; show();
    modal("تدقيق إحصائية منشورة", body, [{ t: "إغلاق" }]);
  }

  function schoolFooter(){ return (schoolName() || "إدارة المدرسة") + " • " + new Date().toLocaleDateString("ar") + (MASTER && MASTER.months && MASTER.months.length > 1 ? " • " + (MONTH_LABEL[activeMonth()] || "") : "") + " • اضغط على رقم الجوال للاتصال"; }

  /* كشف «أتمّوا بعض الاختبارات» — المدرسة كاملة أو شعبة، بالمواد الناقصة والأرقام */
  function partialReport(){
    var body = h("div", null, '<p class="mut">الطلاب الذين أتمّوا بعض الاختبارات (بقيت لهم مواد) مع المواد الناقصة وأرقام الجوال.</p>');
    body.appendChild(h("p", { class: "mut", style: "margin:6px 0 2px" }, "النطاق:"));
    var sel = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:8px" });
    sel.appendChild(h("option", { value: "__all" }, "المدرسة كاملة"));
    MASTER.sections.forEach(function(sec, i){ sel.appendChild(h("option", { value: i }, sec.label + (murabbiOf(sec) ? " — " + murabbiOf(sec) : ""))); });
    body.appendChild(sel);
    modal("كشف «أتمّوا بعض»", body, [
      { t: "تصدير ومشاركة", pri: true, fn: function(){ buildPartial(sel.value); } },
      { t: "إلغاء" }
    ]);
  }
  function buildPartial(scope){
    var sec0 = scope === "__all" ? null : MASTER.sections[+scope], list = [];
    MASTER.sections.forEach(function(sec){ if (sec0 && sec !== sec0) return;
      sec.students.forEach(function(s){ if (s.status !== "some") return;
        var den = s.exDen || s.nex, miss = (s.exStates || []).filter(function(e){ return e.state !== ST_DONE && e.state !== ST_NA; }).map(function(e){ return e.sub; });
        list.push({ sec: sec, s: s, done: s.exComp, den: den, miss: miss.join("، ") || "—" });
      });
    });
    if (!list.length){ toast("لا يوجد طلاب أتمّوا بعض الاختبارات في هذا النطاق"); return; }
    list.sort(function(a, b){ return a.sec.label.localeCompare(b.sec.label, "ar") || a.s.name.localeCompare(b.s.name, "ar"); });
    var cols = ["م", "الشعبة", "اسم الطالب", "أتمّ", "الاختبارات الناقصة", "أرقام الجوال"];
    var rows = list.map(function(o, i){ return { "م": arNum(i + 1), "الشعبة": o.sec.label, "اسم الطالب": o.s.name, "أتمّ": arNum(o.done) + " من " + arNum(o.den), "الاختبارات الناقصة": o.miss, "أرقام الجوال": phoneStr(o.s) }; });
    var scopeLabel = sec0 ? sec0.label : "المدرسة كاملة";
    var waN = sec0 ? firstMurabbiPhone(sec0) : "";
    MTAX.reportExport({
      title: "أتمّوا بعض الاختبارات — " + scopeLabel,
      sub: (MASTER.months && MASTER.months.length > 1 ? (MONTH_LABEL[activeMonth()] || "") + " • " : "") + arNum(list.length) + " طالباً في " + arNum(new Set(list.map(function(o){ return o.sec.label; })).size) + " شعبة",
      footer: schoolFooter(), note: "اضغط على رقم الجوال للاتصال",
      cols: cols, rows: rows, telCol: "أرقام الجوال", perPage: 24, accent: "#5A2E86", groupCol: sec0 ? null : "الشعبة",
      fileBase: "أتمّوا_بعض_" + scopeLabel,
      waNumber: waN || null,
      waText: "الطلاب الذين بقيت لهم اختبارات في " + scopeLabel + ":\n" + list.map(function(o){ return "• " + o.s.name + " — ناقص: " + o.miss + " — " + phoneStr(o.s); }).join("\n") + "\n\n" + (schoolName() || "")
    });
  }

  /* ===== شبكة «حالة تقدّم الطلاب» الأنيقة (علامات صغيرة بدل غرق الألوان) ===== */
  function gridMark(state){
    if (state === ST_DONE) return '<td style="text-align:center;padding:8px 4px"><span style="display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:#E7F5EE;color:#0F6E56;font-weight:800;font-size:14px">✓</span></td>';
    if (state === ST_TRIED) return '<td style="text-align:center;padding:8px 4px"><span style="display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:#FBF3DF;color:#9c7a1e;font-weight:800;font-size:13px">◐</span></td>';
    if (state === ST_NA) return '<td style="text-align:center;padding:8px 4px;color:#b8c0cb">·</td>';
    return '<td style="text-align:center;padding:8px 4px"><span style="display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:#F7EAEE;color:#b0375e;font-weight:800;font-size:14px">—</span></td>';
  }
  function gridBadge(st){ if (st === "all") return '<span style="background:#E7F5EE;color:#0F6E56;border:1px solid #bfe3d1;border-radius:20px;padding:3px 10px;font-size:11px;font-weight:800">أكمل</span>'; if (st === "some") return '<span style="background:#FBF3DF;color:#9c7a1e;border:1px solid #e6d19a;border-radius:20px;padding:3px 10px;font-size:11px;font-weight:800">بعض</span>'; return '<span style="background:#F7EAEE;color:#b0375e;border:1px solid #e6b9c7;border-radius:20px;padding:3px 10px;font-size:11px;font-weight:800">لم يحاول</span>'; }
  function gridSecBand(t, label, mur, span){ return '<tr><td colspan="' + span + '" style="padding:0"><div style="background:linear-gradient(135deg,' + t.h1 + ',' + t.h2 + ');color:#fff;border-right:7px solid ' + t.gold + ';border-radius:11px;padding:11px 15px;margin:14px 0 4px"><span style="font-weight:800;font-size:15px">' + esc(label) + '</span> <span style="color:' + t.goldSoft + ';font-weight:600;font-size:12.5px">· مربّي الشعبة: ' + esc(mur) + '</span></div></td></tr>'; }
  function gridRow(t, s, subs, num){ var byS = {}; (s.exStates || []).forEach(function(e){ byS[e.sub] = e.state; }); return '<tr><td style="padding:9px 6px;text-align:center;color:' + t.h1 + ';font-weight:800;font-size:12.5px">' + arNum(num) + '</td><td style="padding:9px 10px;font-weight:800;color:#121a24;font-size:13.5px">' + esc(s.name) + '</td>' + subs.map(function(sb){ return gridMark(byS[sb]); }).join("") + '<td style="text-align:center;padding:9px 6px">' + gridBadge(s.status) + '</td></tr>'; }
  /* شبكة التقدّم: كل شعبة تبدأ بصورة جديدة، وصور بحجم معتدل موحّد (نحو ٢٠ صفاً) */
  function progressGridBodies(t){
    var subs = [], seen = {}; MASTER.sections.forEach(function(sec){ (sec.students || []).forEach(function(s){ (s.exStates || []).forEach(function(e){ if (!seen[e.sub]){ seen[e.sub] = 1; subs.push(e.sub); } }); }); });
    var span = subs.length + 3, ORD = { none: 0, some: 1, all: 2 }, PER = 20;
    var thead = '<tr style="background:' + t.head + ';color:#fff;font-size:13px;font-weight:700"><th style="padding:10px 6px">م</th><th style="padding:10px 10px;text-align:right">اسم الطالب</th>' + subs.map(function(sb){ return '<th style="padding:10px 4px">' + esc(sb) + '</th>'; }).join("") + '<th style="padding:10px">الحالة</th></tr>';
    var legend = '<div style="display:flex;gap:16px;justify-content:center;padding:12px;font-size:12.5px;font-weight:600;color:#55616d"><span><b style="color:#0F6E56">✓</b> أكمل المادة</span><span><b style="color:#9c7a1e">◐</b> جزئي</span><span><b style="color:#b0375e">—</b> لم يحاول</span></div>';
    var num = 0, flat = [];
    MASTER.sections.forEach(function(sec){ if (!sec.students.length) return;
      var studs = sec.students.slice().sort(function(a, b){ return (ORD[a.status] - ORD[b.status]) || normAr(a.name).localeCompare(normAr(b.name)); });
      var rows = studs.map(function(s){ num++; return gridRow(t, s, subs, num); });
      for (var i = 0; i < rows.length; i += PER){ flat.push({ label: sec.label, mur: murabbiOf(sec) || "—", first: i === 0, rows: rows.slice(i, i + PER) }); }
    });
    if (!flat.length) return [pageHead(t, "حالة تقدّم الطلاب", 1, 1) + '<div style="padding:14px 20px;background:' + t.soft + '"><p style="text-align:center;padding:16px;font-size:16px">لا يوجد طلاب</p></div>' + repFoot(t, "")];
    var n = flat.length;
    return flat.map(function(pg, idx){
      var lbl = pg.first ? pg.label : pg.label + " (تابع)";
      var band = gridSecBand(t, lbl, pg.mur, span);
      return pageHead(t, "حالة تقدّم الطلاب", idx + 1, n) + '<div style="padding:14px 20px;background:' + t.soft + '"><table style="width:100%;background:#fff;border:1px solid #eef1f5;border-radius:12px;overflow:hidden;border-collapse:collapse">' + thead + band + pg.rows.join("") + '</table>' + (idx === n - 1 ? legend : '') + '</div>' + repFoot(t, "");
    });
  }
  /* إعادة إنتاج «حالة تقدّم الطلاب» بكل الصيغ من التقارير الرسمية */
  function progressExport(){
    var subs = [], seen = {};
    MASTER.sections.forEach(function(sec){ (sec.students || []).forEach(function(s){ (s.exStates || []).forEach(function(e){ if (!seen[e.sub]){ seen[e.sub] = 1; subs.push(e.sub); } }); }); });
    var STW = { done: "تم التسليم", tried: "تمت المحاولة", none: "لا توجد محاولات", na: "غير منطبق" };
    var cols = ["م", "الشعبة", "اسم الطالب"].concat(subs).concat(["الحالة"]);
    var rows = [], i = 0;
    var ORD = { none: 0, some: 1, all: 2 };
    MASTER.sections.forEach(function(sec){ sec.students.slice().sort(function(a, b){ return (ORD[a.status] - ORD[b.status]) || normAr(a.name).localeCompare(normAr(b.name)); }).forEach(function(s){ i++;
      var byS = {}; (s.exStates || []).forEach(function(e){ byS[e.sub] = e.state; });
      var row = { "م": arNum(i), "الشعبة": sec.label, "اسم الطالب": s.name };
      subs.forEach(function(sb){ row[sb] = STW[byS[sb]] || "—"; });
      row["الحالة"] = s.status === "all" ? "أتمّ الجميع" : s.status === "some" ? "أتمّ بعض" : "لم يحاول";
      row.__st = s.status; rows.push(row);
    }); });
    MTAX.reportExport({
      title: "حالة تقدّم الطلاب — " + (schoolName() || "المدرسة"),
      sub: (MASTER.months && MASTER.months.length > 1 ? (MONTH_LABEL[activeMonth()] || "") + " • " : "") + arNum(rows.length) + " طالباً",
      footer: schoolFooter().replace(" • اضغط على رقم الجوال للاتصال", ""),
      cols: cols, rows: rows, perPage: 22, accent: "#0C5847", groupCol: "الشعبة",
      rowColor: function(r){ return r.__st === "all" ? "green" : r.__st === "some" ? "yellow" : "red"; },
      legend: [["green", "أتمّ الجميع"], ["yellow", "أتمّ بعض"], ["red", "لم يحاول"]],
      fileBase: "حالة_التقدم"
    });
  }

  /* =========================================================================
     «مدرستي» — القاعدة المركزية: قاعدة الطلاب + الفصول + المعلمون + دخول المعلم
     ========================================================================= */
  var TEACHERS = DB.get("teachers", []);
  function saveTeachers(){ try { DB.set("teachers", TEACHERS); } catch(e){} }
  function role(){ return PREF.get("role", "manager"); }
  function teacherSecKeys(){ try { return JSON.parse(PREF.get("teacherSecs", "[]")); } catch(e){ return []; } }
  function srvUrl(){ return (window.S && S.server) || (typeof DEFAULT_SERVER !== "undefined" ? DEFAULT_SERVER : ""); }
  function schoolApi(payload){
    var url = srvUrl(); if (!url) return Promise.reject(new Error("لا يوجد خادم مضبوط"));
    return NET.req({ method: "POST", noRetry: true, url: url, json: Object.assign({ school: 1 }, payload) }).then(function(r){
      var b = r && (r.body != null ? r.body : r.json != null ? r.json : r.text); if (b == null) return r; try { return typeof b === "string" ? JSON.parse(b) : b; } catch(e){ return r; }
    });
  }

  function allStudents(){ var out = []; MASTER.sections.forEach(function(sec){ (sec.students || []).forEach(function(s){ out.push({ sec: sec, s: s }); }); }); return out; }
  /* رسالة ولي الأمر الجاهزة حسب حالة الطالب في الشهر النشط */
  var MSG_DEF = {
    none: "عزيزي وليّ أمر الطالب {الاسم الأول} {العائلة}، نلاحظ أنه لم يبدأ الاختبارات بعد. نرجو حثّه على البدء. {المدرسة}",
    some: "عزيزي وليّ أمر الطالب {الاسم الأول} {العائلة}، بقيت عليه اختبارات: {الناقص}. نرجو تذكيره بإكمالها. {المدرسة}",
    all: "عزيزي وليّ أمر الطالب {الاسم الأول} {العائلة}، أتمّ جميع الاختبارات بنجاح. شكراً لمتابعتكم الطيّبة. {المدرسة}",
    unified: "عزيزي وليّ أمر الطالب {الاسم الأول} {العائلة}، بدأ الاختبار الآن، نرجو حثّه على الحل قبل انتهاء الموعد. {المدرسة}",
    thanks: "عزيزي وليّ أمر الطالب {الاسم الأول} {العائلة}، نبارك له إتمام جميع الاختبارات بتفوّق 🌟 شكراً لمتابعتكم ودعمكم. {المدرسة}",
    murabbi: "الأستاذ الفاضل مربّي شعبة {الشعبة}، نشكر جهودكم الطيّبة؛ فقد بلغت نسبة إكمال شعبتكم {النسبة}٪ 🌟 بارك الله فيكم. {المدرسة}"
  };
  var MSG_KINDS = [["unified", "موحّد للجميع"], ["none", "لم يحاول"], ["some", "أتمّوا بعض"], ["all", "أكمل"]];
  var MSG_VARS = ["{الاسم الأول}", "{العائلة}", "{الاسم الكامل}", "{الهوية}", "{اسم المستخدم}", "{كلمة المرور}", "{الناقص}", "{الشعبة}", "{المدرسة}", "{رابط الموديل}"];
  function msgTplText(kind){ return PREF.get("msgTpl_" + kind, MSG_DEF[kind] || ""); }
  function customVars(){ try { return JSON.parse(PREF.get("customVars", "[]")); } catch(e){ return []; } }
  function saveCustomVars(a){ PREF.set("customVars", JSON.stringify(a)); }
  function stuPassword(s){ try { var by = JSON.parse(PREF.get("msgPassBy", "{}")); if (by[s.sid]) return by[s.sid]; } catch(e){} return PREF.get("msgPassAll", ""); }
  function fillMsg(sec, s, tpl){
    var miss = (s.exStates || []).filter(function(e){ return e.state !== ST_DONE && e.state !== ST_NA; }).map(function(e){ return e.sub; }).join("، ") || "—";
    var parts = String(s.name || "").trim().split(/\s+/), first = parts[0] || "", last = parts.slice(1).join(" ");
    var V = { "{الاسم الأول}": first, "{العائلة}": last, "{الاسم الكامل}": s.name || "", "{الهوية}": s.sid || "", "{اسم المستخدم}": s.username || s.sid || "", "{كلمة المرور}": stuPassword(s), "{الناقص}": miss, "{الشعبة}": sec.label || "", "{المدرسة}": schoolName() || "", "{رابط الموديل}": PREF.get("moodleUrl", "") };
    customVars().forEach(function(cv){ if (cv && cv.k) V["{" + cv.k + "}"] = cv.v || ""; });
    var t = tpl || ""; Object.keys(V).forEach(function(k){ t = t.split(k).join(V[k]); }); return t;
  }
  function studentMsg(sec, s){ return fillMsg(sec, s, msgTplText(s.status)); }
  function unifiedMsg(sec, s){ return fillMsg(sec, s, msgTplText("unified")); }
  /* سجلّ المكالمات + تسجيل نتيجة الاتصال */
  function callLog(){ try { return JSON.parse(PREF.get("callLog", "[]")); } catch(e){ return []; } }
  function callResult(sec, s){
    var opts = ["ردّ وتجاوب", "لم يردّ", "مغلق", "وعَد بالحل", "رقم خاطئ", "مشغول"], chosen = "";
    var body = h("div", null, '<p class="mut">نتيجة الاتصال مع ' + esc(s.name) + '</p>');
    var cr = h("div", { class: "row", style: "flex-wrap:wrap;gap:7px;margin:9px 0" });
    opts.forEach(function(o){ var b = h("button", { class: "chip" }, o); b.onclick = function(){ chosen = o; [].forEach.call(cr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; cr.appendChild(b); });
    body.appendChild(cr);
    var note = h("textarea", { rows: 3, placeholder: "ملاحظة (اختياري)", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:9px;font-family:inherit" }); body.appendChild(note);
    modal("نتيجة الاتصال", body, [{ t: "حفظ", pri: true, fn: function(){ var lg = callLog(); lg.push({ sid: s.sid, name: s.name, sec: sec.label, res: chosen || "—", note: note.value.trim(), at: Date.now() }); PREF.set("callLog", JSON.stringify(lg.slice(-500))); if (chosen === "رقم خاطئ") setWrong(s, true); toast("حُفظ في سجلّ المكالمات"); } }, { t: "إلغاء" }]);
  }
  function stBadge(s){ return s.status === "all" ? '<span style="color:#1e7d34">●</span>' : s.status === "some" ? '<span style="color:#9a6a00">◐</span>' : '<span style="color:#c0392b">○</span>'; }
  function callLink(phone){ var p = String(phone || "").split(/[\/،,]/)[0].replace(/\s/g, ""); return p; }
  /* ===== أرقام الهواتف: تطبيع + إزالة تكرار ===== */
  function phDigits(num){ var d = String(num || "").replace(/\D/g, ""); d = d.replace(/^00/, ""); if (d.indexOf("972") === 0) d = d.slice(3); else if (d.indexOf("970") === 0) d = d.slice(3); d = d.replace(/^0+/, ""); return d; }
  function phDisp(num){ var d = phDigits(num); return d ? ("0" + d) : String(num || "").trim(); }
  function rawNums(s){ return phoneStr(s).split(/[\/،,]/).map(function(x){ return x.trim(); }).filter(function(x){ return x && x !== "—"; }); }
  function uniqNums(s){ var seen = {}, out = []; rawNums(s).forEach(function(n){ var d = phDigits(n); if (d && !seen[d]){ seen[d] = 1; out.push(n); } }); return out; }
  function phDispStr(s){ var u = uniqNums(s).map(phDisp); return u.length ? u.join(" / ") : "—"; }
  /* ===== الرقم الخاطئ (لكل رقم) ===== */
  /* موحّد الأسماء المركّبة:
     - المجموعات بين علامتَي تنصيص «...» تُختصر إلى كلمتها الأولى (نجم الدين←نجم، محمد سعيد←محمد)
     - «س الدين» و«بن/ابن» تُزال لاحقتها (نور الدين←نور)
     - «عبد»+اسم إلهي يبدأ بـ«ال» (أو ربه) تُدمج كلمةً واحدة (عبد الرحمن=عبدالرحمن)، وإلا تبقى «عبد» مجرّدة
     - «أبو»+التالي تُدمج (أبو خاطر←أبوخاطر) */
  function nameToks(x){
    var s = String(x == null ? "" : x);
    s = s.replace(/[«"\u201C\u201D\u2018\u2019\u00AB\u00BB]([^«»"\u201C\u201D\u2018\u2019\u00AB\u00BB]*)[»"\u201C\u201D\u2018\u2019\u00AB\u00BB]/g, function(m, inner){ var w = clean(inner).split(/\s+/); return w[0] || ""; });
    var raw = normAr(s).replace(/['`.,\u060C()\[\]{}\-_]/g, " ").split(/\s+/).filter(Boolean);
    var out = [];
    for (var i = 0; i < raw.length; i++){
      var t = raw[i];
      if (t === "الدين" || t === "دين" || t === "بن" || t === "ابن") continue;
      if (t === "عبد"){ var nx = raw[i + 1]; if (nx && (nx === "ربه" || (nx.charAt(0) === "ا" && nx.charAt(1) === "ل"))){ out.push("عبد" + nx); i++; } else out.push("عبد"); continue; }
      if (t === "ابو"){ var nx2 = raw[i + 1]; if (nx2){ out.push("ابو" + nx2); i++; } else out.push("ابو"); continue; }
      out.push(t);
    }
    return out;
  }
  /* مطابقة وحدتَي اسم مع مراعاة «عبد» المجرّدة التي تقبل أي «عبدـ...» */
  function tokEq(a, b){ if (a === b) return true; if (a === "عبد" && b.indexOf("عبد") === 0) return true; if (b === "عبد" && a.indexOf("عبد") === 0) return true; return false; }
  function studKey(s){ return (s.sid || "") + "|" + normAr(s.name); }
  function wrongMap(){ try { return JSON.parse(PREF.get("wrongPhones", "{}")); } catch(e){ return {}; } }
  function saveWrong(w){ PREF.set("wrongPhones", JSON.stringify(w)); }
  function numWrong(s, num){ var w = wrongMap(); if (w[studKey(s)]) return true; return !!w[studKey(s) + "#" + phDigits(num)]; }
  function setNumWrong(s, num, v){ var w = wrongMap(); var k = studKey(s) + "#" + phDigits(num); if (v) w[k] = 1; else delete w[k]; saveWrong(w); }
  function clearWrong(s){ var w = wrongMap(); delete w[studKey(s)]; uniqNums(s).forEach(function(n){ delete w[studKey(s) + "#" + phDigits(n)]; }); saveWrong(w); }
  function setWrong(s, v){ if (v){ var nums = validNumsRaw(s); if (nums.length) setNumWrong(s, nums[0], true); else { var w = wrongMap(); w[studKey(s)] = 1; saveWrong(w); } } else clearWrong(s); }
  function validNumsRaw(s){ return uniqNums(s).filter(function(n){ return !numWrong(s, n); }); }
  function isWrong(s){ return uniqNums(s).length > 0 && validNumsRaw(s).length === 0; }
  /* ===== بحث الأقارب بمنطق العائلة ===== */
  var STOPW = {}; ["محمد", "احمد", "محمود", "عبد", "الله", "عبدالله", "ابو", "ابن", "بن", "ال", "الدين", "ابراهيم"].forEach(function(w){ STOPW[normAr(w)] = 1; });
  var CONN = {}; ["ابو", "ال", "بن", "ابن", "عبد"].forEach(function(w){ CONN[normAr(w)] = 1; });
  function famUnit(toks){ if (!toks.length) return ""; var i = toks.length - 1, fam = toks[i]; if (i > 0 && CONN[toks[i - 1]]) fam = toks[i - 1] + " " + fam; return fam; }
  function meaningfulToks(toks){ return toks.filter(function(t){ return !STOPW[t] && t.length > 1; }); }
  function isSubseq(a, b){ var j = 0; for (var i = 0; i < b.length && j < a.length; i++){ if (tokEq(b[i], a[j])) j++; } return j === a.length; }
  function famEq(a, b){ return tokEq(a, b); }
  function sharedCount(am, bm){ var n = 0; am.forEach(function(tk){ for (var k = 0; k < bm.length; k++){ if (tokEq(tk, bm[k])){ n++; break; } } }); return n; }
  function findRelatives(student){
    var toks = nameToks(student.name); if (toks.length < 2 || !MASTER) return [];
    var fam = famUnit(toks); if (!fam) return [];
    var mine = meaningfulToks(toks).slice(1), out = [];
    MASTER.sections.forEach(function(sec){ fullStuds(sec).forEach(function(o){
      if (o === student || normAr(o.name) === normAr(student.name)) return;
      var ot = nameToks(o.name); if (famUnit(ot) !== fam) return;
      if (isSubseq(toks, ot) || isSubseq(ot, toks)) return;
      var nums = validNumsRaw(o); if (!nums.length) return;
      var om = meaningfulToks(ot).slice(1), shared = 0; mine.forEach(function(tk){ if (om.indexOf(tk) > -1) shared++; });
      out.push({ o: o, sec: sec, ph: nums.map(phDisp).join(" / "), first: nums[0], score: shared });
    }); });
    out.sort(function(a, b){ return b.score - a.score; });
    return out.slice(0, 15);
  }
  function relativeSearch(sec, s){
    var rel = findRelatives(s);
    var body = h("div", null, '<p class="mut">أقارب <b>' + esc(s.name) + '</b> من نفس العائلة ولديهم أرقام:</p>');
    if (!rel.length){ body.appendChild(h("p", { class: "mut" }, "لم أجد أقارب من نفس العائلة بأرقام في المدرسة.")); modal("بحث عن قريب محتمل", body, [{ t: "إغلاق" }]); return; }
    var wrap = h("div", { style: "max-height:56vh;overflow:auto" });
    rel.forEach(function(r){
      var tag = r.score >= 2 ? "قرابة قوية" : r.score >= 1 ? "يشاركه الأب/الجد" : "نفس العائلة";
      var row = h("div", { style: "border:1px solid var(--line);border-radius:10px;padding:9px;margin-bottom:7px" });
      row.innerHTML = '<b style="font-size:13.5px">' + esc(r.o.name) + '</b> <span class="mut" style="font-size:12px">— ' + esc(r.sec.label) + ' • ' + tag + '</span><div dir=ltr style="color:#0F6E56;font-weight:700;font-size:13px;margin-top:2px">' + esc(r.ph) + '</div>';
      var act = h("div", { class: "row", style: "gap:6px;margin-top:6px" });
      act.appendChild(btn("استخدم لهذا الطالب", "sm pri", function(){ MTAX.setFix(s.sid, s.name, r.ph); clearWrong(s); toast("حُفظ الرقم على " + s.name); if (CUR && CUR.s) go(CUR.s, CUR.a); }));
      act.appendChild(btn("واتساب", "sm", function(){ MTAX.waSend(r.first, studentMsg(sec, s)); }));
      act.appendChild(btn("اتصال", "sm", function(){ var u = "tel:" + callLink(r.first); if (window.MTA && MTA.openUrl) MTA.openUrl(u); else window.open(u); }));
      row.appendChild(act); wrap.appendChild(row);
    });
    body.appendChild(wrap); modal("بحث عن قريب محتمل", body, [{ t: "إغلاق" }]);
  }
  /* ===== أضف إلى الواتساب: كل رقم × مقدمتين = جهة مستقلة ===== */
  function addToWhatsapp(sections, fileLabel){
    var lines = [], cnt = 0;
    sections.forEach(function(sec){ (sec.students || []).forEach(function(s){ uniqNums(s).forEach(function(num){ var d = phDigits(num); if (!d) return;
      ["972", "970"].forEach(function(pre){ lines.push("BEGIN:VCARD", "VERSION:3.0", "N:;ط." + (s.name || "") + " " + sec.label + ";;;", "FN:ط." + (s.name || "") + " " + sec.label, "TEL;TYPE=CELL:+" + pre + d, "END:VCARD"); cnt++; }); }); }); });
    if (!cnt){ toast("لا طلاب بأرقام في هذا النطاق"); return; }
    var b64 = btoa(unescape(encodeURIComponent(lines.join("\r\n"))));
    if (window.MTA && MTA.saveFile){ MTA.saveFile(safeFile("جهات_" + (fileLabel || "الطلاب")) + ".vcf", "text/vcard", b64); modal("تم إنشاء جهات الاتصال", h("div", null, '<p class="mut">حُفظ ملف <b>' + arNum(cnt) + '</b> جهة اتصال في التنزيلات. كل رقم بمقدمة مستقلة (972 و970) كجهة منفصلة؛ افتح الملف واختر «استيراد» ليظهروا في هاتفك وواتسابك.</p>'), [{ t: "حسناً" }]); }
    else toast("التصدير يعمل داخل التطبيق");
  }
  /* ===== إزالة التكرار: دمج الاسم المختصر في الكامل ===== */
  function dedupeStudents(){ if (!MASTER) return 0; var removed = 0;
    MASTER.sections.forEach(function(sec){ var arr = sec.students || [];
      for (var i = 0; i < arr.length; i++){ if (!arr[i]) continue; var ti = nameToks(arr[i].name);
        for (var j = 0; j < arr.length; j++){ if (i === j || !arr[j]) continue; var tj = nameToks(arr[j].name);
          if (tj.length <= ti.length && isSubseq(tj, ti) && tj[0] === ti[0] && famUnit(tj) === famUnit(ti)){
            if (!arr[i].sid && arr[j].sid) arr[i].sid = arr[j].sid;
            var pj = phoneStr(arr[j]); if (pj && pj !== "—"){ var pi = phoneStr(arr[i]); if (!pi || pi === "—") try { MTAX.setFix(arr[i].sid, arr[i].name, pj); } catch(e){} }
            if (arr[j].exByMonth){ arr[i].exByMonth = arr[i].exByMonth || {}; for (var m in arr[j].exByMonth){ if (!arr[i].exByMonth[m]) arr[i].exByMonth[m] = arr[j].exByMonth[m]; } }
            if (arr[i].status === "none" && arr[j].status && arr[j].status !== "none") arr[i].status = arr[j].status;
            arr[j] = null; removed++;
          }
        }
      }
      sec.students = arr.filter(Boolean);
    });
    if (removed){ try { applyMonth(); } catch(e){} saveMaster(); }
    return removed;
  }
  function studentsWithoutPhone(){ var out = []; (MASTER ? MASTER.sections : []).forEach(function(sec){ (sec.students || []).forEach(function(s){ if (!uniqNums(s).length) out.push({ s: s, sec: sec }); }); }); return out; }
  function noPhoneList(){
    if (!MASTER){ alert("لا كشوف."); return; }
    var list = studentsWithoutPhone();
    var body = h("div", null, '<p class="mut">' + (list.length ? arNum(list.length) + " طالباً بلا رقم مخزّن — أضف رقماً لكلٍّ:" : "كل الطلاب لهم أرقام 🎉") + '</p>');
    var cur = null;
    list.forEach(function(it){
      if (it.sec !== cur){ cur = it.sec; body.appendChild(h("div", { style: "font-weight:800;margin:9px 0 3px;color:#1F3A63" }, it.sec.label)); }
      var row = h("div", { style: "display:flex;gap:7px;align-items:center;margin:4px 0;border-bottom:1px solid #eef1f5;padding-bottom:6px" });
      row.appendChild(h("div", { style: "flex:1;font-size:14px;font-weight:600" }, esc(it.s.name)));
      var inp = h("input", { type: "tel", inputmode: "numeric", placeholder: "05xxxxxxxx", style: "width:135px;border:1px solid var(--line);border-radius:8px;padding:7px;direction:ltr" });
      row.appendChild(inp);
      row.appendChild(btn("حفظ", "sm pri", function(){ var v = String(inp.value || "").replace(/\s/g, ""); if (v.replace(/\D/g, "").length < 6){ toast("رقم غير صالح"); return; } try { MTAX.setFix(it.s.sid, it.s.name, v); } catch(e){} row.style.opacity = .5; inp.disabled = true; this.disabled = true; toast("حُفظ"); }));
      body.appendChild(row);
    });
    modal("طلاب بلا أرقام (" + arNum(list.length) + ")", body, [{ t: "إغلاق", fn: function(){ drawAdmin(); } }]);
  }
  function clearPhones(){ if (!confirm("تصفير كل أرقام الطلاب؟")) return; MTAX.phoneFix = {}; MTAX.savePhoneFix(); PREF.set("wrongPhones", "{}"); toast("صُفّرت الأرقام"); drawAdmin(); }
  function clearMurabbiAll(){ if (!confirm("تصفير المربّين وأرقامهم؟")) return; Object.keys(MURABBI).forEach(function(k){ delete MURABBI[k]; }); Object.keys(MURABBI_PH).forEach(function(k){ delete MURABBI_PH[k]; }); saveMurabbi(); saveMurabbiPh(); toast("صُفّر المربّون"); drawAdmin(); }
  function clearTeachersAll(){ if (!confirm("تصفير المعلمين وأكوادهم؟")) return; TEACHERS.length = 0; saveTeachers(); toast("صُفّر المعلمون"); drawAdmin(); }
  function clearStudentsAll(){ if (!confirm("حذف كل الطلاب والاختبارات؟")) return; MASTER = null; try { DB.set("statusMaster", null); } catch(e){} SNAPS.length = 0; saveSnaps(); toast("حُذفت الكشوف"); drawAdmin(); }
  function resetAllData(){ if (!confirm("إعادة ضبط كامل: حذف الطلاب والأرقام والمربّين والمعلمين؟ (تبقى إعداداتك)")) return; MASTER = null; try { DB.set("statusMaster", null); } catch(e){} SNAPS.length = 0; saveSnaps(); MTAX.phoneFix = {}; MTAX.savePhoneFix(); PREF.set("wrongPhones", "{}"); Object.keys(MURABBI).forEach(function(k){ delete MURABBI[k]; }); Object.keys(MURABBI_PH).forEach(function(k){ delete MURABBI_PH[k]; }); saveMurabbi(); saveMurabbiPh(); TEACHERS.length = 0; saveTeachers(); toast("تمّت إعادة الضبط الكامل"); drawAdmin(); }
  function dataToolsMenu(){
    modal("البيانات والتصفير", h("div", null, '<p class="mut">تصفير قاعدة محدّدة أو الكل. إعداداتك (المدرسة/القوالب) تبقى.</p>'), [
      { t: "📵 طلاب بلا أرقام" + (studentsWithoutPhone().length ? " (" + arNum(studentsWithoutPhone().length) + ")" : ""), pri: true, fn: noPhoneList },
      { t: "🔎 مطابقة أرقام لم تُطابَق" + (UNMATCHED.filter(function(u){ return !u._done; }).length ? " (" + arNum(UNMATCHED.filter(function(u){ return !u._done; }).length) + ")" : ""), fn: matchUnmatchedScreen },
      { t: "صفّر الهواتف", fn: clearPhones }, { t: "صفّر المربّين", fn: clearMurabbiAll },
      { t: "صفّر المعلمين", fn: clearTeachersAll }, { t: "صفّر الطلاب والاختبارات", fn: clearStudentsAll },
      { t: "إعادة ضبط كامل", fn: resetAllData }, { t: "إغلاق" }
    ]);
  }
  /* ===== التنسيقات الفاخرة الخمسة ===== */
  var REPORT_THEMES = {
    royal:    { name: "ملكي",    h1: "#16233f", h2: "#0c152b", gold: "#C9A24A", goldSoft: "#ead18a", head: "#16233f", stripe: "#f3f4f8", foot: "#0c152b", soft: "#f4f6fb" },
    emerald:  { name: "زمرّدي",  h1: "#0f6e56", h2: "#0a5341", gold: "#C9A24A", goldSoft: "#e8d49a", head: "#0f6e56", stripe: "#f1f7f4", foot: "#0a5341", soft: "#f1f8f5" },
    burgundy: { name: "عنابي",   h1: "#7a2340", h2: "#58182e", gold: "#D4A373", goldSoft: "#ecc9a9", head: "#7a2340", stripe: "#faf2f5", foot: "#58182e", soft: "#faf3f6" },
    platinum: { name: "بلاتيني", h1: "#334155", h2: "#1e293b", gold: "#94a3b8", goldSoft: "#cbd5e1", head: "#334155", stripe: "#f1f5f9", foot: "#1e293b", soft: "#f3f6f9" },
    sand:     { name: "صحراوي",  h1: "#8a5a2b", h2: "#6b4420", gold: "#C9A24A", goldSoft: "#e6c48a", head: "#8a5a2b", stripe: "#f8f1e6", foot: "#6b4420", soft: "#faf5ec" }
  };
  function RTheme(opts){ var k = (opts && opts.theme) || PREF.get("repTheme2", "royal"); return REPORT_THEMES[k] || REPORT_THEMES.royal; }
  function repCrest(c){ return '<svg width="30" height="30" viewBox="0 0 24 24"><path fill="' + c + '" d="M12 2l2.5 6.5L21 9l-5 4.5L17.5 21 12 17l-5.5 4L8 13.5 3 9l6.5-.5z"/></svg>'; }
  function repHead(t, title, sub){
    return '<div style="background:linear-gradient(135deg,' + t.h1 + ',' + t.h2 + ');color:#fff;padding:26px 30px 18px">' +
      '<table style="width:100%"><tr><td style="width:36px;vertical-align:middle">' + repCrest(t.gold) + '</td>' +
      '<td style="vertical-align:middle"><div style="font-size:13px;opacity:.9">' + esc(schoolName() || "") + '</div>' +
      '<div style="font-size:25px;font-weight:800;margin-top:2px">' + esc(title) + '</div></td></tr></table>' +
      (sub ? '<div style="font-size:14px;opacity:.92;margin-top:6px">' + sub + '</div>' : '') +
      '<div style="height:4px;background:linear-gradient(90deg,' + t.gold + ',' + t.goldSoft + ',' + t.gold + ');margin-top:14px;border-radius:2px"></div></div>';
  }
  function repFoot(t, mid){ return (mid ? '<div style="text-align:center;color:' + t.h1 + ';font-weight:700;font-size:13.5px;padding:10px 8px">' + esc(mid) + '</div>' : '') + '<div style="background:' + t.foot + ';color:#fff;text-align:center;padding:12px;font-size:12.5px">' + esc(schoolName() || "") + ' · ' + new Date().toLocaleDateString("ar") + '</div>'; }
  function repTiles(cells){ return '<table style="width:100%;border-collapse:separate;border-spacing:10px 0;margin-bottom:16px"><tr>' + cells.map(function(c){ return '<td width="' + Math.floor(100 / cells.length) + '%" style="background:' + c[2] + ';border-radius:14px;padding:14px 4px;text-align:center"><div style="font-size:25px;font-weight:800;color:' + c[3] + '">' + c[0] + '</div><div style="font-size:11.5px;color:#55616d">' + c[1] + '</div></td>'; }).join("") + '</tr></table>'; }
  function repCats(none, some, all, t){ function cell(n, l, bg){ return '<td width="33%" style="background:' + bg + ';border-radius:14px;padding:14px;color:#fff;text-align:center"><div style="font-size:24px;font-weight:800">' + arNum(n) + '</div><div style="font-size:11.5px;opacity:.95">' + l + '</div></td>'; } return '<table style="width:100%;border-collapse:separate;border-spacing:9px 0;margin-bottom:18px"><tr>' + cell(none, "لم يحاولوا", "#b0375e") + cell(some, "أتمّوا بعض", t.gold === "#94a3b8" ? "#8a94a3" : "#C9A24A") + cell(all, "أكملوا الجميع", "#0F6E56") + '</tr></table>'; }
  function missStr(s){ return (s.exStates || []).filter(function(e){ return e.state !== ST_DONE && e.state !== ST_NA; }).map(function(e){ return e.sub; }).join("، ") || "—"; }
  function mkItems(list){ return list.map(function(s){ return { stu: s, label: s.name }; }); }
  /* ===== أشرطة فواصل ملوّنة + صفوف ===== */
  function catBand(title, color){ return '<div style="background:' + color + ';color:#fff;font-weight:800;font-size:15.5px;padding:10px 16px;border-radius:12px;margin:18px 0 8px;box-shadow:0 2px 7px rgba(0,0,0,.14)">' + title + '</div>'; }
  function secBand(t, label, mur){ return '<div style="background:linear-gradient(135deg,' + t.h1 + ',' + t.h2 + ');color:#fff;padding:13px 16px;border-radius:14px;margin:26px 0 8px;border-right:7px solid ' + t.gold + '"><div style="font-size:18px;font-weight:800">' + esc(label) + '</div><div style="font-size:12.5px;opacity:.9;margin-top:2px">مربّي الشعبة: ' + esc(mur) + '</div></div>'; }
  function stuRowHtml(s, label, showMiss, hide){
    var miss = (showMiss && s.status === "some") ? ' <span style="color:#9a6a00;font-size:13px;font-weight:700">(' + esc(missStr(s)) + ')</span>' : '';
    var ph = "";
    if (!hide){ var u = uniqNums(s).map(phDisp); ph = u.length ? '<span dir="ltr" style="color:#1669c0;font-size:13px;font-weight:700">' + esc(u.join(" / ")) + '</span>' : '<span style="color:#b0375e;font-size:13px;font-weight:700">بلا رقم</span>'; }
    return '<div style="font-size:15px;padding:8px 4px;border-bottom:1px solid #eef1f5;display:flex;justify-content:space-between;align-items:center;gap:8px"><span style="font-weight:800;color:#121a24">' + esc(label) + miss + '</span><span style="white-space:nowrap">' + ph + '</span></div>';
  }
  /* ===== ترقيم الصفحات ===== */
  function pageHead(t, title, pageNo, total){ return '<div style="background:linear-gradient(135deg,' + t.h1 + ',' + t.h2 + ');color:#fff;padding:16px 26px"><table style="width:100%"><tr><td style="width:36px;vertical-align:middle">' + repCrest(t.gold) + '</td><td style="vertical-align:middle"><div style="font-size:12px;opacity:.9">' + esc(schoolName() || "") + '</div><div style="font-size:19px;font-weight:800;margin-top:1px">' + esc(title) + '</div></td>' + (total > 1 ? '<td style="text-align:left;font-size:13px;opacity:.92;white-space:nowrap;vertical-align:middle">صفحة ' + arNum(pageNo) + ' / ' + arNum(total) + '</td>' : '') + '</tr></table><div style="height:3px;background:linear-gradient(90deg,' + t.gold + ',' + t.goldSoft + ',' + t.gold + ');margin-top:10px;border-radius:2px"></div></div>'; }
  function paginate(segs, budget, top, topCost){
    var pages = [], cur = [], used = 0;
    if (top){ cur.push(top); used = topCost || 0; }
    for (var i = 0; i < segs.length; i++){ var s = segs[i];
      if (s.type === "band" || s.type === "section"){ var nx = segs[i + 1]; var need = s.cost + (nx ? nx.cost : 0); if (used + need > budget && cur.length){ pages.push(cur.join("")); cur = []; used = 0; } }
      else { if (used + s.cost > budget && cur.length){ pages.push(cur.join("")); cur = []; used = 0; } }
      cur.push(s.html); used += s.cost;
    }
    if (cur.length) pages.push(cur.join(""));
    return pages.length ? pages : [top || ""];
  }
  function contHead(t, label, pageNo, total){ return '<div style="background:' + t.soft + ';border-right:8px solid ' + t.gold + ';padding:15px 22px"><table style="width:100%"><tr><td style="vertical-align:middle"><span style="font-size:23px;font-weight:800;color:' + t.h1 + '">تابع — ' + esc(label) + '</span></td>' + (total > 1 ? '<td style="text-align:left;font-size:13px;color:#7a8694;white-space:nowrap;vertical-align:middle">صفحة ' + arNum(pageNo) + ' / ' + arNum(total) + '</td>' : '') + '</tr></table></div>'; }
  /* الترويسة الكاملة في أول صفحة، و«تابع ‹الشعبة›» في صفحات التكملة، والتذييل في آخر صفحة */
  function wrapBodies(t, title, contLabel, footMid, pages){ var n = pages.length; return pages.map(function(content, i){ var hd = i === 0 ? pageHead(t, title, 1, n) : contHead(t, contLabel || title, i + 1, n); return hd + '<div style="padding:18px 26px;background:' + t.soft + '">' + content + '</div>' + repFoot(t, i === n - 1 ? footMid : ""); }); }
  /* ===== بناء مقاطع تقرير الشعبة ===== */
  function segsSection(sec, t, hide){
    var st = stats(sec), rows = schoolRows(), rank = 0; for (var i = 0; i < rows.length; i++){ if (rows[i]["الشعبة"] === sec.label){ rank = i + 1; break; } }
    var none = sec.students.filter(function(s){ return s.status === "none"; }), some = sec.students.filter(function(s){ return s.status === "some"; });
    var mur = murabbiOf(sec) || "—", exl = (MASTER.months && MASTER.months.length > 1) ? (monLabel(activeMonth()) || "") : "";
    var subLine = (exl ? esc(exl) + ' · ' : '') + 'مربّي الشعبة: ' + esc(mur);
    var top = '<div style="font-size:13.5px;color:#55616d;margin-bottom:10px">' + subLine + '</div>' +
      repTiles([[arNum(st.comp) + "٪", "الإكمال", "#E3F4EE", "#0F6E56"], [arNum(st.att) + "٪", "المحاولة", "#E7ECF5", "#1F3A63"], [rank ? arNum(rank) : "—", "الترتيب", "#F7EFD9", "#9c7a1e"], [arNum(sec.students.length), "الطلاب", "#EDEBFA", "#534AB7"]]) +
      repCats(none.length, some.length, sec.students.length - none.length - some.length, t);
    var segs = [];
    if (none.length){ segs.push({ type: "band", cost: 2.3, html: catBand("بحاجة متابعة — لم يحاولوا (" + arNum(none.length) + ")", "#b0375e") }); none.forEach(function(s){ segs.push({ type: "row", cost: 1, html: stuRowHtml(s, s.name, false, hide) }); }); }
    if (some.length){ segs.push({ type: "band", cost: 2.3, html: catBand("أتمّوا بعض المواد — والمتبقّي عليهم (" + arNum(some.length) + ")", "#9a6a00") }); some.forEach(function(s){ segs.push({ type: "row", cost: 1, html: stuRowHtml(s, s.name, true, hide) }); }); }
    if (!none.length && !some.length) segs.push({ type: "row", cost: 1, html: '<p style="color:#0F6E56;text-align:center;padding:16px;font-size:16px;font-weight:700">كل الطلاب أكملوا جميع المواد 🎉</p>' });
    return { top: top, topCost: 14, segs: segs, title: "تقرير متابعة الشعبة — " + sec.label, footMid: "مربّي الشعبة: " + mur };
  }
  function sectionBodies(sec, t, hide){ var sp = segsSection(sec, t, hide); return wrapBodies(t, sp.title, sec.label, sp.footMid, paginate(sp.segs, 26, sp.top, sp.topCost)); }
  function sectionOneHtml(sec, t, hide){ var sp = segsSection(sec, t, hide); var content = sp.top + sp.segs.map(function(s){ return s.html; }).join(""); return repShell(t, pageHead(t, sp.title, 1, 1) + '<div style="padding:18px 26px;background:' + t.soft + '">' + content + '</div>' + repFoot(t, sp.footMid)); }
  /* ===== التقرير الشامل: كل شعبة تبدأ بصفحة جديدة (لم يحاولوا + أتمّوا بعض) ===== */
  function comprehensiveBodies(t, hide){
    var units = [];
    MASTER.sections.forEach(function(sec){
      var none = sec.students.filter(function(s){ return s.status === "none"; }), some = sec.students.filter(function(s){ return s.status === "some"; });
      if (!none.length && !some.length) return;
      var segs = [{ type: "section", cost: 3.5, html: secBand(t, sec.label, murabbiOf(sec) || "—") }];
      if (none.length){ segs.push({ type: "band", cost: 2.3, html: catBand("لم يحاولوا (" + arNum(none.length) + ")", "#b0375e") }); none.forEach(function(s){ segs.push({ type: "row", cost: 1, html: stuRowHtml(s, s.name, false, hide) }); }); }
      if (some.length){ segs.push({ type: "band", cost: 2.3, html: catBand("أتمّوا بعض المواد — والمتبقّي عليهم (" + arNum(some.length) + ")", "#9a6a00") }); some.forEach(function(s){ segs.push({ type: "row", cost: 1, html: stuRowHtml(s, s.name, true, hide) }); }); }
      units.push({ label: sec.label, pages: paginate(segs, 26, null, 0) });
    });
    if (!units.length) return [pageHead(t, "التقرير الشامل", 1, 1) + '<div style="padding:18px 26px;background:' + t.soft + '"><p style="text-align:center;padding:16px;font-size:16px">لا يوجد طلاب في هاتين الفئتين 🎉</p></div>' + repFoot(t, "")];
    var flat = []; units.forEach(function(u){ u.pages.forEach(function(content, i){ flat.push({ content: content, first: i === 0, label: u.label }); }); });
    var n = flat.length;
    return flat.map(function(pg, idx){ var hd = pg.first ? pageHead(t, "التقرير الشامل", idx + 1, n) : contHead(t, pg.label, idx + 1, n); return hd + '<div style="padding:18px 26px;background:' + t.soft + '">' + pg.content + '</div>' + repFoot(t, idx === n - 1 ? "" : ""); });
  }
  /* ===== تقرير نسب المعلمين: جدول الترتيب فقط ===== */
  function rankingBodies(t){
    var rows = schoolRows(), tot = schoolTotals(), per = 24, chunks = [];
    for (var i = 0; i < rows.length; i += per) chunks.push(rows.slice(i, i + per));
    if (!chunks.length) chunks = [[]];
    var n = chunks.length;
    var head = '<tr style="background:' + t.head + ';color:#fff;font-size:12px"><th style="padding:8px 6px">م</th><th style="padding:8px 10px;text-align:right">الشعبة</th><th style="padding:8px">مربّي الشعبة</th><th style="padding:8px">الطلاب</th><th style="padding:8px">المحاولة</th><th style="padding:8px">الإكمال</th></tr>';
    return chunks.map(function(ch, ci){
      var body = "";
      if (ci === 0) body += repTiles([[arNum(tot.comp) + "٪", "الإكمال", "#E3F4EE", "#0F6E56"], [arNum(tot.att) + "٪", "المحاولة", "#E7ECF5", "#1F3A63"], [arNum(tot.all), "أكملوا", "#F7EFD9", "#9c7a1e"], [arNum(tot.total), "الطلاب", "#EDEBFA", "#534AB7"]]) + '<div style="font-size:15.5px;font-weight:800;color:' + t.h1 + ';margin-bottom:7px">ترتيب الشعب حسب نسبة الإكمال</div>';
      var trs = ch.map(function(r, k){ var idx = ci * per + k; return '<tr style="background:' + (idx % 2 ? t.stripe : '#fff') + '"><td style="padding:7px 6px;text-align:center;font-weight:700;color:' + t.h1 + ';font-size:12px">' + arNum(idx + 1) + '</td><td style="padding:7px 10px;font-weight:700;color:#17202a;font-size:12.5px">' + esc(r["الشعبة"]) + '</td><td style="padding:7px 8px;color:#5b6773;font-size:12px">' + esc(r["مربي الشعبة"]) + '</td><td style="padding:7px;text-align:center;font-size:12px">' + r["عدد الطلاب"] + '</td><td style="padding:7px;text-align:center;font-size:12px">' + r["نسبة المحاولة"] + '</td><td style="padding:7px;text-align:center;font-weight:800;color:' + t.h1 + ';font-size:12.5px">' + r["نسبة الإكمال"] + '</td></tr>'; }).join("");
      var totRow = (ci === n - 1) ? '<tr style="background:' + t.foot + ';color:#fff;font-weight:800;font-size:12.5px"><td></td><td style="padding:8px 10px">المدرسة</td><td></td><td style="padding:8px;text-align:center">' + arNum(tot.total) + '</td><td style="padding:8px;text-align:center">' + arNum(tot.att) + '٪</td><td style="padding:8px;text-align:center">' + arNum(tot.comp) + '٪</td></tr>' : '';
      body += '<table style="width:100%;border-collapse:collapse;background:#fff;border:1px solid #eef1f5;border-radius:12px;overflow:hidden">' + head + trs + totRow + '</table>';
      return pageHead(t, "تقرير نسب المعلمين", ci + 1, n) + '<div style="padding:18px 26px;background:' + t.soft + '">' + body + '</div>' + repFoot(t, "");
    });
  }
  /* ===== نافذة التصدير الموحّدة (تنسيق + أرقام → صورة/PDF/إكسل) ===== */
  function unifiedExport(cfg){
    var theme = PREF.get("repTheme2", "royal"), hide = false;
    var body = h("div", null, '<p class="mut">اختر التنسيق ثم الصيغة.</p>');
    var cr = h("div", { class: "row", style: "flex-wrap:wrap;gap:7px;margin:6px 0 10px" });
    Object.keys(REPORT_THEMES).forEach(function(k){ var th = REPORT_THEMES[k]; var b = h("button", { class: "chip" + (theme === k ? " on" : ""), style: "border:2px solid " + th.h1 + ";color:" + th.h1 }, th.name); b.onclick = function(){ theme = k; [].forEach.call(cr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; cr.appendChild(b); });
    body.appendChild(cr);
    if (cfg.phones !== false){ var chk = h("label", { style: "display:flex;align-items:center;gap:8px;font-size:14px;margin-bottom:4px" }); var cb = h("input", { type: "checkbox" }); cb.onchange = function(){ hide = cb.checked; }; chk.appendChild(cb); chk.appendChild(document.createTextNode("بلا أرقام (حذف أعمدة الهاتف)")); body.appendChild(chk); }
    var acts = [
      { t: "🖼️ صورة", pri: true, fn: function(){ PREF.set("repTheme2", theme); var t = REPORT_THEMES[theme]; MTAX.pagedImages(cfg.bodies(t, hide).map(function(b){ return repShell(t, b); }), safeFile(cfg.baseName), cfg.title, 1240); } },
      { t: "📄 PDF", fn: function(){ PREF.set("repTheme2", theme); var t = REPORT_THEMES[theme]; var bs = cfg.bodies(t, hide); var html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '<style>@page{size:A4;margin:0}*{box-sizing:border-box;font-family:sans-serif}body{margin:0}table{border-collapse:collapse}</style></head><body>' + bs.map(function(b, i){ return '<div style="page-break-after:' + (i < bs.length - 1 ? 'always' : 'auto') + '">' + b + '</div>'; }).join("") + '</body></html>'; MTAX.makePdf(html, cfg.baseName, cfg.title); } }
    ];
    if (cfg.excel) acts.push({ t: "📊 إكسل", fn: function(){ cfg.excel(hide); } });
    acts.push({ t: "إغلاق" });
    modal(cfg.title, body, acts);
  }
  /* توافق مع نداءات قديمة */
  function premiumReportInner(sec, opts){ opts = opts || {}; var t = RTheme(opts); var sp = segsSection(sec, t, !!opts.hidePhones); return pageHead(t, sp.title, 1, 1) + '<div style="padding:18px 26px;background:' + t.soft + '">' + sp.top + sp.segs.map(function(s){ return s.html; }).join("") + '</div>' + repFoot(t, sp.footMid); }
  function premiumReportHtml(sec, opts){ return repShell(RTheme(opts), premiumReportInner(sec, opts)); }
  function certDesignPicker(){
    var cur = PREF.get("certDesign", "book");
    var body = h("div", null, '<p class="mut">اختر تصميم الشهادة بزخارف العلم:</p>');
    var cr = h("div", { class: "row", style: "flex-wrap:wrap;gap:8px;margin-top:6px" });
    var D = MTAX.CERT_DESIGNS || { book: "كتاب المعرفة", tools: "أدوات العلم", books: "كتب وريشة" };
    Object.keys(D).forEach(function(k){ var b = h("button", { class: "chip" + (cur === k ? " on" : "") }, D[k]); b.onclick = function(){ cur = k; [].forEach.call(cr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; cr.appendChild(b); });
    body.appendChild(cr);
    modal("تصميم الشهادة", body, [{ t: "حفظ", pri: true, fn: function(){ PREF.set("certDesign", cur); toast("حُفظ تصميم الشهادة"); } }, { t: "إغلاق" }]);
  }
  function premiumExport(htmlFn, baseName, title){
    var theme = PREF.get("repTheme2", "royal"), hide = false;
    var body = h("div", null, '<p class="mut">اختر التنسيق الفاخر، وأظهر الأرقام أو أخفها.</p>');
    var cr = h("div", { class: "row", style: "flex-wrap:wrap;gap:7px;margin:8px 0" });
    Object.keys(REPORT_THEMES).forEach(function(k){ var th = REPORT_THEMES[k]; var b = h("button", { class: "chip" + (theme === k ? " on" : ""), style: "border:2px solid " + th.h1 + ";color:" + th.h1 }, th.name); b.onclick = function(){ theme = k; [].forEach.call(cr.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); }; cr.appendChild(b); });
    body.appendChild(cr);
    var chk = h("label", { style: "display:flex;align-items:center;gap:8px;font-size:14px;margin-top:6px" });
    var cb = h("input", { type: "checkbox" }); cb.onchange = function(){ hide = cb.checked; }; chk.appendChild(cb); chk.appendChild(document.createTextNode("بلا أرقام (حذف عمود الهاتف)")); body.appendChild(chk);
    modal(title || "تصدير فاخر", body, [
      { t: "🖼️ صورة", pri: true, fn: function(){ PREF.set("repTheme2", theme); MTAX.pagedImages([htmlFn({ theme: theme, hidePhones: hide })], safeFile(baseName), title || baseName, 1240); } },
      { t: "إغلاق" }
    ]);
  }
  function repShell(t, inner){ return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' + MTAX.VIEWPORT + '<style>*{margin:0;box-sizing:border-box;font-family:sans-serif}table{border-collapse:collapse}</style></head><body style="margin:0;background:#fff;width:100%">' + inner + '</body></html>'; }
  function stuActions(sec, s){
    var t = h("div", { class: "row", style: "gap:5px;flex-wrap:wrap;margin-top:4px" });
    t.appendChild(btn("نسخ", "sm", function(){ var info = s.name + " — " + sec.label + " — " + phDispStr(s) + "\n" + studentMsg(sec, s); if (MTAX.copy(info)) toast("نُسخ"); }));
    t.appendChild(btn("✎ تعديل الرقم", "sm", function(){ MTAX.editPhone(s.sid, s.name, function(){ queuePhonePending(s, sec); if (CUR && CUR.s) go(CUR.s, CUR.a); }); }));
    var nums = validNumsRaw(s), multi = nums.length > 1;
    if (nums.length){
      nums.forEach(function(num, idx){ var lbl = multi ? " " + arNum(idx + 1) : "", step = 0;
        t.appendChild(btn("واتساب" + lbl, "sm pri", function(){ var base = MTAX.waPrefix(); var pre = (step % 2 === 0) ? base : (base === "972" ? "970" : "972"); step++; MTAX.waSend(num, studentMsg(sec, s), pre); toast("فُتح بمقدمة +" + pre + (step === 1 ? " — اضغط ثانيةً للأخرى" : "")); }));
        t.appendChild(btn("SMS" + lbl, "sm", function(){ var u = "sms:" + phDisp(num) + "?body=" + encodeURIComponent(studentMsg(sec, s)); if (window.MTA && MTA.openUrl) MTA.openUrl(u); else window.open(u); }));
        t.appendChild(btn("اتصال" + lbl, "sm", function(){ var u = "tel:" + callLink(phDisp(num)); if (window.MTA && MTA.openUrl) MTA.openUrl(u); else window.open(u); callResult(sec, s); }));
        t.appendChild(btn((multi ? "✗ خاطئ" + lbl : "رقم خاطئ"), "sm", function(){ setNumWrong(s, num, true); toast("عُلّم الرقم " + phDisp(num) + " خاطئاً"); if (CUR && CUR.s) go(CUR.s, CUR.a); }));
      });
    } else {
      var had = uniqNums(s).length > 0;
      t.appendChild(h("span", { class: "mut", style: "font-size:12px;align-self:center" }, had ? "كل الأرقام خاطئة" : "بلا رقم"));
      t.appendChild(btn("🔎 بحث عن قريب", "sm pri", function(){ relativeSearch(sec, s); }));
      if (had) t.appendChild(btn("إلغاء الخطأ", "sm", function(){ clearWrong(s); if (CUR && CUR.s) go(CUR.s, CUR.a); }));
    }
    return t;
  }
  function stuRow(sec, s, showSec){
    var card = h("div", { class: "det", style: "padding:8px 10px;margin-bottom:6px" });
    var miss = (s.exStates || []).filter(function(e){ return e.state !== ST_DONE && e.state !== ST_NA; }).map(function(e){ return e.sub; });
    var sub = s.status === "all" ? "أتمّ الجميع" : s.status === "some" ? ("ناقص: " + (miss.join("، ") || "—")) : "لم يحاول";
    card.innerHTML = '<div style="font-weight:700;font-size:14px">' + stBadge(s) + ' ' + esc(s.name) + (showSec ? ' <span class="mut" style="font-size:12px">— ' + esc(sec.label) + '</span>' : '') + '</div><div class="mut" style="font-size:12.5px">' + esc(sub) + ' • ' + esc(phDispStr(s)) + (isWrong(s) ? ' <span style="color:#b0375e">(خاطئ)</span>' : '') + '</div>';
    card.appendChild(stuActions(sec, s));
    return card;
  }

  /* قاعدة الطلاب المركزية: بحث + تعديل + نسخ + رسائل فردية */
  SCREENS.studentdb = function(){
    $("ttl").textContent = "قاعدة الطلاب";
    var m = $("main"); m.innerHTML = "";
    if (!MASTER){ m.appendChild(h("div", { class: "card" }, '<p class="mut">استورد كشفاً أولاً من قسم المدير.</p>')); return; }
    var all = allStudents();
    if (role() === "teacher"){ var mineKeys = teacherSecKeys(); all = all.filter(function(o){ return mineKeys.indexOf(ckOf(o.sec)) > -1; }); }
    var c = h("div", { class: "card" }, '<h2>بحث في طلاب شعبي (' + arNum(all.length) + ')</h2>');
    var inp = h("input", { placeholder: "اكتب اسماً أو رقم هوية أو شعبة…", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:10px" });
    c.appendChild(inp);
    var list = h("div", { style: "margin-top:8px" });
    c.appendChild(list); m.appendChild(c);
    function draw(){ var q = normAr(inp.value.trim()), qd = digits(inp.value); list.innerHTML = "";
      var res = all.filter(function(o){ if (!q && !qd) return true; return (q && normAr(o.s.name).indexOf(q) > -1) || (q && normAr(o.sec.label).indexOf(q) > -1) || (qd && String(o.s.sid || "").indexOf(qd) > -1); }).slice(0, 120);
      if (!res.length){ list.appendChild(h("p", { class: "mut" }, "لا نتائج")); return; }
      res.forEach(function(o){ list.appendChild(stuRow(o.sec, o.s, true)); });
      if (res.length === 120) list.appendChild(h("p", { class: "mut", style: "text-align:center" }, "أول ١٢٠ نتيجة — ضيّق البحث"));
    }
    inp.oninput = draw; draw();
    var back = h("div", { class: "card" }); back.appendChild(btn("رجوع", "wide", function(){ go(role() === "teacher" ? "myschool" : "admin"); })); m.appendChild(back);
  };

  /* الفصول: اختيار صف وشعبة من قائمة منسدلة ثم فتح الشعبة */
  SCREENS.classes = function(){
    $("ttl").textContent = "الفصول الدراسية";
    var m = $("main"); m.innerHTML = "";
    if (!MASTER){ m.appendChild(h("div", { class: "card" }, '<p class="mut">استورد كشفاً أولاً.</p>')); return; }
    var mine = role() === "teacher" ? teacherSecKeys() : null;
    var secs = MASTER.sections.filter(function(sec){ return !mine || mine.indexOf(ckOf(sec)) > -1; });
    if (!secs.length){ m.appendChild(h("div", { class: "card" }, '<p class="mut">لا توجد شعب مخصّصة لك.</p>')); var bk0 = h("div", { class: "card" }); bk0.appendChild(btn("رجوع", "wide", function(){ go("myschool"); })); m.appendChild(bk0); return; }
    var grades = []; secs.forEach(function(sec){ if (grades.indexOf(sec.grade) < 0) grades.push(sec.grade); });
    var c = h("div", { class: "card" }, '<h2>اختر الشعبة</h2>');
    var gradeSel = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:8px;margin-bottom:6px" });
    grades.forEach(function(g){ gradeSel.appendChild(h("option", { value: g }, g)); });
    var secSel = h("select", { style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:8px" });
    c.appendChild(gradeSel); c.appendChild(secSel); m.appendChild(c);
    var host = h("div", null); m.appendChild(host);
    function fillSecs(){ secSel.innerHTML = ""; secs.filter(function(sec){ return sec.grade === gradeSel.value; }).forEach(function(sec){ var i = MASTER.sections.indexOf(sec); secSel.appendChild(h("option", { value: i }, sec.label + (murabbiOf(sec) ? " — " + murabbiOf(sec) : ""))); }); openSec(); }
    var SEG = "all";
    function hasPhone(s){ return phoneStr(s) !== "—"; }
    function pairBtn(label, color, fn){ var b = h("button", { style: "flex:1;border:0;border-radius:10px;padding:11px 0;font-size:12.5px;font-weight:700;font-family:inherit;color:#fff;background:" + color }, label); b.onclick = fn; return b; }
    function catBlock(sec, cat, label, cols){
      var studs = sec.students.filter(function(s){ return s.status === cat; }).sort(function(a, b){ return normAr(a.name).localeCompare(normAr(b.name)); });
      if (!studs.length) return null;
      var wrap = h("div", { class: "card" });
      var band = h("div", { style: "background:" + cols[0] + ";color:" + cols[1] + ";border-right:5px solid " + cols[2] + ";border-radius:9px;padding:8px 12px;font-weight:800;font-size:13px;margin-bottom:9px" }, label + " (" + arNum(studs.length) + ")");
      wrap.appendChild(band);
      var bb = h("div", { style: "display:flex;gap:8px;margin-bottom:11px" });
      bb.appendChild(pairBtn("واتساب جماعي", "#0F6E56", function(){ bulkWa(studs.filter(hasPhone), sec); }));
      bb.appendChild(pairBtn("SMS تلقائي", "#8A4B12", function(){ bulkSms(studs, sec); }));
      wrap.appendChild(bb);
      studs.forEach(function(s){ wrap.appendChild(stuRow(sec, s, false)); });
      return wrap;
    }
    function openSec(){ host.innerHTML = ""; var sec = MASTER.sections[+secSel.value]; if (!sec) return;
      var st = stats(sec), cN = sec.students.filter(function(s){ return s.status === "none"; }).length, cS = sec.students.filter(function(s){ return s.status === "some"; }).length, cA = sec.students.filter(function(s){ return s.status === "all"; }).length;
      var hd = h("div", { class: "card" }, '<h2>' + esc(sec.label) + '</h2><p class="mut">' + arNum(sec.students.length) + ' طالباً • إكمال ' + arNum(st.comp) + '% • محاولة ' + arNum(st.att) + '%' + (MASTER.months && MASTER.months.length > 1 ? ' • ' + esc(MONTH_LABEL[activeMonth()] || "") : "") + '</p>');
      var uni = h("div", { style: "display:flex;gap:8px;margin-top:4px" });
      uni.appendChild(pairBtn("✉ واتساب موحّد للكل", "#1F3A63", function(){ bulkWa(sec.students.filter(hasPhone), sec, unifiedMsg); }));
      uni.appendChild(pairBtn("✉ SMS موحّد للكل", "#8A4B12", function(){ bulkSms(sec.students, sec, unifiedMsg); }));
      hd.appendChild(uni);
      var ckg = ckOf(sec);
      var grp = h("div", { style: "display:flex;gap:8px;margin-top:8px" });
      grp.appendChild(pairBtn("↗ فتح مجموعة الشعبة", "#128C7E", function(){ var u = PREF.get("waGroup_" + ckg, ""); if (!u){ var v = prompt("الصق رابط مجموعة واتساب لهذه الشعبة:"); if (v && v.trim()){ PREF.set("waGroup_" + ckg, v.trim()); u = v.trim(); } else return; } if (window.MTA && MTA.openUrl) MTA.openUrl(u); else window.open(u, "_blank"); }));
      grp.appendChild(pairBtn("⚙ تعيين الرابط", "#8a949e", function(){ var v = prompt("رابط مجموعة واتساب لهذه الشعبة:", PREF.get("waGroup_" + ckg, "")); if (v != null){ PREF.set("waGroup_" + ckg, v.trim()); toast("حُفظ رابط المجموعة"); } }));
      hd.appendChild(grp);
      var waWrap = h("div", { style: "margin-top:8px" });
      var waBtn = h("button", { style: "display:flex;align-items:center;justify-content:center;gap:9px;width:100%;background:#25D366;color:#fff;border:0;border-radius:12px;padding:12px;font-size:13.5px;font-weight:800;font-family:inherit" }, "📲 أضف طلاب الشعبة إلى الواتساب");
      waBtn.onclick = function(){ addToWhatsapp([sec], sec.label); }; waWrap.appendChild(waBtn);
      if (role() !== "teacher"){ var waAll = h("button", { style: "display:flex;align-items:center;justify-content:center;gap:8px;width:100%;background:#fff;color:#128C7E;border:2px solid #25D366;border-radius:12px;padding:10px;font-size:13px;font-weight:800;font-family:inherit;margin-top:8px" }, "📲 أضف كل طلاب المدرسة إلى الواتساب"); waAll.onclick = function(){ addToWhatsapp(MASTER.sections, "كل_المدرسة"); }; waWrap.appendChild(waAll); }
      hd.appendChild(waWrap);
      hd.appendChild(btn("✎ تعديل القوالب والمتغيّرات", "wide", function(){ go("msgtpl"); }));
      host.appendChild(hd);
      var fc = h("div", { class: "card" });
      var segs = [["all", "الكل", sec.students.length], ["none", "لم يحاولوا", cN], ["some", "أتمّوا بعض", cS], ["done", "أكملوا", cA]];
      var crow = h("div", { class: "chips", style: "display:flex;flex-wrap:wrap;gap:7px" });
      segs.forEach(function(sg){ var b = h("button", { class: "chip" + (SEG === sg[0] ? " on" : "") }, sg[1] + " " + arNum(sg[2])); b.onclick = function(){ SEG = sg[0]; openSec(); }; crow.appendChild(b); });
      fc.appendChild(crow); host.appendChild(fc);
      var CN = ["#FBE9EF", "#b0375e", "#b0375e"], CS = ["#F7EFD9", "#9a6a00", "#C9A24A"], CA = ["#E3F4EE", "#0F6E56", "#0F6E56"];
      function add(b){ if (b) host.appendChild(b); }
      if (SEG === "all" || SEG === "none") add(catBlock(sec, "none", "لم يحاولوا نهائياً", CN));
      if (SEG === "all" || SEG === "some") add(catBlock(sec, "some", "أتمّوا بعض المواد", CS));
      if (SEG === "all" || SEG === "done") add(catBlock(sec, "all", "أكملوا جميع المواد", CA));
      if ((SEG === "none" && !cN) || (SEG === "some" && !cS) || (SEG === "done" && !cA)) host.appendChild(h("div", { class: "card" }, '<p class="mut">لا طلاب في هذه الفئة.</p>'));
    }
    gradeSel.onchange = fillSecs; secSel.onchange = openSec; fillSecs();
    var back = h("div", { class: "card" }); back.appendChild(btn("رجوع", "wide", function(){ go("myschool"); })); m.appendChild(back);
  };

  SCREENS.msgtpl = function(){
    $("ttl").textContent = "القوالب والمتغيّرات";
    var m = $("main"); m.innerHTML = "";
    var kind = "unified";
    var card = h("div", { class: "card" });
    var tabs = h("div", { class: "chips", style: "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px" });
    var ta = h("textarea", { rows: 6, style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:11px;font-family:inherit;font-size:13px;line-height:1.7" });
    function save(){ PREF.set("msgTpl_" + kind, ta.value); }
    MSG_KINDS.forEach(function(k){ var b = h("button", { class: "chip" + (kind === k[0] ? " on" : "") }, k[1]); b.onclick = function(){ save(); kind = k[0]; [].forEach.call(tabs.children, function(x){ x.classList.remove("on"); }); b.classList.add("on"); ta.value = msgTplText(kind); }; tabs.appendChild(b); });
    ta.value = msgTplText(kind);
    card.appendChild(tabs); card.appendChild(ta);
    card.appendChild(h("p", { class: "mut", style: "margin:9px 0 6px;font-weight:700;color:var(--ink)" }, "المتغيّرات — اضغط لإدراجها:"));
    var vc = h("div", { class: "chips", style: "display:flex;flex-wrap:wrap;gap:7px" });
    function insert(v){ var p = ta.selectionStart; if (p == null) p = ta.value.length; ta.value = ta.value.slice(0, p) + v + ta.value.slice(p); }
    MSG_VARS.forEach(function(v){ var b = h("button", { class: "chip" }, v); b.onclick = function(){ insert(v); }; vc.appendChild(b); });
    customVars().forEach(function(c){ if (c && c.k){ var b = h("button", { class: "chip" }, "{" + c.k + "}"); b.onclick = function(){ insert("{" + c.k + "}"); }; vc.appendChild(b); } });
    card.appendChild(vc); m.appendChild(card);

    var cv = h("div", { class: "card" }, '<h2>متغيّرات مخصّصة</h2>');
    var list = h("div", null); cv.appendChild(list);
    function drawCV(){ list.innerHTML = ""; customVars().forEach(function(c, idx){ var row = h("div", { style: "display:flex;gap:7px;margin-bottom:7px;align-items:center" }); row.appendChild(h("span", { style: "flex:1;font-size:13px" }, "{" + c.k + "} = " + c.v)); var d = h("button", { class: "chip" }, "حذف"); d.onclick = function(){ var a = customVars(); a.splice(idx, 1); saveCustomVars(a); drawCV(); }; row.appendChild(d); list.appendChild(row); }); }
    drawCV();
    var kIn = h("input", { placeholder: "اسم المتغيّر (موعد الاختبار)", style: "flex:1 1 120px;min-width:0;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px" });
    var vIn = h("input", { placeholder: "القيمة", style: "flex:1 1 90px;min-width:0;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px" });
    var addR = h("div", { style: "display:flex;flex-wrap:wrap;gap:7px;margin-top:6px" }); addR.appendChild(kIn); addR.appendChild(vIn);
    var addB = h("button", { class: "btn pri", style: "padding:0 16px" }, "+"); addB.onclick = function(){ var k = kIn.value.trim().replace(/[{}]/g, ""); if (!k) return; var a = customVars(); a.push({ k: k, v: vIn.value.trim() }); saveCustomVars(a); kIn.value = ""; vIn.value = ""; drawCV(); }; addR.appendChild(addB);
    cv.appendChild(addR); m.appendChild(cv);

    var pw = h("div", { class: "card" }, '<h2>كلمة المرور اليدوية</h2>');
    var pIn = h("input", { value: PREF.get("msgPassAll", ""), placeholder: "كلمة مرور تُطبّق على الجميع", style: "width:100%;border:1px solid var(--line);border-radius:9px;padding:10px;direction:ltr" });
    pIn.oninput = function(){ PREF.set("msgPassAll", pIn.value); };
    pw.appendChild(pIn); pw.appendChild(h("p", { class: "mut", style: "margin-top:7px" }, "تُستخدم في متغيّر {كلمة المرور}.")); m.appendChild(pw);

    var sv = h("div", { class: "card" }); sv.appendChild(btn("حفظ ورجوع", "pri wide", function(){ save(); toast("حُفظ"); go("msgTab"); })); m.appendChild(sv);
  };
  /* إرسال واتساب تسلسلي: يفتح محادثة تلو الأخرى */
  function phoneList(s){ return phoneStr(s).split(/[\/،,]/).map(function(x){ return x.trim(); }).filter(function(x){ return x && x !== "—"; }); }
  function bulkWa(students, sec, msgFn, onSent){
    var MF = msgFn || studentMsg;
    var queue = []; students.forEach(function(s){ phoneList(s).forEach(function(num){ queue.push({ s: s, num: num }); }); });
    if (!queue.length){ toast("لا أرقام"); return; }
    var i = 0, last = -1;
    var body = h("div", null, '<p class="mut">يُفتح واتساب لكل رقم. «التالي» يفتح ويتقدّم · «السابق» يرجع · «تخطّى» يتجاوز بلا فتح.</p>');
    var info = h("div", { style: "font-weight:700;margin:8px 0;line-height:1.7" }); body.appendChild(info);
    var r1 = h("div", { style: "display:flex;gap:7px;margin-bottom:7px" });
    var prevB = h("button", { class: "btn", style: "flex:1" }, "◀ السابق");
    var nextB = h("button", { class: "btn pri", style: "flex:2" }, "التالي ▶");
    var skipB = h("button", { class: "btn", style: "flex:1" }, "تخطّى");
    r1.appendChild(prevB); r1.appendChild(nextB); r1.appendChild(skipB); body.appendChild(r1);
    var altB = h("button", { class: "btn wide" }, "جرّب المقدمة الأخرى");
    body.appendChild(altB);
    modal("واتساب تسلسلي (" + arNum(queue.length) + " رقم)", body, [{ t: "إغلاق" }]);
    function label(){ var cur = queue[i], pre = MTAX.waPrefix();
      info.innerHTML = cur ? ("الموضع <b>" + arNum(i + 1) + "</b> من " + arNum(queue.length) + "<br>" + esc(cur.s.name) + " — <span dir=ltr>" + esc(cur.num) + "</span> &nbsp;(+" + pre + ")") : ("اكتمل — " + arNum(queue.length) + " رقم");
      altB.textContent = "جرّب المقدمة الأخرى (+" + (MTAX.waPrefix() === "972" ? "970" : "972") + ")";
      nextB.textContent = i < queue.length ? "التالي ▶" : "اكتمل";
    }
    nextB.onclick = function(){ if (i >= queue.length){ toast("انتهت القائمة"); return; } var cur = queue[i]; MTAX.waSend(cur.num, MF(sec, cur.s)); if (onSent) try { onSent(cur.s); } catch(e){} last = i; i++; label(); };
    prevB.onclick = function(){ if (i > 0) i--; label(); };
    skipB.onclick = function(){ if (i < queue.length) i++; label(); };
    altB.onclick = function(){ var other = MTAX.waPrefix() === "972" ? "970" : "972"; MTAX.setWaPrefix(other); var j = last >= 0 ? last : i; var cur = queue[j]; if (cur) MTAX.waSend(cur.num, MF(sec, cur.s), other); label(); };
    label();
  }
  function bulkSms(students, sec, msgFn){
    var MF = msgFn || studentMsg;
    if (!(window.MTA && MTA.sendSms)){ alert("الإرسال التلقائي للـSMS يعمل داخل التطبيق على الهاتف"); return; }
    var tg = students.map(function(s){ return { p: callLink(phoneStr(s)), t: MF(sec, s) }; }).filter(function(x){ return x.p && x.p !== "—"; });
    if (!tg.length){ toast("لا أرقام"); return; }
    if (!confirm("سيُرسَل " + arNum(tg.length) + " رسالة SMS من شريحتك مباشرة. متابعة؟")) return;
    busy(true, "جارٍ الإرسال…"); var ok = 0, i = 0;
    (function nx(){ if (i >= tg.length){ busy(false); toast("أُرسل " + arNum(ok) + " من " + arNum(tg.length)); return; } var x = tg[i++]; NET.call("sendSms", [x.p, x.t]).then(function(r){ if (r && r.ok) ok++; setTimeout(nx, 3000); }, function(){ setTimeout(nx, 1200); }); })();
  }

  /* تعديلات الأرقام المعلّقة (للمزامنة/الموافقة) */
  function phonePending(){ try { return JSON.parse(PREF.get("phonePending", "[]")); } catch(e){ return []; } }
  function queuePhonePending(s, sec){ if (role() !== "teacher") return; var arr = phonePending(); arr.push({ sid: s.sid, name: s.name, sec: sec.label, phone: MTAX.getFix(s.sid, s.name), at: Date.now() }); PREF.set("phonePending", JSON.stringify(arr.slice(-200))); }

  SCREENS.myschool = function(){
    autoDedupe();
    $("ttl").textContent = "مدرستي";
    var m = $("main"); m.innerHTML = "";
    var r = role();
    var head = h("div", { class: "card" }, '<h2>مدرستي</h2><p class="mut">' + (r === "teacher" ? "مرحباً " + esc(PREF.get("teacherName", "أستاذ")) + " — شعبك فقط." : "القاعدة المركزية لإدارة المدرسة.") + '</p>');
    m.appendChild(head);
    var g = h("div", { class: "card" });
    g.appendChild(btn("الفصول الدراسية", "pri wide", function(){ go("classes"); }));
    g.appendChild(btn("قاعدة الطلاب (بحث)", "wide", function(){ go("studentdb"); }));
    if (r !== "teacher"){
      g.appendChild(btn("المعلمون والشعب", "wide", teachersEditor));
      g.appendChild(btn("مزامنة الأرقام والموافقات", "wide", syncCenter));
    } else {
      g.appendChild(btn("مزامنة تعديلاتي", "wide", teacherSync));
      g.appendChild(btn("تسجيل الخروج", "wide", function(){ if (!confirm("تسجيل الخروج من وضع المعلم؟")) return; PREF.set("role", "manager"); PREF.set("teacherSecs", "[]"); PREF.set("teacherName", ""); toast("خرجت"); go("home"); }));
    }
    m.appendChild(g);
    var back = h("div", { class: "card" }); back.appendChild(btn("رجوع", "wide", function(){ go("dash"); })); m.appendChild(back);
  };

  /* محرّر المعلمين: اسم + كود + جوال + الشعب المخصّصة */
  function genCode(){ return (Math.random().toString(36).slice(2, 6) + "-" + Math.random().toString(36).slice(2, 6)).toUpperCase(); }
  function syncTeachersFromMurabbi(){
    var n = 0, up = 0;
    MASTER.sections.forEach(function(sec){ var ck = ckOf(sec), mn = MURABBI[ck]; if (!mn) return;
      var t = TEACHERS.filter(function(x){ return normAr(x.name || "") === normAr(mn); })[0];
      if (!t){ t = { id: uid(), name: mn, code: genCode(), phone: MURABBI_PH[ck] || "", secs: [] }; TEACHERS.push(t); n++; }
      if (!t.phone && MURABBI_PH[ck]) t.phone = MURABBI_PH[ck];
      if (t.secs.indexOf(ck) < 0){ t.secs.push(ck); up++; }
    });
    saveTeachers();
    if (!n && !up){ alert("لا مربّين محفوظين للمزامنة. استورد كشف المربّين أولاً من «استيراد الأسماء والأرقام»."); return; }
    alert("تمّت المزامنة الذكية:\n• " + arNum(n) + " معلّماً جديداً من المربّين\n• أُسنِدت الشعب تلقائياً\nيمكنك التعديل أو الإضافة يدوياً.");
  }
  function teachersEditor(){
    if (!MASTER){ toast("استورد كشفاً أولاً"); return; }
    var body = h("div", null, '<p class="mut">عرّف المعلمين وأكوادهم والشعب المخصّصة لكل واحد. الكود يُستعمل لدخول المعلم.</p>');
    var wrap = h("div", { style: "max-height:52vh;overflow:auto" });
    function render(){ wrap.innerHTML = "";
      TEACHERS.forEach(function(t, ti){
        var row = h("div", { class: "det", style: "padding:8px;margin-bottom:6px" });
        var r1 = h("div", { class: "row" });
        var nm = h("input", { value: t.name || "", placeholder: "اسم المعلم", style: "flex:1;border:1px solid var(--line);border-radius:8px;padding:6px" }); nm.oninput = function(){ t.name = nm.value.trim(); saveTeachers(); };
        var cd = h("input", { value: t.code || "", placeholder: "الكود", style: "width:90px;border:1px solid var(--line);border-radius:8px;padding:6px;direction:ltr" }); cd.oninput = function(){ t.code = cd.value.trim(); saveTeachers(); };
        r1.appendChild(nm); r1.appendChild(cd); row.appendChild(r1);
        var ph = h("input", { value: t.phone || "", placeholder: "جوال المعلم", style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:6px;direction:ltr;margin-top:4px" }); ph.oninput = function(){ t.phone = ph.value.trim(); saveTeachers(); }; row.appendChild(ph);
        var secBox = h("div", { style: "margin-top:4px;max-height:120px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px" });
        t.secs = t.secs || [];
        MASTER.sections.forEach(function(sec){ var k = ckOf(sec); var l = h("label", { style: "display:inline-flex;gap:4px;align-items:center;margin:2px 8px 2px 0;font-size:12.5px" }); var cb = h("input", { type: "checkbox" }); cb.checked = t.secs.indexOf(k) > -1; cb.onchange = function(){ if (cb.checked){ if (t.secs.indexOf(k) < 0) t.secs.push(k); } else t.secs = t.secs.filter(function(x){ return x !== k; }); saveTeachers(); }; l.appendChild(cb); l.appendChild(h("span", null, esc(sec.label))); secBox.appendChild(l); });
        row.appendChild(secBox);
        row.appendChild(btn("حذف هذا المعلم", "sm", function(){ TEACHERS.splice(ti, 1); saveTeachers(); render(); }));
        wrap.appendChild(row);
      });
    }
    render(); body.appendChild(wrap);
    body.appendChild(btn("⟳ مزامنة المعلمين من المربّين", "acc wide", function(){ syncTeachersFromMurabbi(); render(); }));
    body.appendChild(btn("+ إضافة معلم", "wide", function(){ TEACHERS.push({ id: uid(), name: "", code: genCode(), phone: "", secs: [] }); saveTeachers(); render(); }));
    body.appendChild(btn("حفظ", "pri wide", function(){ saveTeachers(); toast("حُفظ المعلمون"); }));
    modal("المعلمون والشعب", body, [{ t: "إغلاق" }]);
  }
  function uploadTeachers(){
    var key = PREF.get("adminKey", ""); if (!key){ key = prompt("مفتاح المدير (ADMIN_KEY المضبوط في الخادم):") || ""; if (key) PREF.set("adminKey", key); }
    if (!key){ toast("أُلغي"); return; }
    busy(true, "جارٍ الرفع للخادم…");
    schoolApi({ action: "putTeachers", key: key, teachers: TEACHERS.map(function(t){ return { code: t.code, name: t.name, phone: t.phone, secs: t.secs }; }) }).then(function(r){
      busy(false); if (r && r.ok) toast("رُفع " + arNum((r.count != null ? r.count : TEACHERS.length)) + " معلماً. يمكنهم الدخول بالكود."); else alert("تعذّر الرفع: " + ((r && r.error) || "تأكد من إعداد الخادم والمفتاح"));
    }, function(e){ busy(false); alert("تعذّر الاتصال بالخادم: " + e.message); });
  }

  /* دخول المعلم بالكود عبر الخادم */
  function teacherLogin(){
    var body = h("div", null, '<p class="mut">أدخل الكود الذي زوّدك به مدير المدرسة. يُتحقَّق منه عبر الخادم.</p>');
    var inp = h("input", { placeholder: "الكود", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:10px;direction:ltr;text-align:center;font-size:18px" });
    body.appendChild(inp);
    var msg = h("div", { class: "mut", style: "margin-top:6px" }); body.appendChild(msg);
    var box = modal("دخول المعلم", body, [
      { t: "دخول", pri: true, fn: function(){ var code = inp.value.trim(); if (!code){ toast("أدخل الكود"); return false; }
        msg.textContent = "جارٍ التحقّق…";
        schoolApi({ action: "login", code: code }).then(function(r){
          if (r && r.ok && r.secs){ PREF.set("role", "teacher"); PREF.set("teacherSecs", JSON.stringify(r.secs)); PREF.set("teacherName", r.name || "أستاذ"); box.close(); toast("أهلاً " + (r.name || "")); go("myschool"); }
          else { /* محاولة محلية (على جهاز المدير فقط) */ var lt = TEACHERS.filter(function(t){ return t.code && t.code === code; })[0];
            if (lt){ PREF.set("role", "teacher"); PREF.set("teacherSecs", JSON.stringify(lt.secs || [])); PREF.set("teacherName", lt.name || "أستاذ"); box.close(); toast("أهلاً " + (lt.name || "")); go("myschool"); }
            else msg.textContent = (r && r.error) || "كود غير صحيح"; }
        }, function(e){ var lt = TEACHERS.filter(function(t){ return t.code && t.code === code; })[0]; if (lt){ PREF.set("role", "teacher"); PREF.set("teacherSecs", JSON.stringify(lt.secs || [])); PREF.set("teacherName", lt.name || "أستاذ"); box.close(); go("myschool"); } else msg.textContent = "تعذّر الاتصال بالخادم: " + e.message; });
        return false; } },
      { t: "إلغاء" }
    ]);
  }
  try { SCREENS.__teacherLogin = teacherLogin; } catch(e){}

  /* مركز المزامنة (المدير): استقبال تعديلات المعلمين والموافقة */
  function syncCenter(){
    var key = PREF.get("adminKey", "");
    var body = h("div", null, '<p class="mut">جلب تعديلات الأرقام التي أرسلها المعلمون، والموافقة عليها لتُطبَّق مركزياً.</p>');
    var out = h("div", { style: "max-height:46vh;overflow:auto;margin-top:6px" });
    function load(){ out.innerHTML = '<p class="mut">جارٍ الجلب…</p>';
      schoolApi({ action: "pullPhones", key: key }).then(function(r){ out.innerHTML = "";
        var items = (r && r.items) || [];
        if (!items.length){ out.appendChild(h("p", { class: "mut" }, "لا تعديلات معلّقة.")); return; }
        items.forEach(function(it){ var row = h("div", { class: "det", style: "padding:8px;margin-bottom:6px" });
          row.innerHTML = '<div style="font-weight:700">' + esc(it.name) + ' <span class="mut">(' + esc(it.sec || "") + ')</span></div><div class="mut" dir="ltr">' + esc(it.phone || "") + '</div>';
          row.appendChild(btn("موافقة وتطبيق", "sm pri", function(){ MTAX.setFix(it.sid, it.name, it.phone); schoolApi({ action: "ackPhone", key: key, id: it.id }); toast("طُبّق على كل الكشوف"); row.remove(); }));
          out.appendChild(row);
        });
      }, function(e){ out.innerHTML = '<p class="mut">تعذّر الاتصال: ' + esc(e.message) + '</p>'; });
    }
    body.appendChild(btn("جلب التعديلات من الخادم", "pri wide", load));
    body.appendChild(out);
    modal("مزامنة الأرقام", body, [{ t: "إغلاق" }]);
  }
  /* المعلم يرسل تعديلاته للخادم */
  function teacherSync(){
    var pend = phonePending(); if (!pend.length){ toast("لا تعديلات لإرسالها"); return; }
    busy(true, "جارٍ الإرسال…");
    schoolApi({ action: "pushPhones", items: pend }).then(function(r){ busy(false); if (r && r.ok){ PREF.set("phonePending", "[]"); toast("أُرسل " + arNum(pend.length) + " تعديلاً للمدير للموافقة"); } else alert("تعذّر: " + ((r && r.error) || "تأكد من الخادم")); }, function(e){ busy(false); alert("تعذّر الاتصال: " + e.message); });
  }

  /* =========================================================================
     ربط القائمة الرئيسية: زرّ «تقارير المدير»
     ========================================================================= */
  /* ================= مهام اليوم ================= */
  function taskDoneMap(){ try { return JSON.parse(PREF.get("taskDone", "{}")); } catch(e){ return {}; } }
  function saveTaskDone(m){ PREF.set("taskDone", JSON.stringify(m)); }
  function tKey(type, s){ return activeMonth() + "|" + type + "|" + studKey(s); }
  function isDone(type, s){ return !!taskDoneMap()[tKey(type, s)]; }
  function setDone(type, s, v){ var m = taskDoneMap(); if (v) m[tKey(type, s)] = 1; else delete m[tKey(type, s)]; saveTaskDone(m); }
  function murKey(sec){ return activeMonth() + "|mur|" + ckOf(sec); }
  function murThanked(sec){ return !!taskDoneMap()[murKey(sec)]; }
  function setMurThanked(sec, v){ var m = taskDoneMap(); if (v) m[murKey(sec)] = 1; else delete m[murKey(sec)]; saveTaskDone(m); }
  function murPhones(){ try { return JSON.parse(PREF.get("murPhones", "{}")); } catch(e){ return {}; } }
  function murPhone(sec){ return murPhones()[ckOf(sec)] || ""; }
  function setMurPhone(sec, v){ var m = murPhones(); if (v) m[ckOf(sec)] = v; else delete m[ckOf(sec)]; PREF.set("murPhones", JSON.stringify(m)); }
  function taskScopeSections(){ if (!MASTER) return []; if (role() === "teacher"){ var mk = teacherSecKeys(); return MASTER.sections.filter(function(sec){ return mk.indexOf(ckOf(sec)) > -1; }); } return MASTER.sections; }
  var TASK_DEFS = [
    { id: "none", title: "مراسلة من لم يحاولوا", sub: "تذكير أولياء الأمور", tpl: "none", st: "none", color: "#b0375e" },
    { id: "some", title: "مراسلة من أتمّوا بعض المواد", sub: "تذكير بالمواد المتبقّية", tpl: "some", st: "some", color: "#9a6a00" },
    { id: "top", title: "شكر المتفوّقين", sub: "من أتمّوا جميع الاختبارات", tpl: "thanks", st: "all", color: "#0F6E56" },
    { id: "mur", title: "شكر مربّي الشعب (٩٠٪+)", sub: "للشعب التي بلغت ٩٠٪ فأكثر", tpl: "murabbi", color: "#1F3A63" }
  ];
  function taskRecipients(def){ var out = []; taskScopeSections().forEach(function(sec){ (sec.students || []).forEach(function(s){ if (s.status === def.st && !isDone(def.id, s)) out.push({ s: s, sec: sec }); }); }); return out; }
  function taskMurabbi(){ var out = []; taskScopeSections().forEach(function(sec){ var st = stats(sec); if (st.total && st.comp >= 90 && !murThanked(sec)) out.push({ sec: sec, comp: st.comp, mur: murabbiOf(sec) || "" }); }); return out; }
  function taskCount(def){ return def.id === "mur" ? taskMurabbi().length : taskRecipients(def).length; }
  function pendingTasks(){ return TASK_DEFS.filter(function(d){ return taskCount(d) > 0; }); }
  function murMsg(sec, comp){ var t = msgTplText("murabbi"), V = { "{الشعبة}": sec.label || "", "{النسبة}": arNum(comp), "{المدرسة}": schoolName() || "" }; Object.keys(V).forEach(function(k){ t = t.split(k).join(V[k]); }); return t; }
  /* بطاقة «مهام اليوم» تُدرَج أعلى الرئيسية (تُستدعى من shell.dash) */
  MTAX.tasksCard = function(m){
    try {
      if (!MASTER || !m || m.querySelector("[data-tasks]")) return;
      applyMonth();
      var pend = pendingTasks().length;
      var tcard = h("div", { class: "card", "data-tasks": "1", style: "cursor:pointer;display:flex;align-items:center;gap:10px;border-right:6px solid #1F3A63" });
      tcard.appendChild(h("div", { style: "flex:1" }, '<div style="font-weight:800;font-size:17px">📋 مهام اليوم</div><div class="mut" style="font-size:13px">' + (pend ? "لديك " + arNum(pend) + " مهمة بانتظار موافقتك" : "لا مهام معلّقة ✓") + '</div>'));
      if (pend) tcard.appendChild(h("div", { style: "min-width:30px;height:30px;border-radius:50%;background:#e2342f;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:15px" }, arNum(pend)));
      tcard.onclick = function(){ go("tasks"); };
      m.insertBefore(tcard, m.firstChild);
    } catch(e){}
  };

  SCREENS.tasks = function(){
    $("ttl").textContent = "مهام اليوم";
    var m = $("main"); m.innerHTML = "";
    if (!MASTER){ m.appendChild(h("div", { class: "card" }, '<p class="mut">لا توجد كشوف بعد. ارفع كشف الموديل أولاً.</p>')); return; }
    try { applyMonth(); } catch(e){}
    m.appendChild(h("div", { class: "card" }, '<h2>مهام اليوم</h2><p class="mut">إجراءات جاهزة لشهر: <b>' + esc(activeMonthLabel()) + '</b> — افتح المهمة ووافق على الإرسال.</p>'));
    TASK_DEFS.forEach(function(def){
      var n = taskCount(def);
      var c = h("div", { class: "card", style: "border-right:6px solid " + def.color + ";cursor:pointer;display:flex;align-items:center;gap:10px" });
      c.appendChild(h("div", { style: "flex:1" }, '<div style="font-weight:800;font-size:16px">' + esc(def.title) + '</div><div class="mut" style="font-size:13px">' + esc(def.sub) + '</div>'));
      c.appendChild(h("div", { style: "min-width:44px;height:44px;border-radius:50%;background:" + (n ? def.color : "#c9d2dc") + ";color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:17px" }, arNum(n)));
      c.onclick = function(){ go("taskview", def.id); };
      m.appendChild(c);
    });
    var bk = h("div", { class: "card" }); bk.appendChild(btn("رجوع", "wide", function(){ go("dash"); })); m.appendChild(bk);
  };

  SCREENS.taskview = function(id){
    var def = TASK_DEFS.filter(function(d){ return d.id === id; })[0]; if (!def){ go("tasks"); return; }
    try { applyMonth(); } catch(e){}
    $("ttl").textContent = def.title;
    var m = $("main"); m.innerHTML = "";
    if (def.id === "mur"){ murTaskView(m); return; }
    var recips = taskRecipients(def);
    var head = h("div", { class: "card" }, '<h2>' + esc(def.title) + '</h2><p class="mut">' + (recips.length ? arNum(recips.length) + " طالباً لم تُراسلهم بعد هذا الشهر." : "لا أحد متبقٍّ — أُنجزت 🎉") + '</p>');
    m.appendChild(head);
    var tc = h("div", { class: "card" }); tc.appendChild(h("div", { style: "font-weight:700;margin-bottom:5px" }, "نصّ الرسالة"));
    var ta = h("textarea", { style: "width:100%;min-height:80px;border:1px solid var(--line);border-radius:10px;padding:9px;font:inherit", oninput: function(){ PREF.set("msgTpl_" + def.tpl, ta.value); } }); ta.value = msgTplText(def.tpl);
    tc.appendChild(ta); tc.appendChild(h("div", { class: "mut", style: "font-size:11.5px;margin-top:4px" }, "متغيّرات: {الاسم الأول} {العائلة} {الناقص} {الشعبة} {المدرسة}"));
    m.appendChild(tc);
    if (recips.length){
      var ac = h("div", { class: "card" });
      ac.appendChild(pairBtnSafe("📲 واتساب تسلسلي (" + arNum(recips.length) + ")", "#0F6E56", function(){ recips.forEach(function(r){ r.s.__sec = r.sec; }); bulkWa(recips.map(function(r){ return r.s; }), recips[0].sec, function(sec, s){ return fillMsg(s.__sec || sec, s, msgTplText(def.tpl)); }, function(s){ setDone(def.id, s, true); }); }));
      ac.appendChild(pairBtnSafe("✉ SMS تلقائي", "#8A4B12", function(){ recips.forEach(function(r){ r.s.__sec = r.sec; }); bulkSms(recips.map(function(r){ return r.s; }), recips[0].sec, function(sec, s){ return fillMsg(s.__sec || sec, s, msgTplText(def.tpl)); }); recips.forEach(function(r){ setDone(def.id, r.s, true); }); toast("عُلّموا: تم التواصل"); go("taskview", def.id); }));
      ac.appendChild(btn("وضع تم التواصل مع الجميع", "wide", function(){ if (!confirm("تعليم كل هؤلاء كـ«تم التواصل» لهذا الشهر؟")) return; recips.forEach(function(r){ setDone(def.id, r.s, true); }); toast("حُدّثت المهمة"); go("taskview", def.id); }));
      m.appendChild(ac);
      var lc = h("div", { class: "card" }); lc.appendChild(h("div", { style: "font-weight:700;margin-bottom:5px" }, "القائمة"));
      recips.forEach(function(r){
        var ph = phoneStr(r.s), hasP = ph !== "—";
        var row = h("div", { style: "display:flex;gap:7px;align-items:center;margin:4px 0;border-bottom:1px solid #eef1f5;padding-bottom:6px" });
        row.appendChild(h("div", { style: "flex:1" }, '<div style="font-weight:600;font-size:14px">' + esc(r.s.name) + '</div><div style="font-size:12px;color:' + (hasP ? "#1669c0" : "#b0375e") + '" dir=ltr>' + (hasP ? esc(ph) : "بلا رقم") + '</div>'));
        row.appendChild(btn("تم", "sm", function(){ setDone(def.id, r.s, true); row.style.opacity = .4; this.disabled = true; }));
        lc.appendChild(row);
      });
      m.appendChild(lc);
    }
    var bk = h("div", { class: "card" }); bk.appendChild(btn("رجوع", "wide", function(){ go("tasks"); })); m.appendChild(bk);
  };
  function murTaskView(m){
    var list = taskMurabbi();
    m.appendChild(h("div", { class: "card" }, '<h2>شكر مربّي الشعب</h2><p class="mut">' + (list.length ? arNum(list.length) + " شعبة بلغت ٩٠٪ فأكثر." : "لا شعبة مؤهّلة الآن.") + '</p>'));
    var tc = h("div", { class: "card" }); tc.appendChild(h("div", { style: "font-weight:700;margin-bottom:5px" }, "نصّ رسالة الشكر"));
    var ta = h("textarea", { style: "width:100%;min-height:70px;border:1px solid var(--line);border-radius:10px;padding:9px;font:inherit", oninput: function(){ PREF.set("msgTpl_murabbi", ta.value); } }); ta.value = msgTplText("murabbi");
    tc.appendChild(ta); tc.appendChild(h("div", { class: "mut", style: "font-size:11.5px;margin-top:4px" }, "متغيّرات: {الشعبة} {النسبة} {المدرسة}")); m.appendChild(tc);
    list.forEach(function(it){
      var card = h("div", { class: "card" });
      card.appendChild(h("div", { style: "font-weight:800" }, it.sec.label + " — " + arNum(it.comp) + "٪" + (it.mur ? " · " + esc(it.mur) : "")));
      var ph = murPhone(it.sec);
      var inp = h("input", { type: "tel", inputmode: "numeric", placeholder: "جوال المربّي 05xxxxxxxx", style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:8px;direction:ltr;margin:6px 0" }); inp.value = ph;
      inp.oninput = function(){ setMurPhone(it.sec, inp.value.replace(/\s/g, "")); };
      card.appendChild(inp);
      var row = h("div", { style: "display:flex;gap:7px" });
      row.appendChild(pairBtnSafe("واتساب", "#0F6E56", function(){ var num = inp.value.replace(/\s/g, ""); if (num.replace(/\D/g, "").length < 6){ toast("أدخل جوال المربّي أولاً"); return; } MTAX.waSend(num, murMsg(it.sec, it.comp)); setMurThanked(it.sec, true); toast("فُتح واتساب — عُلّم كتم"); go("taskview", "mur"); }));
      row.appendChild(btn("نسخ الرسالة", "sm", function(){ if (MTAX.copy(murMsg(it.sec, it.comp))) toast("نُسخت الرسالة"); }));
      row.appendChild(btn("تم", "sm", function(){ setMurThanked(it.sec, true); toast("عُلّم"); go("taskview", "mur"); }));
      card.appendChild(row); m.appendChild(card);
    });
    var bk = h("div", { class: "card" }); bk.appendChild(btn("رجوع", "wide", function(){ go("tasks"); })); m.appendChild(bk);
  }
  function pairBtnSafe(t, color, fn){ var b = h("button", { class: "btn wide", style: "background:" + color + ";color:#fff;margin-bottom:6px" }, t); b.onclick = fn; return b; }
  function activeMonthLabel(){ try { return MONTH_LABEL[String(activeMonth())] || "الحالي"; } catch(e){ return "الحالي"; } }

  var _home = SCREENS.home;
  SCREENS.home = function(){
    _home();
    var m = $("main");
    try { MTAX.tasksCard(m); } catch(e){}
    var card = Array.prototype.filter.call(m.querySelectorAll(".card"), function(x){ var hh = x.querySelector("h2"); return hh && /المتابعة والتحضير/.test(hh.textContent); })[0];
    var tilesHost = card && card.querySelector(".tiles");
    if (tilesHost && !tilesHost.querySelector("[data-admin]")){
      var teacher = role() === "teacher";
      var sb = h("button", { class: "tile", "data-admin": "1", style: "background:#1f7a63;color:#fff" }, (ICON["school"] || "") + '<b>مدرستي</b><small>' + (teacher ? "شعبي" : "القاعدة المركزية") + '</small>');
      sb.onclick = function(){ go("myschool"); };
      tilesHost.appendChild(sb);
      if (!teacher){
        var b = h("button", { class: "tile", "data-admin": "1", style: "background:#3f3d9e;color:#fff" }, (ICON["chart"] || "") + '<b>تقارير المدير</b><small>مستوى المدرسة</small>');
        b.onclick = function(){ go("admin"); };
        tilesHost.appendChild(b);
        var tl = h("button", { class: "tile", "data-admin": "1", style: "background:#8a5a1a;color:#fff" }, (ICON["msg"] || "") + '<b>دخول المعلم</b><small>بالكود</small>');
        tl.onclick = teacherLogin;
        tilesHost.appendChild(tl);
      }
    }
  };
  if (CUR && CUR.s === "home") SCREENS.home();

})();
