/* ===== مساعد معلم موديل: النواة المشتركة (الاتصال، الإكسل، التصدير، الأوامر، الاختيارات المحفوظة) ===== */

/* ---------- الاختيارات المحفوظة ---------- */
var PREF = {
  get: function(k, d){ var p = S.prefs || {}; return p[k] === undefined ? d : p[k]; },
  set: function(k, v){ S.prefs = S.prefs || {}; S.prefs[k] = v; saveS(); },
  reset: function(){ S.prefs = {}; delete S.mstyle; delete S.planQuizN; saveS(); }
};

/* ---------- نوافذ عامة ---------- */
function modal(title, bodyEl, buttons, opts){
  opts = opts || {};
  var box = h("div", { class: "busy show", style: "background:rgba(30,28,70,.55);z-index:94;align-items:stretch;padding:12px" });
  var c = h("div", { class: "card", style: "max-width:640px;width:100%;margin:auto;max-height:92vh;overflow:auto;text-align:start" });
  c.appendChild(h("h2", null, esc(title)));
  if (bodyEl) c.appendChild(bodyEl);
  var t = h("div", { class: "tools", style: "position:sticky;bottom:-14px;background:#fff;padding:8px 0" });
  (buttons || [{ t: "إغلاق" }]).forEach(function(b){
    var x = h("button", { class: "btn " + (b.pri ? "pri" : "") + (b.acc ? " acc" : "") }, esc(b.t));
    x.onclick = function(){ var r = b.fn ? b.fn() : true; if (r !== false) box.remove(); };
    t.appendChild(x);
  });
  c.appendChild(t); box.appendChild(c); document.body.appendChild(box);
  box.close = function(){ box.remove(); };
  return box;
}
/* موافقة أو رفض لكل ما يقترحه الذكاء الاصطناعي */
function approve(title, html, onOk, onNo){
  modal(title, h("div", { class: "out", style: "font-size:15px" }, html), [
    { t: "موافق", pri: true, fn: function(){ onOk && onOk(); } },
    { t: "رفض", fn: function(){ onNo && onNo(); toast("رُفض الاقتراح"); } }
  ]);
}
function logBox(title){
  var lg = h("div", { class: "out", style: "font-size:14px;max-height:50vh;overflow:auto" });
  var m = modal(title, lg, [{ t: "إغلاق" }]);
  return { add: function(t, ok){ lg.appendChild(h("div", { style: "color:" + (ok === false ? "#b3261e" : ok ? "#2f6f8f" : "inherit") }, esc(t))); lg.scrollTop = 1e6; }, box: m };
}

/* ---------- الجسر الأصلي (أندرويد) ---------- */
var NATIVE = !!(window.MTA && window.MTA.http);
var NET = (function(){
  var cbs = {}, n = 0;
  window.MTA_CB = function(id, res){ var c = cbs[id]; if (c){ delete cbs[id]; c(res); } };
  function call(method, args){
    return new Promise(function(res){ var id = "c" + (++n) + "_" + Date.now(); cbs[id] = res; MTA[method].apply(MTA, [id].concat(args)); });
  }
  function enc(pairs){ return pairs.map(function(p){ return encodeURIComponent(p[0]) + "=" + encodeURIComponent(p[1] == null ? "" : p[1]); }).join("&"); }
  /* spec: {method,url,form:[[k,v]],json,body,multipart:[{name,value}|{name,filename,mime,b64}],binary,saveAs,headers} */
  function req(spec){
    spec = Object.assign({ method: "GET", headers: {} }, spec);
    if (spec.form){ spec.body = enc(spec.form); spec.headers["Content-Type"] = "application/x-www-form-urlencoded"; delete spec.form; }
    if (spec.json !== undefined){ spec.body = JSON.stringify(spec.json); spec.headers["Content-Type"] = "application/json"; delete spec.json; }
    var p;
    if (window.MTA && MTA.http) p = call("http", [JSON.stringify(spec)]);
    else if (window.__testHttp) p = window.__testHttp(JSON.stringify(spec)).then(function(r){ return typeof r === "string" ? JSON.parse(r) : r; });
    else p = Promise.reject(new Error("الاتصال بالموديل يعمل داخل التطبيق فقط"));
    return p.then(function(r){ if (r.error) throw new Error("تعذّر الاتصال: " + r.error); return r; });
  }
  return { req: req, call: call, enc: enc };
})();

