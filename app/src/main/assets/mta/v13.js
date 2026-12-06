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

/* زر الرجوع للأسابيع صار في سهم الرجوع العلوي (انظر أسفل الملف) */

/* =========================================================
   ١. المنتديات: صفحة واحدة بكل المشاركات، ملوّنة ومحفوظة
   ========================================================= */
AREA.mforumall = "";
function fseenKey(cid){ return "fseen_" + cid; }
STEPX.freply = function(s){ return MD.ws("mod_forum_add_discussion_post", { postid: s.postid, subject: s.subject, message: s.message }, true).then(function(){ return "أُرسل الرد"; }); };
/* حذف ردّك على مشاركة */
function forumDeleteReply(x, mine){
  var last = x.myPosts[x.myPosts.length - 1]; if (!last){ toast("لا يوجد رد"); return; }
  if (!confirm("حذف ردّك؟ لا يمكن التراجع.")) return;
  busy(true, "يحذف الرد…");
  MD.ws("mod_forum_delete_post", { postid: last.id }, true).then(function(){
    busy(false); toast("حُذف الرد ✓"); x.myPosts.pop(); if (!x.myPosts.length) x.replied = false; if (mine && mine.parentNode) mine.parentNode.removeChild(mine);
  }, function(e){ busy(false); if (confirm("تعذّر الحذف: " + e.message + "\nفتح صفحة الموقع لحذفه يدوياً؟")) openInApp(MD.base() + "/mod/forum/post.php?delete=" + last.id); });
}
/* تعديل ردّك (سريع عبر نموذج الموقع، أو صفحة الموقع) */
function editPostWeb(pid, text){
  return MD.page("/mod/forum/post.php?edit=" + pid).then(function(r){
    var F = MD.harvest(r, function(f){ return f.querySelector("textarea[name='message[text]'], textarea[name^='message'], [name='message[text]']"); });
    if (!F || !F.form) throw new Error("لم أجد نموذج التعديل");
    MD.setF(F, "message[text]", "<p>" + esc(text).replace(/\n/g, "<br>") + "</p>");
    var sub = F.form.querySelector("input[type=submit],button[type=submit]");
    return MD.submit(F, sub && sub.name ? sub.name : null).then(function(r2){ if (/post\.php\?edit=/.test(r2.url || "")) throw new Error("لم يُقبل التعديل (ربما انتهى وقت التعديل أو لا صلاحية)"); return true; });
  });
}
function forumEditReply(x, mine){
  var last = x.myPosts[x.myPosts.length - 1]; if (!last){ toast("لا يوجد رد"); return; }
  var ta = h("textarea", { rows: "3", style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:6px" }); ta.value = htmlText(last.msg);
  modal("عدّل ردّك", ta, [
    { t: "أرسل التعديل", pri: true, fn: function(){ var txt = ta.value.trim(); if (!txt){ toast("اكتب النص"); return false; } busy(true, "يعدّل الرد…"); editPostWeb(last.id, txt).then(function(){ busy(false); toast("عُدّل الرد ✓"); last.msg = "<p>" + esc(txt).replace(/\n/g, "<br>") + "</p>"; if (mine){ var t2 = mine.querySelector(".myReplyTxt"); if (t2) t2.innerHTML = '<b style="color:#1d6b3a">ردّك:</b> ' + htmlSafe(last.msg); } }, function(e){ busy(false); if (confirm("تعذّر التعديل السريع: " + e.message + "\nفتح صفحة الموقع للتعديل؟")) openInApp(MD.base() + "/mod/forum/post.php?edit=" + last.id); }); } },
    { t: "عدّل في صفحة الموقع", fn: function(){ openInApp(MD.base() + "/mod/forum/post.php?edit=" + last.id); } },
    { t: "إلغاء" }
  ]);
}

function forumFetchAll(cid, cmid){
  var me = MD.st().userid;
  return forumsLoad(cid).then(function(fs){
    if (cmid) fs = fs.filter(function(f){ return f.cmid === cmid; });
    var items = [], ci = 0, ds = [];
    fs.forEach(function(f){ (f.ds || []).forEach(function(d){ ds.push({ fid: f.id, fname: f.name, cmid: f.cmid, did: d.discussion, name: d.name }); }); });
    function next(){
      if (ci >= ds.length) return Promise.resolve(items);
      var d = ds[ci++];
      return MD.ws("mod_forum_get_discussion_posts", { discussionid: d.did, sortby: "created", sortdirection: "ASC" }).then(function(r){
        var posts = r.posts || [], repliedParents = {}, myByParent = {};
        posts.forEach(function(p){ if (p.author && p.author.id === me && p.parentid){ repliedParents[p.parentid] = true; (myByParent[p.parentid] = myByParent[p.parentid] || []).push({ id: p.id, msg: p.message || "" }); } });
        posts.forEach(function(p){ if (p.author && p.author.id === me) return; items.push({ fname: d.fname, dname: d.name, did: d.did, pid: p.id, author: (p.author && p.author.fullname) || "طالب", msg: p.message || "", created: p.timecreated || p.timemodified || 0, replied: !!repliedParents[p.id], myPosts: myByParent[p.id] || [] }); });
      }, function(){}).then(next);
    }
    return next();
  });
}
SCREENS.mforumall = function(a){
  var cid = a.cid, cmid = a.cmid, token = CUR;
  $("ttl").textContent = "الرد على المنتديات";
  var m = $("main");
  if (!MD.logged()){ m.innerHTML = '<div class="alert">سجّل الدخول إلى الموديل أولاً</div>'; return; }
  var key = "cv_fp_" + cid + (cmid ? "_" + cmid : "");
  var seen = DB.get(fseenKey(cid), 0);
  var shownFirst = false;
  BIG.get(key).then(function(c){
    if (c && c.data && CUR === token){ render(c.data, c.t); shownFirst = true; }
    if (!c || !c.data) m.innerHTML = '<div class="card"><p class="mut">يقرأ مشاركات الطلاب…</p></div>';
    var old = c && c.t ? Date.now() - c.t : 1e12;
    if (old > 3 * 3600000 || !c){ refresh(); }
  }).catch(refresh);
  function refresh(){
    forumFetchAll(cid, cmid).then(function(items){
      if (CUR !== token) return;
      BIG.set(key, { t: Date.now(), data: items });
      var typing = [].slice.call(document.querySelectorAll("#fList textarea")).some(function(t){ return t.value.trim(); });
      if (!typing || !shownFirst){ render(items, Date.now()); shownFirst = true; }
    }, function(e){ if (CUR === token && !shownFirst) m.innerHTML = '<div class="alert">' + esc(e.message) + '</div>'; });
  }
  function render(items, t){
    if (CUR !== token) return;
    items = items.slice().sort(function(x, y){ return (y.created || 0) - (x.created || 0); });
    items.forEach(function(x){ x.isNew = !x.replied && x.created > seen; });
    var waiting = items.filter(function(x){ return !x.replied; }), fresh = items.filter(function(x){ return x.isNew; });
    m.innerHTML = "";
    var hd = h("div", { class: "card" }, '<h2>الرد على المنتديات</h2><div class="mut">' + arNum(items.length) + ' مشاركة طالب • آخر تحديث ' + ago(t) + '</div>' +
      '<div class="stat"><div><b style="color:#b3261e">' + arNum(fresh.length) + '</b><span>جديدة</span></div><div><b style="color:#9a5b00">' + arNum(waiting.length) + '</b><span>تنتظر ردّك</span></div><div><b style="color:#1d6b3a">' + arNum(items.length - waiting.length) + '</b><span>رددتَ</span></div></div>');
    m.appendChild(hd);
    var tools = h("div", { class: "tools" });
    tools.appendChild(btn("🔄 حدّث", "", function(){ m.innerHTML = '<div class="card mut">يحدّث…</div>'; shownFirst = false; refresh(); }));
    hd.appendChild(tools);
    var sb = h("input", { placeholder: "بحث باسم الطالب…", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;margin-top:6px" }); hd.appendChild(sb);
    var chips = h("div", { class: "row", style: "flex-wrap:wrap;margin-top:6px" }); hd.appendChild(chips);
    var list = h("div", { id: "fList" }); m.appendChild(list);
    var filt = fresh.length ? "new" : (waiting.length ? "wait" : "all"), q = "";
    sb.oninput = function(){ q = this.value.trim(); draw(); };
    function draw(){
      chips.innerHTML = "";
      [["new", "جديدة", fresh.length], ["wait", "تنتظر ردّك", waiting.length], ["all", "الكل", items.length]].forEach(function(k){ var b = h("button", { class: "chip" + (filt === k[0] ? " on" : "") }, k[1] + " " + arNum(k[2])); b.onclick = function(){ filt = k[0]; draw(); }; chips.appendChild(b); });
      list.innerHTML = "";
      var shown = items.filter(function(x){ return (filt === "all" || (filt === "wait" && !x.replied) || (filt === "new" && x.isNew)) && (!q || x.author.indexOf(q) > -1); });
      if (!shown.length){ list.appendChild(h("div", { class: "card mut" }, "لا شيء هنا 🎉")); return; }
      var curF = null;
      shown.forEach(function(x){ if (x.fname !== curF){ curF = x.fname; list.appendChild(h("div", { class: "mut", style: "font-weight:700;margin:10px 4px 2px;border-bottom:1px solid var(--line)" }, "💬 " + esc(x.fname))); } list.appendChild(card(x)); });
    }
    function card(x){
      var bg = x.replied ? "#eef8f1" : x.isNew ? "#fde8e6" : "#fff4e6", bd = x.replied ? "#b9e0c5" : x.isNew ? "#f3a9a0" : "#f2c98a";
      var c = h("div", { class: "q", style: "background:" + bg + ";border:1.5px solid " + bd });
      var tag = h("span", { class: "tag", style: x.isNew ? "background:#fde8e6;color:#b3261e" : "" }, x.replied ? "رددتَ ✓" : x.isNew ? "🔴 جديد" : "تنتظر ردّك");
      var tt = h("div", { class: "qt" }, esc(x.author) + " "); tt.appendChild(tag);
      tt.appendChild(h("span", { class: "mut", style: "font-weight:400;font-size:12px" }, " · " + esc(x.dname))); c.appendChild(tt);
      c.appendChild(h("div", { style: "line-height:1.8;background:#fff;border-radius:8px;padding:6px;margin:4px 0" }, htmlSafe(x.msg)));
      if (x.replied && x.myPosts && x.myPosts.length){
        var last = x.myPosts[x.myPosts.length - 1];
        var mine = h("div", { class: "myReply", style: "margin-top:6px;background:#e8f5ec;border:1px solid #b9e0c5;border-radius:8px;padding:6px;line-height:1.7" });
        mine.appendChild(h("div", { class: "myReplyTxt" }, '<b style="color:#1d6b3a">ردّك:</b> ' + htmlSafe(last.msg)));
        var erow = h("div", { class: "row", style: "margin-top:4px;flex-wrap:wrap" });
        erow.appendChild(btn("✎ عدّل", "", function(){ forumEditReply(x, mine); }));
        erow.appendChild(btn("🗑 احذف", "", function(){ forumDeleteReply(x, mine); }));
        mine.appendChild(erow);
        c.appendChild(mine);
      }
      var ta = h("textarea", { rows: "2", placeholder: x.replied ? "رد مرة أخرى…" : "اكتب ردّك…", style: "width:100%;border:1px solid var(--line);border-radius:8px;padding:6px" });
      var stt = h("div", { class: "mut", style: "font-size:12.5px;margin-top:4px" }, x.replied ? "لديك رد سابق على هذه المشاركة" : "");
      var row = h("div", { class: "row", style: "margin-top:6px;flex-wrap:wrap" });
      row.appendChild(btn("رد وانتقل ↓", "pri", function(){ send(x, ta, stt, c, tag, true); }));
      row.appendChild(btn("رد", "", function(){ send(x, ta, stt, c, tag, false); }));
      row.appendChild(btn("اقتراح ذكي", "", function(){ busy(true, "يكتب اقتراحاً…"); aiCall([{ text: "موضوع نقاش: " + x.dname + "\nمشاركة طالب (دون اسمه): " + htmlText(x.msg) + "\nاكتب رد معلم قصيراً مشجعاً يصحّح الخطأ إن وُجد ويحفّز التفكير، بالعربية الفصحى البسيطة. أخرج JSON: {\"text\":\"الرد\"}" }], { temp: 0.6 }).then(function(r){ busy(false); ta.value = clean(r.text || ""); }, function(e){ busy(false); alert(e.message); }); }));
      c.appendChild(ta); c.appendChild(row); c.appendChild(stt);
      return c;
    }
    function send(x, ta, stt, c, tag, goNext){
      var txt = ta.value.trim(); if (!txt){ toast("اكتب ردّاً"); return; }
      stt.textContent = "يُرفع في الخلفية…"; ta.disabled = true;
      function showMine(){ if (c.querySelector(".myReply")) return; var mine = h("div", { class: "myReply", style: "margin-top:6px;background:#e8f5ec;border:1px solid #b9e0c5;border-radius:8px;padding:6px;line-height:1.7" }, '<b style="color:#1d6b3a">ردّك:</b> ' + esc(txt)); c.insertBefore(mine, stt); }
      TASK.start("رد منتدى: " + x.author, [{ type: "freply", label: x.author, spec: { postid: x.pid, subject: "رد: " + (x.dname || ""), message: esc(txt).replace(/\n/g, "<br>") } }], { minimized: true, done: function(o){
        var s0 = o.steps[0];
        if (s0.status === "ok"){ x.replied = true; x.isNew = false; c.style.background = "#eef8f1"; c.style.borderColor = "#b9e0c5"; tag.textContent = "رددتَ ✓"; stt.textContent = /مؤجّل/.test(s0.note || "") ? "سيُرفع في الخلفية ⏳" : "تم الرد ✓"; showMine(); ta.style.display = "none"; }
        else { ta.disabled = false; stt.textContent = "لم يُرفع بعد — افتح شريط العمليات للمحاولة أو التأجيل"; }
      } });
      if (goNext){ var cards = list.querySelectorAll(".q textarea"); for (var i = 0; i < cards.length; i++){ if (cards[i] === ta){ for (var j = i + 1; j < cards.length; j++){ if (!cards[j].disabled){ cards[j].focus(); cards[j].scrollIntoView({ block: "center" }); break; } } break; } } }
    }
    draw();
    DB.set(fseenKey(cid), Math.floor(Date.now() / 1000));
  }
};

/* قائمة الأسابيع للتصحيح: تفتح من الذاكرة فوراً ثم تحدّث الأرقام حيّاً من الموقع.
   المنتديات تذهب مباشرة لصفحة موحّدة بكل المشاركات. */
(function(){
  var _wp = weekPicker;
  weekPicker = function(cid, kind){
    if (kind === "forum"){ go("mforumall", { cid: cid }); return; }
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
  };
})();

/* سهم الرجوع العلوي: من شاشة التصحيح يعيد لقائمة أسابيع التصحيح بدل الرئيسية */
(function(){
  if (typeof back !== "function") return;
  var _back = back;
  back = function(){
    if (CUR && CUR.s === "mgrade" && CUR.a){ var cid = CUR.a.courseid || CUR.a.cid; if (cid){ _back(); weekPicker(cid, "grade"); return; } }
    _back();
  };
  var bb = document.getElementById("bBack"); if (bb) bb.onclick = back;
})();

/* =========================================================
   ٢. لوحة الإنجاز: إطارات، ٣ طلاب في الصف
   ========================================================= */
var ACHIEVE_THEMES = { "بنفسجي": { pri: "#3f3d9e", soft: "#eeedfb", acc: "#b8762a", ink: "#23213f" }, "ذهبي": { pri: "#9a6b1a", soft: "#fdf6e6", acc: "#7a1f3d", ink: "#3d2a05" }, "أخضر": { pri: "#1d6b3a", soft: "#e8f5ec", acc: "#9a6b1a", ink: "#0f3d20" }, "أزرق": { pri: "#185FA5", soft: "#E6F1FB", acc: "#0F6E56", ink: "#0C2C4F" }, "عنابي": { pri: "#7a1f3d", soft: "#fbeaf0", acc: "#b8762a", ink: "#3d0f1f" } };
achieveImg = function(cname, g){
  var themeNames = Object.keys(ACHIEVE_THEMES);
  var curTheme = PREF.get("achTheme", "بنفسجي"), curTpl = PREF.get("achTpl", "cards");
  var body = h("div", null);
  body.appendChild(h("p", { class: "mut", style: "margin:2px 0" }, "النمط:"));
  var tplRow = h("div", { class: "row", style: "flex-wrap:wrap" });
  [["cards", "بطاقات"], ["list", "قائمة"], ["grid", "شبكة ٣"]].forEach(function(t){ var b = h("button", { class: "chip" + (curTpl === t[0] ? " on" : "") }, t[1]); b.onclick = function(){ curTpl = t[0]; [].forEach.call(tplRow.children, function(c){ c.classList.remove("on"); }); b.classList.add("on"); }; tplRow.appendChild(b); });
  body.appendChild(tplRow);
  body.appendChild(h("p", { class: "mut", style: "margin:8px 0 2px" }, "اللون:"));
  var colRow = h("div", { class: "row", style: "flex-wrap:wrap" });
  themeNames.forEach(function(n){ var p = ACHIEVE_THEMES[n]; var b = h("button", { class: "chip" + (curTheme === n ? " on" : ""), style: "border:2px solid " + p.pri + ";color:" + p.pri }, n); b.onclick = function(){ curTheme = n; [].forEach.call(colRow.children, function(c){ c.classList.remove("on"); }); b.classList.add("on"); }; colRow.appendChild(b); });
  body.appendChild(colRow);
  modal("لوحة الشرف: اختر النمط واللون", body, [{ t: "أنشئ الصورة", pri: true, fn: function(){ PREF.set("achTheme", curTheme); PREF.set("achTpl", curTpl); renderAchieve(cname, g, ACHIEVE_THEMES[curTheme], curTpl); } }, { t: "إلغاء" }]);
};
function renderAchieve(cname, g, S2, tpl){
  var teacher = PREF.get("teacherName", "المعلم أيمن المفتي");
  var names = (g.l || []).map(function(u){ return u.fullname; });
  var inner;
  if (!names.length) inner = '<div style="text-align:center;padding:30px;font-size:22px;color:' + S2.acc + '">لا يوجد طلاب في هذه الفئة بعد</div>';
  else if (tpl === "list") inner = '<div style="display:flex;flex-direction:column;gap:8px">' + names.map(function(n, i){ return '<div style="background:#fff;border-radius:12px;padding:12px 14px;font-weight:700;color:' + S2.ink + ';font-size:19px;display:flex;align-items:center;gap:10px"><span style="background:' + S2.pri + ';color:#fff;border-radius:50%;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;font-size:15px">' + arNum(i + 1) + '</span>⭐ ' + esc(n) + '</div>'; }).join("") + '</div>';
  else { var cols = tpl === "grid" ? 3 : 2; inner = '<div style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:10px">' + names.map(function(n){ return '<div style="background:#fff;border:2px solid ' + S2.soft + ';border-radius:14px;padding:14px 8px;text-align:center;font-weight:800;color:' + S2.ink + ';min-height:64px;display:flex;align-items:center;justify-content:center;word-break:break-word;font-size:18px;line-height:1.4">⭐ ' + esc(n) + '</div>'; }).join("") + '</div>'; }
  var html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0"><div dir="rtl" style="font-family:Tahoma,Arial;background:' + S2.soft + ';padding:22px;box-sizing:border-box;width:100%">' +
    '<div style="background:' + S2.pri + ';color:#fff;border-radius:20px;padding:20px;text-align:center;margin-bottom:18px"><div style="font-size:44px">🏆</div><div style="font-size:30px;font-weight:bold">لوحة الشرف</div><div style="font-size:20px;margin-top:6px">' + esc(g.t) + '</div><div style="font-size:16px;opacity:.85;margin-top:4px">' + esc(cname) + '</div></div>' +
    inner +
    '<div style="text-align:center;font-size:19px;color:' + S2.acc + ';font-weight:bold;margin-top:18px">بارك الله فيكم، وإلى مزيد من التميز 👏</div>' +
    '<div style="background:' + S2.ink + ';color:#fff;border-radius:12px;padding:10px;text-align:center;font-size:16px;margin-top:14px">إعداد ' + esc(teacher) + '</div></div></body></html>';
  htmlImage(html, "لوحة_الشرف.png", "لوحة الشرف");
}

/* =========================================================
   ٣. تسليط الضوء على أسبوع (أو إزالته) من بطاقة القسم
   ========================================================= */
STEPX.markSec = function(s){ return legacy("/course/view.php?id=" + s.cid + "&marker=" + s.marker).then(function(){ return s.marker ? "سُلّط الضوء" : "أُزيل"; }); };
function toggleHighlight(cid, sectionNum, on){
  busy(true, on ? "يميّز الأسبوع…" : "يزيل التمييز…");
  legacy("/course/view.php?id=" + cid + "&marker=" + (on ? sectionNum : 0)).then(function(){ busy(false); PREF.set("marker_" + cid, on ? sectionNum : -1); MD.clearCache && MD.clearCache(); toast(on ? "تمّ التمييز ⭐ (الموديل يسمح بأسبوع مميّز واحد)" : "أُزيل التمييز"); if (CUR && CUR.s === "mcourse") SCREENS.mcourse(cid); }, function(e){ busy(false); alert(e.message); });
}
/* قراءة الأسبوع المميّز فعلاً من الموقع، لتكون النجمة دقيقة */
function syncMarker(cid){
  return MD.page("/course/view.php?id=" + cid).then(function(r){
    var d = new DOMParser().parseFromString(r.text, "text/html");
    var cur = d.querySelector("li.section.current, .course-section.current, [data-for='section'].current, li.current[id^='section-']");
    var num = -1;
    if (cur){ var dn = cur.getAttribute("data-number"); if (dn != null && dn !== "") num = +dn; else { var mm = /section-(\d+)/.exec(cur.id || ""); if (mm) num = +mm[1]; } }
    PREF.set("marker_" + cid, num);
    return num;
  });
}
/* بعد فتح الشعبة، نقرأ التمييز الحقيقي ونعيد الرسم إن اختلف */
(function(){
  var _mc = SCREENS.mcourse;
  SCREENS.mcourse = function(cid){ _mc(cid); if (cid == null) return; var tok = CUR, prev = PREF.get("marker_" + cid, -2); syncMarker(cid).then(function(num){ if (CUR === tok && CUR.s === "mcourse" && num !== prev) _mc(cid); }).catch(function(){}); };
})();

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
var EX_LOADING = {};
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
  return fetchPage(detailUrl, 0).then(function(){
    var seenS = {}, uniq = [];
    all.forEach(function(r){ var k = r.id ? "i" + r.id : "n" + r.name; if (seenS[k]) return; seenS[k] = 1; uniq.push(r); });
    return uniq;
  });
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
  var token = CUR;
  /* افتح فوراً من المحفوظ، ثم حدّث قائمة الاختبارات في الخلفية */
  BIG.get("cv_exopts_" + cid).then(function(c){ return c && c.data; }).catch(function(){ return null; }).then(function(cachedOpts){
    if (CUR !== token) return;
    drawExamHome(cid, cachedOpts || [], !cachedOpts);
    examReportUrl(cid).then(function(url){ examReportUrlCache[cid] = url; return examSelectForm(url); }).then(function(S){
      if (CUR !== token || CUR.s !== "mexams") return;
      BIG.set("cv_exopts_" + cid, { t: Date.now(), data: S.opts });
      fillExamOpts(cid, S.opts);
    }, function(e){ if (CUR === token) { var st = document.getElementById("exOptsNote"); if (st) st.innerHTML = '<span class="mut">تعذّر تحديث قائمة الاختبارات (' + esc(e.message) + '). استخدم «صفحة الموقع».</span>'; } });
  });
};
function drawExamHome(cid, opts, loading){
  var m = $("main"); m.innerHTML = "";
  var hd = h("div", { class: "card" }, '<h2>📝 الامتحانات الشهرية</h2><p class="mut">اختر الاختبار المركزي لعرض نتائج شعبتك.</p>');
  m.appendChild(hd);
  var sel = h("select", { id: "exSel", style: "width:100%;border:1px solid var(--line);border-radius:10px;padding:9px" });
  hd.appendChild(sel);
  hd.appendChild(h("div", { id: "exOptsNote", style: "margin-top:4px" }, loading ? '<span class="mut">يحمّل قائمة الاختبارات…</span>' : ''));
  var tools = h("div", { class: "tools" });
  tools.appendChild(btn("اعرض النتائج", "pri", function(){ if (!sel.value) { toast("انتظر تحميل قائمة الاختبارات"); return; } loadExam(cid, sel.value, sel.options[sel.selectedIndex].textContent, false); }));
  tools.appendChild(btn("حدّث من الموقع", "", function(){ if (!sel.value) return; loadExam(cid, sel.value, sel.options[sel.selectedIndex].textContent, true); }));
  tools.appendChild(btn("صفحة الموقع", "", function(){ siteExamReport(cid); }));
  hd.appendChild(tools);
  var out = h("div", { id: "exOut" }); m.appendChild(out);
  fillExamOpts(cid, opts);
  var last = PREF.get("exLastV_" + cid, "");
  if (last){
    if (EX_LOADING[cid + "_" + last]){
      out.innerHTML = '<div class="card mut">يُنشئ التقرير ويقرأ تفاصيل الطلبة…</div>';
      var tk = CUR;
      (function wait(){ if (CUR !== tk || CUR.s !== "mexams") return; if (!EX_LOADING[cid + "_" + last]){ BIG.get("cv_exr_" + cid + "_" + last).then(function(c){ if (c && c.data && CUR === tk) drawExamRes(cid, last, c.data, c.t); }); return; } setTimeout(wait, 1200); })();
    } else BIG.get("cv_exr_" + cid + "_" + last).then(function(c){ if (c && c.data && CUR.s === "mexams") drawExamRes(cid, last, c.data, c.t); });
  }
}
function fillExamOpts(cid, opts){
  var sel = document.getElementById("exSel"); if (!sel || !opts || !opts.length) return;
  var last = PREF.get("exLastV_" + cid, ""), cur = sel.value;
  sel.innerHTML = "";
  opts.forEach(function(o){ var op = h("option", { value: o.v }, o.t); if (o.v === (cur || last)) op.selected = true; sel.appendChild(op); });
  var note = document.getElementById("exOptsNote"); if (note) note.innerHTML = "";
}
function loadExam(cid, v, label, force){
  PREF.set("exLastV_" + cid, v);
  var out = $("exOut") || $("main");
  if (!force){ BIG.get("cv_exr_" + cid + "_" + v).then(function(c){ if (c && c.data){ drawExamRes(cid, v, c.data, c.t); } else fetchExam(); }).catch(fetchExam); }
  else fetchExam();
  function fetchExam(){
    var o2 = $("exOut"); if (o2) o2.innerHTML = '<div class="card mut">يُنشئ التقرير ويقرأ تفاصيل الطلبة… تقدر تنتقل لشاشة أخرى أو تطبيق آخر، وسيكمل ويصلك تنبيه عند الجهوز.</div>';
    var token = CUR, key = cid + "_" + v;
    EX_LOADING[key] = true;
    /* خدمة التقدّم تُبقي القراءة حيّة حتى والتطبيق في الخلفية (وأنت على تطبيق آخر) */
    try { if (window.MTA && MTA.progress) MTA.progress("تقرير الامتحان", "يقرأ تفاصيل «" + label + "»…", 0); } catch(e){}
    examRunReport(cid, v).then(function(rows){
      /* يُحفظ دائماً حتى لو انتقلت لمكان آخر، ويظهر فوراً عند العودة */
      BIG.set("cv_exr_" + cid + "_" + v, { t: Date.now(), data: { label: label, rows: rows } });
      var sv = PREF.get("exSaved_" + cid, []); if (!sv.some(function(x){ return x.v === v; })){ sv.push({ v: v, label: label }); PREF.set("exSaved_" + cid, sv); }
      delete EX_LOADING[key];
      try { if (window.MTA && MTA.progressDone) MTA.progressDone("تقرير «" + label + "» جاهز ✓"); } catch(e){}
      if (CUR === token && CUR.s === "mexams"){ drawExamRes(cid, v, { label: label, rows: rows }, Date.now()); }
      else toast("✓ تقرير «" + label + "» جاهز الآن", 5000);
    }, function(e){ delete EX_LOADING[key]; try { if (window.MTA && MTA.progressDone) MTA.progressDone("تعذّر إنشاء تقرير «" + label + "»"); } catch(_){} var oo = $("exOut"); if (CUR === token && oo && CUR.s === "mexams") oo.innerHTML = '<div class="alert">' + esc(e.message) + ' — جرّب «صفحة الموقع».</div>'; else toast("تعذّر إنشاء تقرير «" + label + "»", 4000); });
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
  tools.appendChild(btn("راسل من لم يُتمّ (" + arNum(notDone.length) + ")", "pri", function(){ msgExam(cid, notDone, "متابعة الامتحان: " + data.label); }));
  tools.appendChild(btn("راسل من لم يحاول (" + arNum(none.length) + ")", "", function(){ msgExam(cid, none, "متابعة الامتحان: " + data.label); }));
  tools.appendChild(btn("🏆 لوحة شرف للمتمّين (" + arNum(done.length) + ")", "", function(){ if (!done.length){ toast("لا يوجد من أتمّ بعد"); return; } achieveImg(data.label, { t: "متمّو " + data.label, l: done.map(function(r){ return { fullname: r.name }; }) }); }));
  tools.appendChild(btn("📞 اتصل بالتالي", "", function(){ importCallsFromExam(none.concat(started), data.label, true); }));
  tools.appendChild(btn("➕ أضف للمكالمات", "", function(){ importCallsFromExam(none.concat(started), data.label, false); }));
  tools.appendChild(btn("أعد كلمات مرور من لم يحاول", "", function(){ pwExam(none); }));
  tools.appendChild(btn("📋 اعتمد كشف الشعبة", "", function(){ adoptKashf(cid); }));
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
      if (r.phones && r.phones.length){ it.appendChild(btn("📞", "", function(){ callOne(r); })); it.appendChild(btn("💬", "", function(){ msgExam(cid, [r], data.label); })); }
      else it.appendChild(h("span", { class: "mut", style: "font-size:12px" }, "لا رقم"));
      d.appendChild(it);
    });
    out.appendChild(d);
  });
  function callOne(r){ if (window.MTA && MTA.openUrl) MTA.openUrl("tel:" + r.phones[0]); importCallsFromExam([r], data.label, false); }
}
/* مطابقة اسم الطالب بكشوفك: الكشف المعتمد للشعبة أولاً، ثم باقي الكشوف */
function commonTok(a, b){ return a.filter(function(x){ return b.indexOf(x) > -1; }).length; }
function matchKashf(name, cid){
  var nm = nmTokens(name); if (nm.length < 2) return null;
  var adopted = PREF.get("exKashf_" + cid, "");
  var order = CLASSES.slice();
  if (adopted) order.sort(function(a, b){ return (b.id === adopted ? 1 : 0) - (a.id === adopted ? 1 : 0); });
  for (var ci = 0; ci < order.length; ci++){ var cls = order[ci], rows = cls.rows || [];
    for (var ri = 0; ri < rows.length; ri++){ var s = stuInfo(cls, rows[ri]); var t = nmTokens(s.full); if (t.length < 2) continue;
      var c = commonTok(nm, t);
      if (t[0] === nm[0] && (t[t.length - 1] === nm[nm.length - 1] || c >= 3) && c >= Math.min(3, Math.min(nm.length, t.length))) return s; } }
  return null;
}
function cleanPhones(raw){ var ps = splitPhones(raw || ""); return ps.join(" , "); }
function examPeople(cid, list){
  return list.map(function(r){
    var s = matchKashf(r.name, cid);
    if (s) return { name: s.full || r.name, first: s.first || "", last: s.last || "", id: s.id || "", phone: cleanPhones(s.phone || (r.phones || []).join(" ")), extra: r };
    var p = (r.name || "").trim().split(/\s+/);
    return { name: r.name, first: p[0] || "", last: p.length > 1 ? p[p.length - 1] : "", id: "", phone: cleanPhones((r.phones || []).join(" ")), extra: r };
  });
}
function msgExam(cid, list, title){ var ppl = examPeople(cid, list).filter(function(p){ return p.phone; }); if (!ppl.length){ toast("لا توجد أرقام لهؤلاء الطلاب"); return; } openMessages(ppl, title, { tplKey: "exMsg", tplDef: "السلام عليكم، الطالب {الاسم الأول} {العائلة} لم يُكمل الاختبار الشهري بعد. نرجو حثّه على حلّه قبل انتهاء الموعد. شكراً لتعاونكم." }); }
function adoptKashf(cid){ if (!CLASSES.length){ toast("لا توجد كشوف محفوظة. أضف كشف الشعبة من «كشوفي»"); return; } var cur = PREF.get("exKashf_" + cid, ""); var b = h("div"); CLASSES.forEach(function(cls){ var it = h("button", { class: "list-item", style: "width:100%;text-align:start" }, '<b>' + esc(cls.name) + '</b><span class="mut">' + arNum((cls.rows || []).length) + ' طالباً' + (cls.id === cur ? ' • المعتمد ✓' : '') + '</span>'); it.onclick = function(){ PREF.set("exKashf_" + cid, cls.id); closeTop(); toast("اعتُمد «" + cls.name + "» لهذه الشعبة"); }; b.appendChild(it); }); modal("اعتمد كشف هذه الشعبة", b, [{ t: "إلغاء" }]); }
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


