package com.aymanmofty.moodleassistant

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.telephony.SmsManager
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import org.json.JSONArray
import org.json.JSONObject

/* إرسال الرسائل الجماعية في الخلفية: يستمر حتى لو خرجت من التطبيق */
class SmsService : Service() {
    companion object {
        private const val PREFS = "mta_sms"
        fun queue(c: Context, batch: String, items: String) {
            c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("q_" + batch, items).putString("r_" + batch, "{}").apply()
            val i = Intent(c, SmsService::class.java).putExtra("batch", batch)
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i) else c.startService(i)
        }
        fun status(c: Context, batch: String): String = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("r_" + batch, "{}") ?: "{}"
        fun stop(c: Context, batch: String) { c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("stop_" + batch, true).apply() }
    }
    override fun onBind(i: Intent?): IBinder? = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val batch = intent?.getStringExtra("batch") ?: return START_NOT_STICKY
        val n = ProgressService.build(this, "إرسال الرسائل", "يبدأ الإرسال…", 0, true)
        try { ServiceCompat.startForeground(this, 4402, n, if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0) } catch (e: Exception) { stopSelf(); return START_NOT_STICKY }
        Thread {
            val sp = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val items = try { JSONArray(sp.getString("q_" + batch, "[]")) } catch (_: Throwable) { JSONArray() }
            val res = try { JSONObject(sp.getString("r_" + batch, "{}")) } catch (_: Throwable) { JSONObject() }
            @Suppress("DEPRECATION")
            val sm: SmsManager = if (Build.VERSION.SDK_INT >= 31) getSystemService(SmsManager::class.java) else SmsManager.getDefault()
            var ok = 0; var fail = 0
            for (k in 0 until items.length()) {
                if (sp.getBoolean("stop_" + batch, false)) break
                val it = items.getJSONObject(k); val idx = it.optString("i")
                if (res.has(idx)) continue
                try {
                    val parts = sm.divideMessage(it.getString("text"))
                    sm.sendMultipartTextMessage(it.getString("phone"), null, parts, null, null)
                    res.put(idx, "ok"); ok++
                } catch (e: Throwable) { res.put(idx, "fail:" + (e.message ?: "خطأ")); fail++ }
                sp.edit().putString("r_" + batch, res.toString()).apply()
                val pct = ((k + 1) * 100) / maxOf(1, items.length())
                try { NotificationManagerCompat.from(this).notify(4402, ProgressService.build(this, "إرسال الرسائل", "أُرسلت ${k + 1} من ${items.length()}", pct, true)) } catch (_: SecurityException) {}
                try { Thread.sleep(3500) } catch (_: Throwable) {}
            }
            try { NotificationManagerCompat.from(this).notify(4403, ProgressService.build(this, "اكتمل إرسال الرسائل", "نجحت $ok • فشلت $fail", 100, false)) } catch (_: SecurityException) {}
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
            stopSelf()
        }.start()
        return START_NOT_STICKY
    }
}