/* ---------- ملفات: حفظ، مشاركة، طباعة، صورة ---------- */
function blobToB64(blob){ return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(String(r.result).split(",")[1] || ""); }; r.onerror = rej; r.readAsDataURL(blob); }); }
function u8ToB64(u8){ var s = "", CH = 0x8000; for (var i=0;i<u8.length;i+=CH) s += String.fromCharCode.apply(null, u8.subarray(i, i+CH)); return btoa(s); }
function printPdf(html, title){
  if (window.MTA && MTA.printHtml){ MTA.printHtml(html, title || "تقرير"); toast("اختر «حفظ بتنسيق PDF» من نافذة الطباعة", 3500); return; }
  var w = window.open("", "_blank"); if (w){ w.document.write(html); w.document.close(); w.print(); }
}
function htmlImage(html, fname, title, width){
  if (window.MTA && MTA.htmlToImage){
    busy(true, "جارٍ تجهيز الصورة…");
    NET.call("htmlToImage", [html, width || 1080]).then(function(r){
      busy(false); if (!r || !r.b64){ alert("تعذّر إنشاء الصورة"); return; }
      fileDialog(b64Blob(r.b64, "image/png"), fname, title || "الصورة جاهزة", "data:image/png;base64," + r.b64);
    });
    return true;
  }
  return false;
}
function docHTML(title, inner, extraCss){
  return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(title) + '</title>' +
    '<style>body{font-family:"Noto Naskh Arabic","Noto Sans Arabic",Tahoma,sans-serif;color:#1f1d3a;margin:0;padding:16px;background:#fff;line-height:1.7}' +
    'table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #d9d6ee;padding:6px 8px;text-align:right;vertical-align:top}th{background:#3f3d9e;color:#fff}' +
    'h1{font-size:20px;color:#3f3d9e;margin:0 0 6px}.sub{color:#6b6987;font-size:13px;margin-bottom:10px}.legend span{display:inline-block;padding:2px 10px;border-radius:10px;margin-inline-end:6px;font-size:12px}' +
    '@page{size:A4;margin:12mm}' + (extraCss || "") + '</style></head><body>' + inner + '</body></html>';
}

