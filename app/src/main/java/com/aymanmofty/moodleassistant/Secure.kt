package com.aymanmofty.moodleassistant

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/* تخزين مشفّر بمفتاح من خزنة أندرويد (لا يخرج المفتاح من الهاتف) */
object Secure {
    private const val ALIAS = "mta_secret_v1"
    private const val PREFS = "mta_sec"

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        g.init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build())
        return g.generateKey()
    }

    private fun enc(plain: String): String {
        val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, key())
        val out = c.doFinal(plain.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(c.iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(out, Base64.NO_WRAP)
    }

    private fun dec(s: String): String {
        val p = s.split(":"); if (p.size != 2) return ""
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)))
        return String(c.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), Charsets.UTF_8)
    }

    @Synchronized fun put(ctx: Context, k: String, v: String) {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (v.isEmpty()) sp.edit().remove(k).apply() else sp.edit().putString(k, enc(v)).apply()
    }

    @Synchronized fun get(ctx: Context, k: String): String? {
        val s = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(k, null) ?: return null
        return try { dec(s) } catch (_: Throwable) { null }
    }

    @Synchronized fun del(ctx: Context, k: String) { ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(k).apply() }

    /* إضافة عنصر إلى قائمة مشفّرة دون فتحها للمستخدم */
    @Synchronized fun append(ctx: Context, k: String, json: String) {
        val arr = try { JSONArray(get(ctx, k) ?: "[]") } catch (_: Throwable) { JSONArray() }
        arr.put(JSONObject(json))
        put(ctx, k, arr.toString())
    }
}