/* =========================================================
   طابور الرفع المؤجّل في الخلفية (٦ محاولات ثم خيار الرفع لاحقاً)
   ========================================================= */
var STEPX_WS = {
  freply: function(s){ return [{ fn: "mod_forum_add_discussion_post", params: MD.flat({ postid: s.postid, subject: s.subject, message: s.message }) }]; },
  gsave: function(s){ return [{ fn: "mod_assign_save_grade", params: MD.flat({ assignmentid: s.aid, userid: s.uid, grade: s.grade, attemptnumber: -1, addattempt: 0, workflowstate: "", applytoall: 1, plugindata: { assignfeedbackcomments_editor: { text: String(s.fb || ""), format: 2 } } }) }]; }
};
function ensureAuth(){ try { if (window.MTA && MTA.setAuth && MD.logged()) MTA.setAuth(MD.base(), MD.st().token); } catch(e){} }
function askDefer(o, done){
  var fl = o.steps.filter(function(s){ return s.status === "fail"; });
  var canBg = fl.filter(function(s){ return STEPX_WS[s.type]; }).length;
  var body = h("div", null, '<p>تعذّر إتمام <b>' + arNum(fl.length) + '</b> عملية بعد ٦ محاولات (الموقع مضغوط على الأرجح).</p>' + (canBg ? '<p class="mut">«الرفع لاحقاً» يحفظها ويرفعها في الخلفية حتى تنجح، ويصلك إشعار عند النجاح.</p>' : '<p class="mut">سيُعاد محاولتها تلقائياً عند فتح التطبيق لاحقاً.</p>'));
  modal("لم تكتمل بعض العمليات", body, [
    { t: "حاول مجدداً الآن", pri: true, fn: function(){ o._asked = false; TASK.resume(o, true); } },
    { t: canBg ? "الرفع لاحقاً في الخلفية" : "لاحقاً عند الفتح", fn: function(){ deferSteps(o); if (done) done(o); } },
    { t: "تجاهل", fn: function(){ if (done) done(o); } }
  ]);
}
function deferSteps(o){
  ensureAuth();
  var ops = [];
  o.steps.forEach(function(s){
    if (s.status !== "fail") return;
    if (STEPX_WS[s.type]){ ops.push({ id: uid(), label: (o.title + " — " + s.label).slice(0, 80), calls: STEPX_WS[s.type](s.spec) }); s.status = "ok"; s.note = "مؤجّل للرفع في الخلفية ⏳"; }
    else s.note = "سيُكمل عند فتح التطبيق لاحقاً";
  });
  if (ops.length && window.MTA && MTA.opEnqueue){ try { MTA.opEnqueue(JSON.stringify(ops)); toast("حُفظ " + arNum(ops.length) + " عملية للرفع في الخلفية ⏳", 4000); } catch(e){ toast("تعذّر جدولة الرفع الخلفي"); } }
  else if (ops.length) toast("الرفع الخلفي غير متاح على هذا الجهاز");
  else toast("ستُستكمل عند فتح التطبيق");
  try { TASK.open(o); } catch(e){}
}
/* عند فتح التطبيق: ثبّت بيانات الدخول للطابور، وادفعه ليكمل ما تبقى */
setTimeout(function(){ ensureAuth(); try { if (window.MTA && MTA.opFlush) MTA.opFlush(); } catch(e){} }, 3500);

