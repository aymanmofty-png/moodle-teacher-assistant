package com.aymanmofty.moodleassistant

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/* طابور العمليات المؤجّلة: يرفعها في الخلفية حتى والتطبيق مغلق، ويعيد المحاولة حتى تنجح */
class OpWorker(ctx: Context, p: WorkerParameters) : Worker(ctx, p) {
    companion object {
        private const val PERIODIC = "mta_ops_periodic"
        private const val ONESHOT = "mta_ops_now"
        fun setAuth(ctx: Context, url: String, token: String) {
            Secure.put(ctx, "wsauth", JSONObject().put("url", url).put("token", token).toString())
        }
        fun enqueue(ctx: Context, opsJson: String) {
            val arr = try { JSONArray(Secure.get(ctx, "opq") ?: "[]") } catch (_: Throwable) { JSONArray() }
            val add = try { JSONArray(opsJson) } catch (_: Throwable) { JSONArray() }
            for (i in 0 until add.length()) arr.put(add.get(i))
            Secure.put(ctx, "opq", arr.toString())
            flushNow(ctx); ensurePeriodic(ctx)
        }
        fun list(ctx: Context): String = Secure.get(ctx, "opq") ?: "[]"
        fun clear(ctx: Context, id: String) {
            val arr = try { JSONArray(Secure.get(ctx, "opq") ?: "[]") } catch (_: Throwable) { JSONArray() }
            val out = JSONArray()
            for (i in 0 until arr.length()) { val o = arr.getJSONObject(i); if (o.optString("id") != id) out.put(o) }
            Secure.put(ctx, "opq", out.toString())
        }
        fun flushNow(ctx: Context) {
            val req = OneTimeWorkRequestBuilder<OpWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(ctx).enqueueUniqueWork(ONESHOT, ExistingWorkPolicy.REPLACE, req)
        }
        fun ensurePeriodic(ctx: Context) {
            val req = PeriodicWorkRequestBuilder<OpWorker>(15L, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req)
        }
    }

    private fun wsCall(base: String, token: String, fn: String, pairs: JSONArray): JSONObject {
        val c = URL("$base/webservice/rest/server.php?moodlewsrestformat=json").openConnection() as HttpURLConnection
        c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = 20000; c.readTimeout = 40000
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
        val sb = StringBuilder()
        sb.append("wstoken=").append(URLEncoder.encode(token, "UTF-8")).append("&wsfunction=").append(URLEncoder.encode(fn, "UTF-8"))
        for (i in 0 until pairs.length()) {
            val kv = pairs.getJSONArray(i)
            sb.append("&").append(URLEncoder.encode(kv.getString(0), "UTF-8")).append("=").append(URLEncoder.encode(kv.get(1).toString(), "UTF-8"))
        }
        c.outputStream.use { it.write(sb.toString().toByteArray()) }
        val t = c.inputStream.bufferedReader().readText()
        return if (t.trim().startsWith("{") || t.trim().startsWith("[")) {
            if (t.trim().startsWith("[")) JSONObject() else JSONObject(t)
        } else JSONObject()
    }

    override fun doWork(): Result {
        val authS = Secure.get(applicationContext, "wsauth") ?: return Result.success()
        val arr = try { JSONArray(Secure.get(applicationContext, "opq") ?: "[]") } catch (_: Throwable) { return Result.success() }
        if (arr.length() == 0) return Result.success()
        val auth = JSONObject(authS); val base = auth.optString("url"); val token = auth.optString("token")
        if (base.isEmpty() || token.isEmpty()) return Result.success()
        val remain = JSONArray(); val done = mutableListOf<String>(); var networkFail = false
        for (i in 0 until arr.length()) {
            val op = arr.getJSONObject(i)
            if (done.size >= 0 && networkFail) { remain.put(op); continue }
            try {
                val calls = op.getJSONArray("calls"); var ok = true
                for (j in 0 until calls.length()) {
                    val call = calls.getJSONObject(j)
                    val r = wsCall(base, token, call.getString("fn"), call.optJSONArray("params") ?: JSONArray())
                    if (r.has("exception")) {
                        val code = r.optString("errorcode")
                        if (code == "invalidtoken") { // لا يمكن المتابعة بدون دخول؛ نُبقي الكل ونتوقف
                            for (k in i until arr.length()) remain.put(arr.getJSONObject(k))
                            Secure.put(applicationContext, "opq", remain.toString())
                            if (done.isNotEmpty()) notifyDone(done)
                            return Result.retry()
                        }
                        ok = false; break // خطأ دائم في هذه العملية: نسقطها حتى لا تعلق الطابور
                    }
                }
                if (ok) done.add(op.optString("label", "عملية"))
            } catch (e: Throwable) {
                networkFail = true; remain.put(op) // خطأ شبكة: نُبقيها للمحاولة لاحقاً
            }
        }
        Secure.put(applicationContext, "opq", remain.toString())
        if (done.isNotEmpty()) notifyDone(done)
        return if (remain.length() > 0) Result.retry() else Result.success()
    }

    private fun notifyDone(labels: List<String>) {
        val ctx = applicationContext; val ch = "mta_ops"
        if (Build.VERSION.SDK_INT >= 26)
            ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(ch, "رفع العمليات المؤجّلة", NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(ctx, 78, Intent(ctx, MainActivity::class.java).putExtra("open", "ops").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val st = NotificationCompat.InboxStyle(); labels.take(6).forEach { st.addLine(it) }
        val n = NotificationCompat.Builder(ctx, ch)
            .setSmallIcon(android.R.drawable.stat_sys_upload_done)
            .setContentTitle("تم رفع " + labels.size + " عملية مؤجّلة ✓")
            .setContentText(labels.first())
            .setStyle(st).setAutoCancel(true).setContentIntent(open).build()
        try { NotificationManagerCompat.from(ctx).notify(4502, n) } catch (_: SecurityException) {}
    }
}
