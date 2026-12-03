// خادم وسيط لتطبيق «بطاقات الدرس» — Cloudflare Worker
// يعتمد قائمة نماذج مرتبة ويفضّل النموذج الذي نجح بسرعة في الطلبات القادمة.

const FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
];

// نماذج توليد الصور (تُستعمل عند طلب صورة من بطاقة الإعلان)
const IMAGE_MODELS = [
  "gemini-3.1-flash-image",
  "gemini-3.1-flash-image-preview",
  "gemini-2.5-flash-image",
];

// يُحفظ في الذاكرة المؤقتة لنسخة الـ Worker الحالية لتسريع الطلبات القادمة
let preferredModel = null;

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    /* صفحات الدروس للطلاب (سكورم كصفحة HTML) — تحتاج مخزن PAGES ومفتاح PUB_KEY */
    const u = new URL(request.url);
    if (request.method === "GET" && u.pathname.startsWith("/p/")) {
      if (!env.PAGES) return new Response("لم يُجهَّز مخزن الصفحات بعد", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      const html = await env.PAGES.get(u.pathname.slice(3));
      if (!html) return new Response("الصفحة غير موجودة أو انتهت صلاحيتها", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
    }
    if (request.method === "POST" && u.pathname === "/pub") {
      if (!env.PAGES || !env.PUB_KEY) return json({ error: "setup" }, 400, cors);
      let d; try { d = await request.json(); } catch (e) { return json({ error: "bad" }, 400, cors); }
      if (d.key !== env.PUB_KEY) return json({ error: "key" }, 403, cors);
      if (!d.html || d.html.length > 20000000) return json({ error: "size" }, 400, cors);
      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
      await env.PAGES.put(id, d.html, { expirationTtl: 60 * 60 * 24 * 365 });
      return json({ url: u.origin + "/p/" + id }, 200, cors);
    }

    if (request.method !== "POST") {
      return new Response(JSON.stringify({ ok: true, msg: "الخادم يعمل" }), {
        headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
      });
    }

    if (!env.GEMINI_KEY) {
      return json({ error: "لم يُضبط مفتاح GEMINI_KEY في الخادم" }, 500, cors);
    }

    let data;
    try {
      data = await request.json();
    } catch (e) {
      return json({ error: "طلب غير صالح" }, 400, cors);
    }

    const body = data.body;
    if (!body || !Array.isArray(body.contents)) {
      return json({ error: "الطلب لا يحتوي على محتوى" }, 400, cors);
    }

    // ترتيب النماذج: نبدأ بالنموذج الذي نجح سابقاً إن وُجد، ثم بقية النماذج الاحتياطية
    const isImage = data.kind === "image";
    const candidates = [];
    if (isImage) {
      candidates.push(...IMAGE_MODELS);
    } else {
      if (preferredModel) candidates.push(preferredModel);
      for (const m of FALLBACK_MODELS) {
        if (!candidates.includes(m)) candidates.push(m);
      }
    }

    let lastText = "";
    let lastStatus = 500;

    for (const model of candidates) {
      const url =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        model +
        ":generateContent?key=" +
        env.GEMINI_KEY;

      let successForThisModel = false;

      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        lastStatus = r.status;
        lastText = await r.text();

        if (r.ok) {
          if (!isImage) preferredModel = model;
          successForThisModel = true;
          break;
        }

        // إذا كان الخطأ ضغطاً مؤقتاً أعد المحاولة مرة واحدة قبل الانتقال للنموذج التالي
        if (r.status === 429 || r.status === 503) {
          await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
          continue;
        }

        // إذا كان النموذج غير موجود (404) أو غير مدعوم، انتقل فوراً للنموذج التالي
        break;
      }

      if (successForThisModel) {
        return new Response(lastText, {
          status: lastStatus,
          headers: {
            ...cors,
            "Content-Type": "application/json; charset=utf-8",
            "X-Used-Model": model,
          },
        });
      }
    }

    return new Response(lastText || JSON.stringify({ error: "تعذر إتمام الطلب من جميع النماذج" }), {
      status: lastStatus,
      headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
    });
  },
};

function json(o, status, cors) {
  return new Response(JSON.stringify(o), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
  });
}