/* =========================================================
   متمّو الامتحانات الشهرية في لوحة الإنجاز الرئيسية
   ========================================================= */
(function(){
  if (typeof SCREENS.achieve !== "function") return;
  var _a = SCREENS.achieve;
  SCREENS.achieve = function(cid){
    _a(cid);
    var tok = CUR;
    var sv = PREF.get("exSaved_" + cid, []); if (!sv.length) return;
    Promise.all(sv.map(function(e){ return BIG.get("cv_exr_" + cid + "_" + e.v).then(function(c){ return { e: e, d: c && c.data }; }).catch(function(){ return null; }); })).then(function(res){
      if (CUR !== tok || CUR.s !== "achieve") return;
      var hd = $("main").querySelector(".card"); if (!hd || hd.querySelector(".exAch")) return;
      res.forEach(function(x){
        if (!x || !x.d) return;
        var done = (x.d.rows || []).filter(function(r){ return r.cat === "done"; });
        if (!done.length) return;
        var g = { t: "أتمّوا اختبار: " + x.e.label, l: done.map(function(r){ return { fullname: r.name }; }) };
        var it = h("div", { class: "list-item exAch" }, '<div class="grow"><b>' + esc(g.t) + '</b><span class="mut">' + arNum(g.l.length) + ' طالباً</span></div>');
        it.appendChild(btn("صورة التهنئة", "pri", function(){ achieveImg("", g); }));
        it.appendChild(btn("نص", "", function(){ copyText("🌟 " + g.t + " 🌟\n" + g.l.map(function(u, i){ return arNum(i + 1) + ". " + u.fullname; }).join("\n") + "\nبارك الله فيكم وإلى مزيد من التميز 👏\nإعداد " + PREF.get("teacherName", "المعلم أيمن المفتي")); }));
        hd.appendChild(it);
      });
    });
  };
})();

/* ترقية لمرة واحدة: المقدمة الافتراضية لواتساب تصبح 972 (الأكثر نجاحاً)، مع إبقاء التذكّر لكل رقم */
(function(){ try { if (!PREF.get("ccMig972", false)){ PREF.set("cc", "972"); PREF.set("ccMig972", true); } } catch(e){} })();
