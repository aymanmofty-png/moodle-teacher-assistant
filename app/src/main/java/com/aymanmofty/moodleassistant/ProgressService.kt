package com.aymanmofty.moodleassistant

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/* خدمة أمامية تُبقي العملية الجارية تعمل إن خرجت من التطبيق، مع إشعار بنسبة التقدم */
class ProgressService : Service() {
    companion object {
        const val CH = "mta_progress"
        const val ID = 4401
        var running = false
        fun build(c: Context, title: String, text: String, pct: Int, ongoing: Boolean): android.app.Notification {
            if (Build.VERSION.SDK_INT >= 26) {
                val nm = c.getSystemService(NotificationManager::class.java)
                nm.createNotificationChannel(NotificationChannel(CH, "تقدم العمليات", NotificationManager.IMPORTANCE_LOW))
            }
            val open = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val b = NotificationCompat.Builder(c, CH)
                .setSmallIcon(android.R.drawable.stat_sys_upload)
                .setContentTitle(title)
                .setContentText(text)
                .setOnlyAlertOnce(true)
                .setOngoing(ongoing)
                .setContentIntent(open)
            if (ongoing) b.setProgress(100, pct, false)
            return b.build()
        }
    }
    override fun onBind(i: Intent?): IBinder? = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val n = build(this, intent?.getStringExtra("title") ?: "مساعد معلم موديل", intent?.getStringExtra("text") ?: "", intent?.getIntExtra("pct", 0) ?: 0, true)
        try {
            ServiceCompat.startForeground(this, ID, n, if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0)
            running = true
        } catch (e: Exception) { stopSelf() }
        return START_NOT_STICKY
    }
    override fun onDestroy() { running = false; super.onDestroy() }
}