/* ---------- قراءة ملفات Excel و CSV ---------- */
function unzip(buf){
  var dv = new DataView(buf), u8 = new Uint8Array(buf), e = -1;
  for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50){ e = i; break; }
  if (e < 0) throw new Error("الملف ليس Excel حديثاً (xlsx). احفظه بصيغة xlsx أو CSV ثم أعد رفعه.");
  var cnt = dv.getUint16(e + 10, true), off = dv.getUint32(e + 16, true), files = {}, td = new TextDecoder();
  for (var k=0;k<cnt;k++){
    var m = dv.getUint16(off + 10, true), csz = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true);
    var name = td.decode(u8.subarray(off + 46, off + 46 + nl));
    var lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true), ds = lo + 30 + lnl + lxl;
    files[name] = { m: m, data: u8.subarray(ds, ds + csz) };
    off += 46 + nl + xl + cl;
  }
  return files;
}
function zipText(f){
  if (!f) return Promise.resolve("");
  if (f.m === 0) return Promise.resolve(new TextDecoder().decode(f.data));
  var ds = new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream("deflate-raw")));
  return ds.arrayBuffer().then(function(b){ return new TextDecoder().decode(b); });
}
function colIdx(ref){ var m = /^([A-Z]+)/.exec(ref || "A"), n = 0; for (var i=0;i<m[1].length;i++) n = n*26 + (m[1].charCodeAt(i) - 64); return n - 1; }
function readXlsx(buf){
  var files = unzip(buf), P = new DOMParser();
  return Promise.all([zipText(files["xl/workbook.xml"]), zipText(files["xl/_rels/workbook.xml.rels"]), zipText(files["xl/sharedStrings.xml"])]).then(function(r){
    var wb = P.parseFromString(r[0], "application/xml"), rels = P.parseFromString(r[1] || "<x/>", "application/xml");
    var ss = r[2] ? Array.prototype.map.call(P.parseFromString(r[2], "application/xml").getElementsByTagName("si"), function(si){ return Array.prototype.map.call(si.getElementsByTagName("t"), function(t){ return t.textContent; }).join(""); }) : [];
    var sheets = Array.prototype.map.call(wb.getElementsByTagName("sheet"), function(s){
      var rid = s.getAttribute("r:id") || s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id"), tgt = "";
      Array.prototype.forEach.call(rels.getElementsByTagName("Relationship"), function(x){ if (x.getAttribute("Id") === rid) tgt = x.getAttribute("Target"); });
      tgt = tgt.replace(/^\/?xl\//, ""); return { name: s.getAttribute("name"), path: "xl/" + tgt };
    });
    if (!sheets.length) sheets = Object.keys(files).filter(function(f){ return /^xl\/worksheets\/sheet\d+\.xml$/.test(f); }).map(function(f){ return { name: f, path: f }; });
    return Promise.all(sheets.map(function(s){ return zipText(files[s.path]).then(function(x){
      var doc = P.parseFromString(x, "application/xml"), rows = [];
      Array.prototype.forEach.call(doc.getElementsByTagName("row"), function(row){
        var arr = [];
        Array.prototype.forEach.call(row.getElementsByTagName("c"), function(c){
          var t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0], val = "";
          if (t === "s") val = ss[+((v && v.textContent) || 0)] || "";
          else if (t === "inlineStr"){ val = Array.prototype.map.call(c.getElementsByTagName("t"), function(z){ return z.textContent; }).join(""); }
          else val = v ? v.textContent : "";
          arr[colIdx(c.getAttribute("r"))] = String(val).trim();
        });
        for (var i=0;i<arr.length;i++) if (arr[i] == null) arr[i] = "";
        rows.push(arr);
      });
      return { name: s.name, rows: rows };
    }); }));
  });
}
function readCsv(text){
  text = text.replace(/^﻿/, "");
  var first = text.split("\n")[0], d = [",", ";", "\t"].sort(function(a, b){ return first.split(b).length - first.split(a).length; })[0];
  var rows = [], row = [], cur = "", q = false;
  for (var i=0;i<text.length;i++){
    var ch = text[i];
    if (q){ if (ch === '"'){ if (text[i+1] === '"'){ cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === d){ row.push(cur.trim()); cur = ""; }
    else if (ch === "\n" || ch === "\r"){ if (ch === "\r" && text[i+1] === "\n") i++; row.push(cur.trim()); rows.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  if (cur || row.length){ row.push(cur.trim()); rows.push(row); }
  return [{ name: "CSV", rows: rows }];
}
function readSheetFile(file){
  return file.arrayBuffer().then(function(buf){
    if (/\.csv$|\.txt$/i.test(file.name)) return readCsv(new TextDecoder().decode(buf));
    return readXlsx(buf);
  });
}
/* أول صف عناوين ثم البيانات */
function tableFromRows(rows){
  rows = rows.filter(function(r){ return r.some(function(x){ return String(x).trim(); }); });
  var hi = 0; for (var i=0;i<Math.min(rows.length, 10);i++){ if (rows[i].filter(function(x){ return String(x).trim(); }).length >= 2){ hi = i; break; } }
  var head = rows[hi] || [], w = Math.max.apply(null, rows.map(function(r){ return r.length; }).concat([head.length]));
  var cols = []; for (var c=0;c<w;c++){ var nm = String(head[c] || "").trim() || ("عمود " + (c+1)); while (cols.indexOf(nm) > -1) nm += "*"; cols.push(nm); }
  var data = rows.slice(hi + 1).map(function(r){ var o = {}; cols.forEach(function(c, j){ o[c] = r[j] == null ? "" : String(r[j]); }); return o; });
  return { cols: cols, rows: data };
}
function excelDate(v){
  var n = +v; if (!isNaN(n) && n > 10000 && n < 80000){ var d = new Date(Math.round((n - 25569) * 86400000)); return d.getUTCFullYear() + "/" + (d.getUTCMonth()+1) + "/" + d.getUTCDate(); }
  return v;
}

/* ---------- كتابة Excel ملوّن ---------- */
var XFILL = { head: 2, green: 3, red: 4, yellow: 5, gray: 6, blue: 7 };
function xmlEsc(s){ return String(s == null ? "" : s).replace(/[&<>"]/g, function(c){ return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ""); }
function makeXlsx(title, cols, rows, rowColor){
  function cell(r, c, v, st){ var ref = String.fromCharCode(65 + (c % 26)); if (c >= 26) ref = String.fromCharCode(64 + Math.floor(c/26)) + ref;
    return '<c r="' + ref + r + '" t="inlineStr" s="' + st + '"><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>'; }
  var sd = '<row r="1">' + cols.map(function(c, i){ return cell(1, i, c, 1); }).join("") + '</row>';
  rows.forEach(function(r, i){ var st = rowColor ? ({ green: 2, red: 3, yellow: 4, gray: 5, blue: 6 }[rowColor(r)] || 0) : 0;
    sd += '<row r="' + (i+2) + '">' + cols.map(function(c, j){ return cell(i+2, j, r[c], st); }).join("") + '</row>'; });
  var fills = ["none", "gray125"].map(function(p){ return '<fill><patternFill patternType="' + p + '"/></fill>'; }).join("") +
    ["FF3F3D9E", "FFD8F3DF", "FFFBD9D9", "FFFFF2C7", "FFE7E6EE", "FFDDEBF7"].map(function(c){ return '<fill><patternFill patternType="solid"><fgColor rgb="' + c + '"/><bgColor indexed="64"/></patternFill></fill>'; }).join("");
  var xfs = '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    [3,4,5,6,7].map(function(f){ return '<xf numFmtId="0" fontId="0" fillId="' + f + '" borderId="1" applyFill="1" applyBorder="1"/>'; }).join("");
  var files = {
    "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + xmlEsc(String(title || "ورقة1").replace(/[\\\/?*\[\]:]/g, " ").slice(0, 30)) + '" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    "xl/styles.xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="8">' + fills + '</fills><borders count="2"><border/><border><left style="thin"><color rgb="FFD9D6EE"/></left><right style="thin"><color rgb="FFD9D6EE"/></right><top style="thin"><color rgb="FFD9D6EE"/></top><bottom style="thin"><color rgb="FFD9D6EE"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7">' + xfs + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    "xl/worksheets/sheet1.xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><cols><col min="1" max="' + Math.max(1, cols.length) + '" width="22" customWidth="1"/></cols><sheetData>' + sd + '</sheetData></worksheet>'
  };
  var z = makeZip(files); return new Blob([z], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
/* مصنّف متعدّد الأوراق مع لوحة ألوان موسّعة (مستويات + تناوب الشعب) */
var XLSX_COLORS = [["green","FFD8F3DF"],["red","FFFBD9D9"],["yellow","FFFFF2C7"],["gray","FFE7E6EE"],["blue","FFDDEBF7"],["lv90","FFBFE6C2"],["lv80","FFDCEFC9"],["lv70","FFFFF2C0"],["lv60","FFFFE1BF"],["lv50","FFFFCFAE"],["lv30","FFF7CCCC"],["lv0","FFF0B0B0"],["secA","FFEDEBFF"],["secB","FFEAF4FF"]];
function makeXlsxMulti(sheets){
  var STYLE = {}; XLSX_COLORS.forEach(function(c, i){ STYLE[c[0]] = 2 + i; });
  function cell(r, c, v, st){ var ref = String.fromCharCode(65 + (c % 26)); if (c >= 26) ref = String.fromCharCode(64 + Math.floor(c/26)) + ref;
    return '<c r="' + ref + r + '" t="inlineStr" s="' + st + '"><is><t xml:space="preserve">' + xmlEsc(v == null ? "" : String(v)) + '</t></is></c>'; }
  function sheetXml(sh){ var cols = sh.cols, rows = sh.rows, rc = sh.rowColor;
    var sd = '<row r="1">' + cols.map(function(c, i){ return cell(1, i, c, 1); }).join("") + '</row>';
    rows.forEach(function(r, i){ var key = rc ? rc(r) : ""; var st = STYLE[key] || 0; sd += '<row r="' + (i+2) + '">' + cols.map(function(c, j){ return cell(i+2, j, r[c], st); }).join("") + '</row>'; });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><cols><col min="1" max="' + Math.max(1, cols.length) + '" width="20" customWidth="1"/></cols><sheetData>' + sd + '</sheetData></worksheet>';
  }
  var used = {}; function nm(n, i){ n = String(n == null ? ("ورقة" + (i+1)) : n).replace(/[\\\/?*\[\]:]/g, " ").trim().slice(0, 28) || ("ورقة" + (i+1)); var base = n, k = 1; while (used[n]){ n = base.slice(0, 24) + " " + (++k); } used[n] = 1; return n; }
  var N = sheets.length;
  var fills = ["none", "gray125"].map(function(p){ return '<fill><patternFill patternType="' + p + '"/></fill>'; }).join("") +
    ["FF3F3D9E"].concat(XLSX_COLORS.map(function(c){ return c[1]; })).map(function(c){ return '<fill><patternFill patternType="solid"><fgColor rgb="' + c + '"/><bgColor indexed="64"/></patternFill></fill>'; }).join("");
  var xfs = '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    XLSX_COLORS.map(function(c, i){ return '<xf numFmtId="0" fontId="0" fillId="' + (3 + i) + '" borderId="1" applyFill="1" applyBorder="1"/>'; }).join("");
  var ctOv = sheets.map(function(s, i){ return '<Override PartName="/xl/worksheets/sheet' + (i+1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join("");
  var sheetTags = sheets.map(function(s, i){ return '<sheet name="' + xmlEsc(nm(s.name, i)) + '" sheetId="' + (i+1) + '" r:id="rId' + (i+1) + '"/>'; }).join("");
  var rels = sheets.map(function(s, i){ return '<Relationship Id="rId' + (i+1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i+1) + '.xml"/>'; }).join("") +
    '<Relationship Id="rId' + (N+1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
  var files = {
    "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + ctOv + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheetTags + '</sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels + '</Relationships>',
    "xl/styles.xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="' + (3 + XLSX_COLORS.length) + '">' + fills + '</fills><borders count="2"><border/><border><left style="thin"><color rgb="FFD9D6EE"/></left><right style="thin"><color rgb="FFD9D6EE"/></right><top style="thin"><color rgb="FFD9D6EE"/></top><bottom style="thin"><color rgb="FFD9D6EE"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="' + (2 + XLSX_COLORS.length) + '">' + xfs + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
  };
  sheets.forEach(function(s, i){ files["xl/worksheets/sheet" + (i+1) + ".xml"] = sheetXml(s); });
  var z = makeZip(files); return new Blob([z], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
function exportMultiSheet(fileName, sheets){ fileDialog(makeXlsxMulti(sheets), safeFile(fileName) + ".xlsx", "ملف Excel جاهز"); }
var ROWBG = { green: "#d8f3df", red: "#fbd9d9", yellow: "#fff2c7", gray: "#e7e6ee", blue: "#ddebf7", secA: "#edebff", secB: "#eaf4ff" };
function tableHTML(title, sub, cols, rows, rowColor, legend){
  var h1 = '<h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '');
  if (legend && legend.length) h1 += '<div class="legend" style="margin-bottom:8px">' + legend.map(function(l){ return '<span style="background:' + ROWBG[l[0]] + '">' + esc(l[1]) + '</span>'; }).join("") + '</div>';
  var t = '<table><thead><tr><th>#</th>' + cols.map(function(c){ return '<th>' + esc(c) + '</th>'; }).join("") + '</tr></thead><tbody>' +
    rows.map(function(r, i){ var bg = rowColor ? ROWBG[rowColor(r)] : ""; return '<tr' + (bg ? ' style="background:' + bg + '"' : '') + '><td>' + arNum(i+1) + '</td>' + cols.map(function(c){ return '<td>' + esc(r[c]) + '</td>'; }).join("") + '</tr>'; }).join("") + '</tbody></table>';
  return docHTML(title, h1 + t + (S.teacher ? '<div class="sub" style="margin-top:10px;text-align:center">إعداد المعلم ' + esc(S.teacher) + '</div>' : ''));
}
function exportTable(fmt, title, sub, cols, rows, rowColor, legend){
  var fn = safeFile(title);
  if (fmt === "xlsx"){ fileDialog(makeXlsx(title, cols, rows, rowColor), fn + ".xlsx", "ملف Excel جاهز"); return; }
  var html = tableHTML(title, sub, cols, rows, rowColor, legend);
  if (fmt === "pdf"){ printPdf(html, title); return; }
  if (fmt === "image"){ if (!htmlImage(html, fn + ".png", "الصورة جاهزة")) toast("تصدير الصورة يعمل داخل التطبيق"); return; }
  if (fmt === "csv"){ var csv = "﻿" + [cols].concat(rows.map(function(r){ return cols.map(function(c){ return r[c]; }); })).map(function(a){ return a.map(function(x){ return '"' + String(x == null ? "" : x).replace(/"/g, '""') + '"'; }).join(","); }).join("\n"); fileDialog(new Blob([csv], { type: "text/csv" }), fn + ".csv", "ملف CSV جاهز"); }
}

/* ---------- الأسماء العربية ---------- */
function splitName(full){
  var t = String(full || "").trim().split(/\s+/).filter(Boolean); if (!t.length) return { first: "", last: "" };
  var first = t[0], i = 1;
  if (/^(عبد|عبدال|أبو|ابو|أبي)$/.test(first) && t.length > 2){ first += " " + t[1]; i = 2; }
  var last = t.length > i ? t[t.length-1] : "";
  if (t.length - 2 >= i && /^(أبو|ابو|بن|آل|ال|أبي|عبد)$/.test(t[t.length-2])) last = t[t.length-2] + " " + last;
  return { first: first, last: last };
}
function normAr(s){ return String(s || "").replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim(); }
function digits(s){ return String(s || "").replace(/[٠-٩]/g, function(d){ return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }).replace(/[^\d]/g, ""); }

/* ---------- محرّك أوامر الجداول (يُنفَّذ على الهاتف) ---------- */
function opsPrompt(cols, sample, cmd, extra){
  return "لديك جدول أعمدته: " + JSON.stringify(cols) + "\nأمثلة على شكل البيانات (القيم مموّهة): " + JSON.stringify(sample) + (extra ? "\n" + extra : "") +
    "\n\nأمر المعلم: " + cmd +
    "\n\nحوّل الأمر إلى خطوات تُنفَّذ على الجدول. أخرج JSON بالشكل: {\"explain\":\"شرح قصير بالعربية لما سيحدث\",\"title\":\"عنوان مناسب للنتيجة\",\"ops\":[...]}" +
    "\nالخطوات المتاحة:\n" +
    '{"op":"filter","col":"اسم العمود","cmp":"eq|neq|contains|notcontains|empty|notempty|gt|lt|gte|lte|startswith|year_eq|year_gt|year_lt","value":"القيمة"}\n' +
    '{"op":"sort","col":"اسم العمود","dir":"asc|desc"}\n' +
    '{"op":"select","cols":["أعمدة النتيجة بالترتيب"]}\n' +
    '{"op":"dedupe","col":"اسم العمود"}\n' +
    '{"op":"limit","n":10}\n' +
    '{"op":"color","col":"اسم العمود","cmp":"كما في filter","value":"القيمة","color":"green|red|yellow|gray|blue"}\n' +
    '{"op":"export","format":"xlsx|pdf|image|csv"}\n' +
    '{"op":"message"} لفتح الرسائل الجماعية لنتيجة الجدول\n' +
    "استعمل أسماء الأعمدة كما هي حرفياً. إن كان الأمر غير ممكن فاجعل ops مصفوفة فارغة واشرح السبب في explain.";
}
function maskSample(rows, cols){
  return rows.slice(0, 3).map(function(r){ var o = {}; cols.forEach(function(c){
    var v = String(r[c] == null ? "" : r[c]);
    o[c] = v.replace(/\d/g, function(){ return String(Math.floor(Math.random()*10)); }).replace(/[ء-ي]+/g, function(w){ return w.length > 2 ? "فلان".slice(0, Math.min(4, w.length)) : w; });
  }); return o; });
}
function cmpVal(v, cmp, val){
  var s = String(v == null ? "" : v).trim(), x = String(val == null ? "" : val).trim(), n = parseFloat(digits(s) && /^[\d.,٠-٩\s\/-]+$/.test(s) ? s.replace(/[٠-٩]/g, function(d){ return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }) : NaN), nx = parseFloat(x);
  var yr = (s.match(/(19|20)\d\d/) || [""])[0];
  switch (cmp){
    case "eq": return normAr(s) === normAr(x);
    case "neq": return normAr(s) !== normAr(x);
    case "contains": return normAr(s).indexOf(normAr(x)) > -1;
    case "notcontains": return normAr(s).indexOf(normAr(x)) < 0;
    case "startswith": return normAr(s).indexOf(normAr(x)) === 0;
    case "empty": return !s || s === "—";
    case "notempty": return !!s && s !== "—";
    case "gt": return !isNaN(n) && n > nx;
    case "lt": return !isNaN(n) && n < nx;
    case "gte": return !isNaN(n) && n >= nx;
    case "lte": return !isNaN(n) && n <= nx;
    case "year_eq": return yr === x;
    case "year_gt": return yr && +yr > +x;
    case "year_lt": return yr && +yr < +x;
  }
  return true;
}
function applyOps(view, ops){
  var rows = view.rows.slice(), cols = view.cols.slice(), colors = Object.assign({}, view.colors || {}), after = [];
  (ops || []).forEach(function(o){
    if (o.op === "filter" && cols.indexOf(o.col) > -1) rows = rows.filter(function(r){ return cmpVal(r[o.col], o.cmp, o.value); });
    else if (o.op === "sort" && cols.indexOf(o.col) > -1) rows.sort(function(a, b){ var x = a[o.col] || "", y = b[o.col] || "", nx = parseFloat(x), ny = parseFloat(y);
      var r = (!isNaN(nx) && !isNaN(ny)) ? nx - ny : String(x).localeCompare(String(y), "ar"); return o.dir === "desc" ? -r : r; });
    else if (o.op === "select" && Array.isArray(o.cols)){ var c2 = o.cols.filter(function(c){ return cols.indexOf(c) > -1; }); if (c2.length) cols = c2; }
    else if (o.op === "dedupe" && cols.indexOf(o.col) > -1){ var seen = {}; rows = rows.filter(function(r){ var k = normAr(r[o.col]); if (seen[k]) return false; seen[k] = 1; return true; }); }
    else if (o.op === "limit") rows = rows.slice(0, +o.n || rows.length);
    else if (o.op === "color") rows.forEach(function(r){ if (cmpVal(r[o.col], o.cmp, o.value)) colors[r.__id] = o.color; });
    else if (o.op === "export" || o.op === "message") after.push(o);
  });
  return { cols: cols, rows: rows, colors: colors, after: after };
}
/* شريط أوامر الذكاء الاصطناعي على أي جدول */
function opsBar(getView, setView, quick, extraInfo, onAfter){
  var w = h("div", { class: "aibar" }, '<div class="mut" style="margin-bottom:4px">أوامر الذكاء الاصطناعي (تُنفَّذ على هاتفك، ولا تُرسل بيانات الطلاب)</div>');
  function run(cmd){
    var v = getView(); busy(true, "يفهم الذكاء الاصطناعي أمرك…");
    aiCall([{ text: opsPrompt(v.cols.filter(function(c){ return c !== "__id"; }), maskSample(v.rows, v.cols), cmd, extraInfo && extraInfo()) }], { temp: 0.2 }).then(function(r){
      busy(false);
      var ops = Array.isArray(r.ops) ? r.ops : [];
      var desc = ops.map(function(o){ return "• " + (o.op === "filter" ? "تصفية: " + o.col + " " + ({eq:"يساوي",neq:"لا يساوي",contains:"يحتوي",notcontains:"لا يحتوي",empty:"فارغ",notempty:"غير فارغ",gt:"أكبر من",lt:"أصغر من",gte:"أكبر أو يساوي",lte:"أصغر أو يساوي",startswith:"يبدأ بـ",year_eq:"سنته",year_gt:"سنته بعد",year_lt:"سنته قبل"}[o.cmp] || o.cmp) + " " + (o.value == null ? "" : o.value) :
        o.op === "sort" ? "ترتيب حسب " + o.col + (o.dir === "desc" ? " تنازلياً" : " تصاعدياً") : o.op === "select" ? "الأعمدة: " + (o.cols || []).join("، ") : o.op === "dedupe" ? "حذف المكرر حسب " + o.col :
        o.op === "limit" ? "أول " + o.n : o.op === "color" ? "تلوين " + o.col + " بلون " + o.color : o.op === "export" ? "تصدير " + o.format : o.op === "message" ? "فتح الرسائل الجماعية" : o.op); }).join("\n");
      approve("تنفيذ الأمر؟", esc(clean(r.explain) || "") + (desc ? "\n\n" + esc(desc) : "\n\nلا توجد خطوات قابلة للتنفيذ."), function(){
        if (!ops.length) return;
        var nv = applyOps(v, ops); nv.title = clean(r.title) || v.title; setView(nv);
        if (onAfter) nv.after.forEach(function(a){ onAfter(a, nv); });
      });
    }, function(e){ busy(false); alert(e.message); });
  }
  (quick || []).forEach(function(q){ var c = h("button", { class: "chip" }, esc(q)); c.onclick = function(){ run(q); }; w.appendChild(c); });
  var ask = h("div", { class: "ask" }), inp = h("input", { placeholder: "اكتب أي أمر: من لم يحلّ الاختبار، رتّبهم حسب الاسم، صدّر PDF…" }), b = h("button", { class: "btn pri sm" }, "نفّذ");
  b.onclick = function(){ var v = inp.value.trim(); if (!v){ toast("اكتب أمرك"); return; } run(v); };
  inp.onkeydown = function(e){ if (e.key === "Enter") b.onclick(); };
  ask.appendChild(inp); ask.appendChild(b); w.appendChild(ask);
  return w;
}
/* عرض جدول قابل للتمرير */
function gridEl(view, max){
  var wrap = h("div", { style: "overflow:auto;max-height:60vh;border:1px solid var(--line);border-radius:10px;margin-top:8px" });
  var rows = view.rows.slice(0, max || 400);
  var html = '<table style="border-collapse:collapse;font-size:13px;min-width:100%"><thead><tr><th style="position:sticky;top:0;background:#3f3d9e;color:#fff;padding:6px">#</th>' +
    view.cols.map(function(c){ return '<th style="position:sticky;top:0;background:#3f3d9e;color:#fff;padding:6px;white-space:nowrap">' + esc(c) + '</th>'; }).join("") + '</tr></thead><tbody>' +
    rows.map(function(r, i){ var bg = view.colors && view.colors[r.__id] ? ROWBG[view.colors[r.__id]] : ""; return '<tr style="' + (bg ? "background:" + bg : "") + '"><td style="padding:5px;border-top:1px solid var(--line)">' + arNum(i+1) + '</td>' + view.cols.map(function(c){ return '<td style="padding:5px;border-top:1px solid var(--line);white-space:nowrap">' + esc(r[c]) + '</td>'; }).join("") + '</tr>'; }).join("") + '</tbody></table>';
  wrap.innerHTML = html;
  return wrap;
}
