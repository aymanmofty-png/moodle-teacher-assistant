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
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/* فحص «ما الجديد» في الموديل كل ساعة حتى والتطبيق مغلق */
class BgWorker(ctx: Context, p: WorkerParameters) : Worker(ctx, p) {
    companion object {
        private const val NAME = "mta_news"
        fun configure(ctx: Context, cfg: String) {
            Secure.put(ctx, "bgcfg", cfg)
            val minutes = try { JSONObject(cfg).optLong("minutes", 60) } catch (_: Throwable) { 60L }
            val req = PeriodicWorkRequestBuilder<BgWorker>(maxOf(15L, minutes), TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.UPDATE, req)
        }
        fun disable(ctx: Context) {
            Secure.del(ctx, "bgcfg")
            WorkManager.getInstance(ctx).cancelUniqueWork(NAME)
        }
    }

    private fun ws(base: String, token: String, fn: String, params: List<Pair<String, String>>): JSONObject {
        val c = URL("$base/webservice/rest/server.php?moodlewsrestformat=json").openConnection() as HttpURLConnection
        c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = 20000; c.readTimeout = 30000
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
        val body = (listOf("wstoken" to token, "wsfunction" to fn) + params).joinToString("&") { URLEncoder.encode(it.first, "UTF-8") + "=" + URLEncoder.encode(it.second, "UTF-8") }
        c.outputStream.use { it.write(body.toByteArray()) }
        val t = c.inputStream.bufferedReader().readText()
        return if (t.trim().startsWith("{")) JSONObject(t) else JSONObject()
    }

    override fun doWork(): Result {
        val cfgS = Secure.get(applicationContext, "bgcfg") ?: return Result.success()
        return try {
            val cfg = JSONObject(cfgS)
            val base = cfg.getString("url"); val token = cfg.getString("token")
            val since = cfg.optLong("since", System.currentTimeMillis() / 1000 - 3600)
            val now = System.currentTimeMillis() / 1000
            val courses = cfg.getJSONArray("courses")
            val lines = mutableListOf<String>()
            var total = 0
            var target: String? = null
            for (i in 0 until courses.length()) {
                val co = courses.getJSONObject(i)
                val r = ws(base, token, "core_course_get_updates_since", listOf("courseid" to co.getInt("id").toString(), "since" to since.toString()))
                if (r.has("exception")) { if (r.optString("errorcode") == "invalidtoken") return Result.success(); continue }
                val ins = r.optJSONArray("instances") ?: continue
                var subs = 0; var att = 0; var forum = 0; var added = 0
                for (j in 0 until ins.length()) {
                    val inst = ins.getJSONObject(j)
                    val u = inst.optJSONArray("updates") ?: continue
                    for (k in 0 until u.length()) {
                        val x = u.getJSONObject(k); val n = x.optJSONArray("itemids")?.length() ?: 0
                        when (x.optString("name")) {
                            "usersubmissions" -> { subs += maxOf(1, n); if (target == null && inst.optString("contextlevel") == "module") target = JSONObject().put("s", "mgrade").put("cid", co.getInt("id")).put("cmid", inst.getInt("id")).toString() }
                            "userattempts" -> att += maxOf(1, n)
                            "discussions", "posts" -> forum += maxOf(1, n)
                            "configuration", "contentfiles" -> added++
                        }
                    }
                }
                val parts = mutableListOf<String>()
                if (subs > 0) parts.add("$subs تسليم")
                if (att > 0) parts.add("$att محاولة اختبار")
                if (forum > 0) parts.add("$forum مشاركة")
                if (added > 0) parts.add("$added تحديث محتوى")
                if (parts.isNotEmpty()) { lines.add(co.optString("name") + ": " + parts.joinToString("، ")); total += subs + att + forum + added }
            }
            cfg.put("since", now); Secure.put(applicationContext, "bgcfg", cfg.toString())
            if (lines.isNotEmpty()) notifyNews(lines, total, target)
            Result.success()
        } catch (e: Throwable) { Result.retry() }
    }

    private fun notifyNews(lines: List<String>, total: Int, target: String?) {
        val ctx = applicationContext; val ch = "mta_news"
        if (Build.VERSION.SDK_INT >= 26)
            ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(ch, "ما الجديد في الموديل", NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(ctx, 77, Intent(ctx, MainActivity::class.java).putExtra("open", target ?: "moodle").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val st = NotificationCompat.InboxStyle(); lines.take(6).forEach { st.addLine(it) }
        val n = NotificationCompat.Builder(ctx, ch)
            .setSmallIcon(android.R.drawable.stat_notify_more)
            .setContentTitle("جديد في الموديل ($total)")
            .setContentText(lines.first())
            .setStyle(st).setAutoCancel(true).setContentIntent(open).build()
        try { NotificationManagerCompat.from(ctx).notify(4501, n) } catch (_: SecurityException) {}
    }
}
