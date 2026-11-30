// خادم وسيط لتطبيق «بطاقات الدرس» — Cloudflare Worker
// يستقبل طلب التطبيق ويرسله إلى Gemini بالمفتاح المحفوظ في الخادم،
// فلا يظهر المفتاح داخل التطبيق ولا يحتاج المعلم إلى إدخاله.
//
// الإعداد مرة واحدة:
// ١. أنشئ Worker جديداً في Cloudflare والصق هذا الكود كاملاً ثم Deploy.
// ٢. من Settings > Variables and Secrets أضف سرّاً باسم GEMINI_KEY وضع فيه مفتاح Gemini.
// ٣. انسخ رابط الـ Worker (ينتهي بـ workers.dev) وضعه في إعدادات التطبيق.

const ALLOWED_MODELS = /^gemini-[a-z0-9.\-]+$/;

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") {
      return new Response(JSON.stringify({ ok: true, msg: "الخادم يعمل" }), {
        headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
      });
    }
    if (!env.GEMINI_KEY) return json({ error: "لم يُضبط مفتاح GEMINI_KEY في الخادم" }, 500, cors);

    let data;
    try { data = await request.json(); } catch (e) { return json({ error: "طلب غير صالح" }, 400, cors); }

    const model = ALLOWED_MODELS.test(data.model || "") ? data.model : "gemini-2.5-flash";
    const body = data.body;
    if (!body || !Array.isArray(body.contents)) return json({ error: "الطلب لا يحتوي على محتوى" }, 400, cors);

    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + model +
      ":generateContent?key=" + env.GEMINI_KEY;

    let lastText = "", lastStatus = 500;
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      lastStatus = r.status;
      lastText = await r.text();
      if (r.status !== 429 && r.status !== 503) break;
      await new Promise((res) => setTimeout(res, 2500 * (attempt + 1)));
    }
    return new Response(lastText, {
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
