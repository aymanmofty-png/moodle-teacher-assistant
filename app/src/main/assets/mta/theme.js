/* ===========================================================================
   theme.js — طبقة تجميل موحّدة لكامل التطبيق + وضع ليلي/نهاري
   تُحمّل أخيراً فتُعيد تنسيق كل الشاشات دفعةً واحدة دون تعديل كل شاشة.
   لا تؤثّر على صور/تقارير التصدير (تُرسم في سياق منفصل وتبقى فاتحة للطباعة).
   =========================================================================== */
(function(){
  "use strict";
  var CSS = [
    ":root{--rad:16px}",
    /* الترويسة */
    ".top{background:linear-gradient(135deg,var(--pri),var(--pri2));box-shadow:0 2px 14px rgba(30,28,80,.22)}",
    ".ib{background:rgba(255,255,255,.16);border:0;color:#fff;border-radius:10px;padding:7px 10px;font-weight:700;font-size:14px}",
    ".ib:active{background:rgba(255,255,255,.28)}",
    /* البطاقات + عنوان بشريط جانبي */
    ".card{box-shadow:0 1px 2px rgba(31,29,58,.05),0 6px 20px rgba(31,29,58,.07);border-color:rgba(227,225,240,.9)}",
    ".card>h2:first-child{display:flex;align-items:center;gap:9px;font-size:17px;margin:0 0 11px;padding-bottom:9px;border-bottom:1px solid var(--line)}",
    ".card>h2:first-child::before{content:'';flex:none;width:4px;height:19px;border-radius:3px;background:linear-gradient(var(--pri),var(--pri2))}",
    /* الأزرار */
    ".btn{border-radius:12px;transition:transform .12s,box-shadow .2s,filter .15s}",
    ".btn:active{transform:translateY(1px)}",
    ".btn.pri{background:linear-gradient(135deg,var(--pri),var(--pri2));border-color:transparent;box-shadow:0 3px 11px rgba(63,61,158,.28)}",
    ".btn.acc{background:linear-gradient(135deg,var(--acc),#dea24a);border-color:transparent;box-shadow:0 3px 11px rgba(201,134,43,.28)}",
    ".btn.pri:active,.btn.acc:active{filter:brightness(.95)}",
    ".btn:focus-visible{outline:2px solid var(--pri2);outline-offset:2px}",
    /* الرقائق */
    ".chip{border:1px solid var(--line);transition:.15s}",
    ".chip.on{box-shadow:0 2px 9px rgba(63,61,158,.3);border-color:transparent}",
    /* الحقول: حلقة تركيز */
    "input:focus,textarea:focus,select:focus{outline:none;border-color:var(--pri2) !important;box-shadow:0 0 0 3px rgba(91,88,201,.16)}",
    /* التجانب (الشاشة الرئيسية) */
    ".tiles{gap:10px}",
    ".tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;min-width:104px;flex:1 1 104px;max-width:160px;padding:15px 10px;border-radius:18px;border:1px solid rgba(255,255,255,.45);box-shadow:0 6px 16px rgba(31,29,58,.1);transition:transform .15s,box-shadow .2s;text-align:center;line-height:1.35}",
    ".tile:active{transform:translateY(2px);box-shadow:0 3px 10px rgba(31,29,58,.12)}",
    ".tile.last{outline:2px solid rgba(255,255,255,.7);outline-offset:-2px}",
    ".tile svg{width:30px;height:30px;opacity:.95}",
    ".tile b{font-size:15px;font-weight:800;display:block}",
    ".tile small{font-size:11.5px;opacity:.82;display:block}",
    /* عناصر القوائم والنوافذ */
    ".list-item{transition:.15s;box-shadow:0 1px 3px rgba(31,29,58,.05)}",
    ".det{box-shadow:0 1px 3px rgba(31,29,58,.05)}",
    ".busy .card{box-shadow:0 22px 64px rgba(20,18,50,.35)}",
    ".pill-soft{border-radius:14px}",
    /* ===== الوضع الليلي (اختياري، لا يؤثّر على صور التصدير) ===== */
    "html[data-theme=dark]{--bg:#14132a;--card:#1f1e3c;--ink:#edecff;--mut:#a7a4c8;--line:#302e55;--soft:#2a2850;--accs:#33240f;--oks:#13303a}",
    "html[data-theme=dark] body{background:var(--bg);color:var(--ink)}",
    "html[data-theme=dark] .btn{background:#262447;color:var(--ink);border-color:var(--line)}",
    "html[data-theme=dark] .btn.pri{background:linear-gradient(135deg,var(--pri),var(--pri2));color:#fff}",
    "html[data-theme=dark] .btn.acc{background:linear-gradient(135deg,var(--acc),#dea24a);color:#fff}",
    "html[data-theme=dark] input,html[data-theme=dark] textarea,html[data-theme=dark] select{background:#15142c;color:var(--ink);border-color:var(--line)}",
    "html[data-theme=dark] .q{background:#1b1a36}",
    "html[data-theme=dark] .cp{background:#262447;color:#cfcaff;border-color:var(--line)}",
    "html[data-theme=dark] .code{background:#0f0e22;color:#d8d6ff}",
    "html[data-theme=dark] .card .tools{background:var(--card) !important}",
    "html[data-theme=dark] .busy{background:rgba(10,9,26,.9) !important}",
    "html[data-theme=dark] .spin{border-color:#2f2c55;border-top-color:var(--pri2)}"
  ].join("\n");

  var st = document.createElement("style"); st.id = "mtaTheme"; st.textContent = CSS;
  document.head.appendChild(st);

  /* تطبيق الوضع المحفوظ */
  function getTheme(){ try { return PREF.get("uiTheme", "light"); } catch(e){ return "light"; } }
  function applyTheme(t){ document.documentElement.setAttribute("data-theme", t === "dark" ? "dark" : "light"); }
  applyTheme(getTheme());

  /* زرّ التبديل في الترويسة */
  function sun(){ return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>'; }
  function moon(){ return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8z"/></svg>'; }
  function refreshBtn(b){ var dark = getTheme() === "dark"; b.innerHTML = dark ? sun() : moon(); b.title = dark ? "الوضع النهاري" : "الوضع الليلي"; }

  function mountToggle(){
    var top = document.querySelector(".top"); if (!top || document.getElementById("bTheme")) return;
    var b = document.createElement("button"); b.className = "ib"; b.id = "bTheme"; b.setAttribute("aria-label", "تبديل المظهر");
    refreshBtn(b);
    b.onclick = function(){ var t = getTheme() === "dark" ? "light" : "dark"; try { PREF.set("uiTheme", t); } catch(e){} applyTheme(t); refreshBtn(b); };
    var set = document.getElementById("bSet");
    if (set && set.parentNode === top) top.insertBefore(b, set); else top.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountToggle); else mountToggle();
})();
