/* ===== قارئ ملفات Excel القديمة (.xls) على الهاتف، دون إنترنت ===== */
function readXls(buf){
  var u8 = new Uint8Array(buf), dv = new DataView(buf);
  var sig = [0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1];
  for (var i = 0; i < 8; i++) if (u8[i] !== sig[i]) throw new Error("الملف ليس بصيغة Excel القديمة (.xls) الصحيحة.");
  var ssz = 1 << dv.getUint16(0x1E, true), mssz = 1 << dv.getUint16(0x20, true);
  var nFat = dv.getUint32(0x2C, true), dir0 = dv.getUint32(0x30, true), cutoff = dv.getUint32(0x38, true);
  var mfat0 = dv.getUint32(0x3C, true), difat0 = dv.getUint32(0x44, true), nDifat = dv.getUint32(0x48, true);
  function off(s){ return (s + 1) * ssz; }
  var fatSecs = [];
  for (i = 0; i < 109 && fatSecs.length < nFat; i++){ var v = dv.getUint32(0x4C + i * 4, true); if (v < 0xFFFFFFFA) fatSecs.push(v); }
  var ds = difat0, guard = 0;
  while (fatSecs.length < nFat && ds < 0xFFFFFFFA && guard++ < nDifat + 2){ var per = ssz / 4 - 1; for (i = 0; i < per && fatSecs.length < nFat; i++){ v = dv.getUint32(off(ds) + i * 4, true); if (v < 0xFFFFFFFA) fatSecs.push(v); } ds = dv.getUint32(off(ds) + per * 4, true); }
  var fat = []; fatSecs.forEach(function(s){ for (var j = 0; j < ssz / 4; j++) fat.push(dv.getUint32(off(s) + j * 4, true)); });
  function chain(s, tbl){ var out = [], g = 0; while (s < 0xFFFFFFFA && g++ < 1e6){ out.push(s); s = tbl[s]; } return out; }
  function readBig(start, size){ var c = chain(start, fat), out = new Uint8Array(c.length * ssz); c.forEach(function(s, k){ out.set(u8.subarray(off(s), off(s) + ssz), k * ssz); }); return out.subarray(0, size); }
  var dirBytes = readBig(dir0, chain(dir0, fat).length * ssz), dirs = [];
  for (var p = 0; p + 128 <= dirBytes.length; p += 128){
    var dd = new DataView(dirBytes.buffer, dirBytes.byteOffset + p, 128), nl = dd.getUint16(64, true), name = "";
    for (var q = 0; q < Math.max(0, nl / 2 - 1); q++) name += String.fromCharCode(dd.getUint16(q * 2, true));
    dirs.push({ name: name, type: dd.getUint8(66), start: dd.getUint32(116, true), size: dd.getUint32(120, true) });
  }
  var root = dirs[0], mini = null, mfat = null;
  function stream(d){
    if (d.size >= cutoff) return readBig(d.start, d.size);
    if (!mini){ mini = readBig(root.start, root.size); var mc = chain(mfat0, fat); mfat = []; mc.forEach(function(s){ for (var j = 0; j < ssz / 4; j++) mfat.push(dv.getUint32(off(s) + j * 4, true)); }); }
    var c = chain(d.start, mfat), out = new Uint8Array(c.length * mssz); c.forEach(function(s, k){ out.set(mini.subarray(s * mssz, s * mssz + mssz), k * mssz); }); return out.subarray(0, d.size);
  }
  var wbd = dirs.filter(function(d){ return d.type === 2 && /^(Workbook|Book)$/i.test(d.name); })[0];
  if (!wbd) throw new Error("لم أجد بيانات الكشف داخل الملف.");
  var W = stream(wbd), wv = new DataView(W.buffer, W.byteOffset, W.byteLength);
  function rec(pos){ return { type: wv.getUint16(pos, true), len: wv.getUint16(pos + 2, true), pos: pos + 4 }; }
  /* المرحلة الأولى: أوراق العمل والنصوص المشتركة */
  var sheets = [], sst = [], pos = 0, r = rec(0);
  if (r.type !== 0x0809) throw new Error("صيغة الملف قديمة جداً أو غير مدعومة. افتحه واحفظه بصيغة .xlsx");
  if (wv.getUint16(r.pos, true) !== 0x0600) throw new Error("هذا ملف Excel قديم جداً (قبل 97). احفظه بصيغة .xlsx ثم ارفعه.");
  while (pos + 4 <= W.length){
    r = rec(pos);
    if (r.type === 0x002F) throw new Error("الملف محمي بكلمة مرور. احفظه دون حماية ثم ارفعه.");
    if (r.type === 0x0085){
      var bof = wv.getUint32(r.pos, true), cch = W[r.pos + 6], hi = W[r.pos + 7] & 1, nm = "";
      for (i = 0; i < cch; i++) nm += String.fromCharCode(hi ? wv.getUint16(r.pos + 8 + i * 2, true) : W[r.pos + 8 + i]);
      sheets.push({ name: nm, bof: bof, type: W[r.pos + 5] });
    }
    if (r.type === 0x00FC){
      var chunks = [W.subarray(r.pos, r.pos + r.len)], np = r.pos + r.len;
      while (np + 4 <= W.length && wv.getUint16(np, true) === 0x003C){ var l2 = wv.getUint16(np + 2, true); chunks.push(W.subarray(np + 4, np + 4 + l2)); np += 4 + l2; }
      sst = readSst(chunks);
      pos = np; continue;
    }
    if (r.type === 0x000A) break;
    pos = r.pos + r.len;
  }
  /* المرحلة الثانية: خلايا كل ورقة */
  function rk(v){ var n; if (v & 2) n = v >> 2; else { var b = new DataView(new ArrayBuffer(8)); b.setUint32(4, v & 0xFFFFFFFC, true); b.setUint32(0, 0, true); n = b.getFloat64(0, true); } return (v & 1) ? n / 100 : n; }
  function num(n){ return Number.isInteger(n) ? String(n) : String(Math.round(n * 1e6) / 1e6); }
  function xlStr(p, cchSize){ var c = cchSize === 2 ? wv.getUint16(p, true) : W[p], fl = W[p + cchSize], h = fl & 1, s = "", q0 = p + cchSize + 1; for (var k = 0; k < c; k++) s += String.fromCharCode(h ? wv.getUint16(q0 + k * 2, true) : W[q0 + k]); return s; }
  return sheets.filter(function(s){ return s.type === 0; }).map(function(s){
    var rows = [], pp = s.bof, pendingF = null;
    function put(rw, cl, val){ (rows[rw] = rows[rw] || [])[cl] = val; }
    if (pp + 4 > W.length) return { name: s.name, rows: [] };
    pp = rec(pp).pos + rec(pp).len;
    while (pp + 4 <= W.length){
      var x = rec(pp), d = x.pos;
      if (x.type === 0x000A) break;
      if (x.type === 0x00FD) put(wv.getUint16(d, true), wv.getUint16(d + 2, true), sst[wv.getUint32(d + 6, true)] || "");
      else if (x.type === 0x0203) put(wv.getUint16(d, true), wv.getUint16(d + 2, true), num(wv.getFloat64(d + 6, true)));
      else if (x.type === 0x027E) put(wv.getUint16(d, true), wv.getUint16(d + 2, true), num(rk(wv.getUint32(d + 6, true))));
      else if (x.type === 0x00BD){ var rw2 = wv.getUint16(d, true), c0 = wv.getUint16(d + 2, true), n = (x.len - 6) / 6; for (var k = 0; k < n; k++) put(rw2, c0 + k, num(rk(wv.getUint32(d + 4 + k * 6 + 2, true)))); }
      else if (x.type === 0x0204) put(wv.getUint16(d, true), wv.getUint16(d + 2, true), xlStr(d + 6, 2));
      else if (x.type === 0x0006){ var rw3 = wv.getUint16(d, true), c3 = wv.getUint16(d + 2, true);
        if (wv.getUint16(d + 12, true) === 0xFFFF){ var t = W[d + 6]; if (t === 0) pendingF = [rw3, c3]; else if (t === 1) put(rw3, c3, W[d + 8] ? "TRUE" : "FALSE"); }
        else put(rw3, c3, num(wv.getFloat64(d + 6, true))); }
      else if (x.type === 0x0207 && pendingF){ put(pendingF[0], pendingF[1], xlStr(d, 2)); pendingF = null; }
      pp = x.pos + x.len;
    }
    var out = []; for (var y = 0; y < rows.length; y++){ var rr = rows[y] || []; var a = []; for (var z = 0; z < rr.length; z++) a.push(rr[z] == null ? "" : rr[z]); out.push(a); }
    return { name: s.name, rows: out };
  });
}
/* النصوص المشتركة: قد تنقسم عبر سجلات CONTINUE */
function readSst(chunks){
  var ci = 0, p = 0, out = [];
  function cur(){ return chunks[ci]; }
  function adv(){ if (p >= cur().length && ci < chunks.length - 1){ ci++; p = 0; } }
  function u8(){ adv(); return cur()[p++]; }
  function u16(){ var a = u8(), b = u8(); return a | (b << 8); }
  function u32(){ var a = u16(), b = u16(); return (a | (b << 16)) >>> 0; }
  function skip(n){ while (n > 0){ adv(); var k = Math.min(n, cur().length - p); p += k; n -= k; if (k === 0) break; } }
  u32(); var uniq = u32();
  for (var i = 0; i < uniq; i++){
    if (ci >= chunks.length - 1 && p >= cur().length) break;
    var cch = u16(), fl = u8(), hi = fl & 1, rich = fl & 8, ext = fl & 4, runs = 0, extn = 0, s = "";
    if (rich) runs = u16(); if (ext) extn = u32();
    var got = 0;
    while (got < cch){
      if (p >= cur().length){ if (ci >= chunks.length - 1) break; ci++; p = 0; hi = cur()[p++] & 1; }
      if (hi){ s += String.fromCharCode(cur()[p] | (cur()[p + 1] << 8)); p += 2; } else s += String.fromCharCode(cur()[p++]);
      got++;
    }
    skip(runs * 4 + extn);
    out.push(s);
  }
  return out;
}
(function(){
  var _r = readSheetFile;
  readSheetFile = function(file){
    if (/\.xls$/i.test(file.name)) return file.arrayBuffer().then(function(b){ return readXls(b); });
    return _r(file);
  };
})();
