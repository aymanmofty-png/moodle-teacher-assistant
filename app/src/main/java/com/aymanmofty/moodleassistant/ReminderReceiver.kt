package com.aymanmofty.moodleassistant

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/* تنبيه موعد الرفع المجدول: يفتح التطبيق فيُنفَّذ الرفع */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val ch = "mta_schedule"
        if (Build.VERSION.SDK_INT >= 26) {
            val nm = context.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(ch, "الرفع المجدول", NotificationManager.IMPORTANCE_HIGH))
        }
        val open = PendingIntent.getActivity(context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(context, ch)
            .setSmallIcon(android.R.drawable.stat_sys_upload)
            .setContentTitle(intent.getStringExtra("title") ?: "رفع مجدول")
            .setContentText((intent.getStringExtra("text") ?: "") + " — افتح التطبيق لتنفيذ الرفع")
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(open)
            .build()
        try { NotificationManagerCompat.from(context).notify(System.currentTimeMillis().toInt(), n) } catch (_: SecurityException) {}
    }
}
