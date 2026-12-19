package com.aymanmofty.moodleassistant

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.graphics.pdf.PdfRenderer
import android.app.NotificationManager
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PageRange
import android.os.CancellationSignal
import android.print.PrintManager
import android.provider.MediaStore
import android.telephony.SmsManager
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import android.widget.LinearLayout
import android.widget.TextView
import android.view.Gravity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.net.CookieHandler
import java.net.CookiePolicy
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    companion object {
        private const val HOST = "appassets.androidplatform.net"
        private const val START_URL = "https://$HOST/assets/index.html"
        private const val SMS_SENT = "com.aymanmofty.moodleassistant.SMS_SENT"
    }

    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private lateinit var pickFiles: ActivityResultLauncher<Intent>
    private lateinit var askWrite: ActivityResultLauncher<String>
    private lateinit var askSms: ActivityResultLauncher<String>
    private lateinit var askNotif: ActivityResultLauncher<String>
    private var pendingSave: Triple<String, String, ByteArray>? = null
    private var smsPermCb: String? = null
    private val pendingSms = HashMap<String, Boolean>()
    private var smsReq = 1000
    private val pool = Executors.newFixedThreadPool(4)
    private val main = Handler(Looper.getMainLooper())
    private var printRef: WebView? = null
    private val pdfs = HashMap<String, PdfRenderer>()
    private var notifAsked = false
    private var browser: LinearLayout? = null
    private var browserWeb: WebView? = null
    private var unlockedUntil = 0L
    private var pendingOpen: String? = null
    private var pendingFile: Pair<String, String>? = null

    private val smsReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            val id = i.getStringExtra("id") ?: return
            if (pendingSms.remove(id) != null) {
                val ok = resultCode == Activity.RESULT_OK
                cb(id, JSONObject().put("ok", ok).put("err", if (ok) "" else "رمز الخطأ $resultCode").toString())
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (CookieHandler.getDefault() == null) CookieHandler.setDefault(java.net.CookieManager(null, CookiePolicy.ACCEPT_ALL))
        WebView.enableSlowWholeDocumentDraw()
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.parseColor("#f4f3fa")
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = true
        }

        root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#3f3d9e"))
        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#f4f3fa"))
        root.addView(web, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }

        pickFiles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
            val cbk = fileCallback ?: return@registerForActivityResult
            fileCallback = null
            val data = res.data
            if (res.resultCode != RESULT_OK || data == null) { cbk.onReceiveValue(null); return@registerForActivityResult }
            val uris = mutableListOf<Uri>()
            val clip = data.clipData
            if (clip != null) for (i in 0 until clip.itemCount) uris.add(clip.getItemAt(i).uri)
            else data.data?.let { uris.add(it) }
            cbk.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
        }
        askWrite = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
            val p = pendingSave; pendingSave = null
            if (ok && p != null) saveToDownloads(p.first, p.second, p.third)
            else if (p != null) toast("لم يُسمح بالحفظ، استعمل زر المشاركة")
        }
        askSms = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
            val id = smsPermCb; smsPermCb = null
            if (id != null) cb(id, JSONObject().put("granted", ok).toString())
        }
        askNotif = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }
        ContextCompat.registerReceiver(this, smsReceiver, IntentFilter(SMS_SENT), ContextCompat.RECEIVER_NOT_EXPORTED)

        val loader = WebViewAssetLoader.Builder()
            .setDomain(HOST)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_NO_CACHE
            textZoom = 100
            setSupportMultipleWindows(false)
        }
        web.addJavascriptInterface(Bridge(), "MTA")

        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, SHIM, setOf("https://$HOST"))
        }

        web.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (u.host == HOST) return false
                if (!request.isForMainFrame) return false
                if (u.scheme == "http" || u.scheme == "https") { web.evaluateJavascript("try{openLink(" + JSONObject.quote(u.toString()) + ")}catch(e){MTA.openUrl(" + JSONObject.quote(u.toString()) + ")}", null); return true }
                openExternal(u.toString())
                return true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                view.evaluateJavascript(SHIM, null)
                pendingOpen?.let { o -> pendingOpen = null; main.postDelayed({ web.evaluateJavascript("try{openFromNotif(" + JSONObject.quote(o) + ")}catch(e){try{go('moodle')}catch(x){}}", null) }, 1200) }
                pendingFile?.let { f -> pendingFile = null; main.postDelayed({ fireSharedPdf(f) }, 1400) }
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val types = params.acceptTypes
                    .flatMap { it.split(",") }.map { it.trim() }.filter { it.isNotEmpty() && !it.startsWith(".") }
                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (types.size == 1) types[0] else "*/*"
                    if (types.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, types.toTypedArray())
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                }
                return try {
                    pickFiles.launch(Intent.createChooser(intent, "اختر الملف"))
                    true
                } catch (e: Exception) {
                    fileCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                browserWeb?.let { b -> if (b.canGoBack()) b.goBack() else closeBrowser(); return }
                web.evaluateJavascript(BACK_JS) { r ->
                    if (r != null && r.contains("x")) finish()
                }
            }
        })

        // امسح مخبّأ الويب مرة واحدة عند كل تحديث للتطبيق، كي تظهر التعديلات الجديدة دائماً
        try {
            val vc = packageManager.getPackageInfo(packageName, 0).let { if (Build.VERSION.SDK_INT >= 28) it.longVersionCode else it.versionCode.toLong() }
            val sp = getSharedPreferences("app", MODE_PRIVATE)
            if (sp.getLong("lastVc", -1L) != vc) { web.clearCache(true); sp.edit().putLong("lastVc", vc).apply() }
        } catch (e: Exception) {}

        pendingOpen = intent?.getStringExtra("open")
        incomingPdfUri(intent)?.let { u -> pendingFile = readPdf(u) }
        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl(START_URL)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra("open")?.let { o -> web.evaluateJavascript("try{openFromNotif(" + JSONObject.quote(o) + ")}catch(e){try{go('moodle')}catch(x){}}", null) }
        incomingPdfUri(intent)?.let { u -> readPdf(u)?.let { f -> main.postDelayed({ fireSharedPdf(f) }, 300) } }
    }

    /* ===== متصفح داخلي للأنشطة (بجلسة دخول تلقائي) ===== */
    @SuppressLint("SetJavaScriptEnabled")
    private fun openBrowser(url: String) {
        closeBrowser()
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.WHITE) }
        val bar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setBackgroundColor(Color.parseColor("#3f3d9e")); gravity = Gravity.CENTER_VERTICAL; setPadding(16, 8, 16, 8) }
        val title = TextView(this).apply { setTextColor(Color.WHITE); textSize = 15f; text = "عرض داخل التطبيق"; maxLines = 1 }
        fun b(t: String, f: () -> Unit) = TextView(this).apply { text = t; setTextColor(Color.parseColor("#f2b84b")); textSize = 18f; setPadding(24, 8, 24, 8); setOnClickListener { f() } }
        val w = WebView(this)
        bar.addView(b("✕") { closeBrowser() })
        bar.addView(b("→") { if (w.canGoBack()) w.goBack() else closeBrowser() })
        bar.addView(title, LinearLayout.LayoutParams(0, -2, 1f))
        bar.addView(b("⟳") { requestedOrientation = if (requestedOrientation == android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE) android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE })
        bar.addView(b("↗") { openExternal(w.url ?: url) })
        w.settings.apply { javaScriptEnabled = true; domStorageEnabled = true; mediaPlaybackRequiresUserGesture = false; builtInZoomControls = true; displayZoomControls = false; useWideViewPort = true; loadWithOverviewMode = true }
        android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(w, true)
        w.webViewClient = object : WebViewClient() {
            override fun onPageFinished(v: WebView, u: String?) {
                title.text = v.title ?: ""
                v.evaluateJavascript("(function(){var s=document.createElement('style');s.textContent='html,body{max-width:100vw;overflow-x:hidden}select,input,textarea{max-width:100% !important}.table-responsive,table{display:block;max-width:100%;overflow-x:auto}table td,table th{white-space:nowrap}img{max-width:100%;height:auto}';document.head.appendChild(s);})()", null)
            }
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val s = r.url.scheme ?: ""
                if (s == "http" || s == "https") return false
                openExternal(r.url.toString()); return true
            }
        }
        w.webChromeClient = WebChromeClient()
        w.setDownloadListener { u, _, _, _, _ -> openExternal(u) }
        box.addView(bar, LinearLayout.LayoutParams(-1, -2))
        box.addView(w, LinearLayout.LayoutParams(-1, 0, 1f))
        root.addView(box, FrameLayout.LayoutParams(-1, -1))
        browser = box; browserWeb = w
        w.loadUrl(url)
    }

    private fun closeBrowser() {
        requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        browserWeb?.let { try { it.stopLoading(); it.destroy() } catch (_: Throwable) {} }
        browser?.let { root.removeView(it) }
        browser = null; browserWeb = null
    }

    /* ===== بوابة البصمة أو قفل الشاشة ===== */
    private fun authThen(reason: String, ok: () -> Unit, fail: (String) -> Unit) {
        if (System.currentTimeMillis() < unlockedUntil) { ok(); return }
        val auths = BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        val can = BiometricManager.from(this).canAuthenticate(auths)
        if (can == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED || can == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE || can == BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE) {
            /* الهاتف بلا قفل: لا يمكن الحماية أكثر من ذلك */
            toast("ننصح بضبط قفل شاشة للهاتف لحماية هذه البيانات"); ok(); return
        }
        val prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { unlockedUntil = System.currentTimeMillis() + 120000; ok() }
            override fun onAuthenticationError(code: Int, msg: CharSequence) { fail(msg.toString()) }
        })
        prompt.authenticate(BiometricPrompt.PromptInfo.Builder().setTitle("تأكيد هويتك").setSubtitle(reason).setAllowedAuthenticators(auths).build())
    }

    /* ===== فتح ملف في تطبيق آخر ===== */
    private fun openWithApp(name: String, mime: String, bytes: ByteArray) {
        try {
            val dir = File(cacheDir, "open").apply { mkdirs() }
            val f = File(dir, safeName(name)); FileOutputStream(f).use { it.write(bytes) }
            val uri = FileProvider.getUriForFile(this, "$packageName.files", f)
            val i = Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime.ifEmpty { "application/octet-stream" }).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            startActivity(Intent.createChooser(i, "افتح بـ"))
        } catch (e: Throwable) { toast("لا يوجد تطبيق لفتح هذا الملف") }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onDestroy() {
        try { unregisterReceiver(smsReceiver) } catch (_: Exception) {}
        web.destroy()
        super.onDestroy()
    }

    private fun toast(m: String) = runOnUiThread { Toast.makeText(this, m, Toast.LENGTH_LONG).show() }

    /* ===== استقبال ملف PDF نزّله المستخدم بنفسه (فتح بواسطة/مشاركة) — لا يتّصل التطبيق بالموديل ===== */
    private fun incomingPdfUri(i: Intent?): Uri? {
        i ?: return null
        return when (i.action) {
            Intent.ACTION_VIEW -> i.data
            Intent.ACTION_SEND -> if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                                  else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_STREAM)
            else -> null
        }
    }
    private fun readPdf(uri: Uri): Pair<String, String>? {
        return try {
            val mime = contentResolver.getType(uri) ?: ""
            var name = "ملف.pdf"
            try {
                contentResolver.query(uri, null, null, null, null)?.use { c ->
                    val idx = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0 && c.moveToFirst()) c.getString(idx)?.let { if (it.isNotBlank()) name = it }
                }
            } catch (e: Exception) {}
            if (!mime.contains("pdf") && !name.lowercase().endsWith(".pdf")) return null
            val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
            if (bytes.isEmpty()) return null
            if (bytes.size > 40_000_000) { toast("الملف كبير جداً"); return null }
            if (!name.lowercase().endsWith(".pdf")) name += ".pdf"
            Pair(name, Base64.encodeToString(bytes, Base64.NO_WRAP))
        } catch (e: Exception) { null }
    }
    private fun fireSharedPdf(f: Pair<String, String>) {
        web.evaluateJavascript("try{onSharedPdf(" + JSONObject.quote(f.first) + "," + JSONObject.quote(f.second) + ")}catch(e){}", null)
    }

    private fun cb(id: String, json: String) = runOnUiThread {
        web.evaluateJavascript("window.MTA_CB&&window.MTA_CB(" + JSONObject.quote(id) + "," + json + ")", null)
    }

    private fun openExternal(url: String) {
        try {
            if (url.startsWith("smsto:") || url.startsWith("sms:")) {
                val num = url.substringAfter(":").substringBefore("?")
                val body = if (url.contains("body=")) URLDecoder.decode(url.substringAfter("body="), "UTF-8") else ""
                startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:$num")).putExtra("sms_body", body))
            } else startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: ActivityNotFoundException) {
            toast("لا يوجد تطبيق لفتح هذا الرابط")
        }
    }

    /* ===== الحفظ في التنزيلات ===== */
    private fun saveToDownloads(name: String, mime: String, bytes: ByteArray, quiet: Boolean = false): Boolean {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val cv = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                    put(MediaStore.MediaColumns.MIME_TYPE, mime)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    put(MediaStore.MediaColumns.IS_PENDING, 1)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv)
                    ?: throw IllegalStateException("insert")
                contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
                cv.clear(); cv.put(MediaStore.MediaColumns.IS_PENDING, 0)
                contentResolver.update(uri, cv, null, null)
            } else {
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE)
                    != PackageManager.PERMISSION_GRANTED
                ) {
                    pendingSave = Triple(name, mime, bytes)
                    runOnUiThread { askWrite.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE) }
                    return false
                }
                val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                dir.mkdirs()
                var f = File(dir, name); var i = 1
                while (f.exists()) { f = File(dir, name.replace(Regex("(\\.[^.]*)?$"), "($i)$1")); i++ }
                FileOutputStream(f).use { it.write(bytes) }
            }
            if (!quiet) toast("حُفظ الملف في مجلد التنزيلات (Download):\n$name")
            return true
        } catch (e: Exception) {
            toast("تعذّر الحفظ: ${e.message}")
            return false
        }
    }

    /* ===== المشاركة ===== */
    private fun shareFile(name: String, mime: String, bytes: ByteArray, title: String) {
        try {
            val dir = File(cacheDir, "shared"); dir.mkdirs()
            dir.listFiles()?.forEach { it.delete() }
            val f = File(dir, name); f.writeBytes(bytes)
            val uri = FileProvider.getUriForFile(this, "$packageName.files", f)
            val send = Intent(Intent.ACTION_SEND).apply {
                type = mime
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, title)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            runOnUiThread { startActivity(Intent.createChooser(send, "مشاركة الملف")) }
        } catch (e: Exception) {
            toast("تعذّرت المشاركة: ${e.message}")
        }
    }

    private fun shareManyFiles(names: List<String>, mime: String, datas: List<ByteArray>, title: String) {
        try {
            val dir = File(cacheDir, "shared"); dir.mkdirs()
            dir.listFiles()?.forEach { it.delete() }
            val uris = ArrayList<android.net.Uri>()
            val used = HashSet<String>()
            for (i in datas.indices) {
                var nm = if (i < names.size) safeName(names[i]) else "file_$i.png"
                while (!used.add(nm)) nm = "_$nm"
                val f = File(dir, nm); f.writeBytes(datas[i])
                uris.add(FileProvider.getUriForFile(this, "$packageName.files", f))
            }
            val send = Intent(Intent.ACTION_SEND_MULTIPLE).apply {
                type = mime
                putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
                putExtra(Intent.EXTRA_SUBJECT, title)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            runOnUiThread { startActivity(Intent.createChooser(send, "مشاركة الملفات")) }
        } catch (e: Exception) {
            toast("تعذّرت المشاركة: ${e.message}")
        }
    }

    /* ===== الاتصال بالموديل (بلا قيود CORS، مع حفظ الجلسة) ===== */
    private fun doHttp(spec: JSONObject): JSONObject {
        var url = URL(spec.getString("url"))
        var method = spec.optString("method", "GET")
        var body: ByteArray? = null
        var ctype: String? = null
        val headers = spec.optJSONObject("headers") ?: JSONObject()
        if (spec.has("multipart")) {
            val boundary = "----MTA" + System.currentTimeMillis()
            val out = ByteArrayOutputStream()
            val parts = spec.getJSONArray("multipart")
            for (i in 0 until parts.length()) {
                val p = parts.getJSONObject(i)
                out.write("--$boundary\r\n".toByteArray())
                if (p.has("b64")) {
                    val fname = p.optString("filename", "file").replace("\"", "")
                    out.write("Content-Disposition: form-data; name=\"${p.getString("name")}\"; filename=\"$fname\"\r\n".toByteArray(Charsets.UTF_8))
                    out.write("Content-Type: ${p.optString("mime", "application/octet-stream")}\r\n\r\n".toByteArray())
                    out.write(Base64.decode(p.getString("b64"), Base64.DEFAULT))
                } else {
                    out.write("Content-Disposition: form-data; name=\"${p.getString("name")}\"\r\n\r\n".toByteArray(Charsets.UTF_8))
                    out.write(p.optString("value").toByteArray(Charsets.UTF_8))
                }
                out.write("\r\n".toByteArray())
            }
            out.write("--$boundary--\r\n".toByteArray())
            body = out.toByteArray(); ctype = "multipart/form-data; boundary=$boundary"
        } else if (spec.has("body")) {
            body = spec.getString("body").toByteArray(Charsets.UTF_8)
            ctype = if (headers.has("Content-Type")) headers.getString("Content-Type") else "application/x-www-form-urlencoded"
        }
        var hops = 0
        while (true) {
            val conn = url.openConnection() as HttpURLConnection
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 30000
            conn.readTimeout = 180000
            conn.requestMethod = method
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) MoodleTeacherAssistant/1.0")
            conn.setRequestProperty("Accept-Language", "ar,en;q=0.8")
            val keys = headers.keys()
            while (keys.hasNext()) { val k = keys.next(); if (k != "Content-Type") conn.setRequestProperty(k, headers.getString(k)) }
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", ctype)
                conn.setFixedLengthStreamingMode(body.size)
                conn.outputStream.use { it.write(body) }
            }
            val code = conn.responseCode
            val loc = conn.getHeaderField("Location")
            if (code in 300..399 && loc != null && hops < 12) {
                hops++
                url = URL(url, loc)
                if (code != 307 && code != 308) { method = "GET"; body = null; ctype = null }
                try { conn.inputStream?.close() } catch (_: Exception) {}
                conn.disconnect()
                continue
            }
            val stream = try { if (code >= 400) conn.errorStream else conn.inputStream } catch (e: Exception) { conn.errorStream }
            val bytes = stream?.use { it.readBytes() } ?: ByteArray(0)
            conn.disconnect()
            val res = JSONObject().put("status", code).put("url", url.toString())
            val saveAs = spec.optJSONObject("saveAs")
            when {
                saveAs != null && code < 400 -> {
                    val ok = saveToDownloads(saveAs.optString("name", "file"), saveAs.optString("mime", "application/octet-stream"), bytes, true)
                    if (ok) res.put("saved", saveAs.optString("name")) else res.put("b64", Base64.encodeToString(bytes, Base64.NO_WRAP))
                }
                spec.optBoolean("binary") -> res.put("b64", Base64.encodeToString(bytes, Base64.NO_WRAP))
                else -> res.put("text", String(bytes, Charsets.UTF_8))
            }
            return res
        }
    }

    /* ===== صورة من HTML ===== */
    private fun renderHtmlImage(id: String, html: String, widthPx: Int) {
        val w = WebView(this)
        w.settings.javaScriptEnabled = false
        w.settings.useWideViewPort = true
        w.settings.loadWithOverviewMode = true
        w.setBackgroundColor(Color.WHITE)
        /* الطبقة البرمجية: تصيير حادّ للصور الطويلة (يتفادى تدهور الطبقة المسرَّعة) */
        try { w.setLayerType(android.view.View.LAYER_TYPE_SOFTWARE, null) } catch (_: Exception) {}
        root.addView(w, 0, FrameLayout.LayoutParams(widthPx, 50))
        var done = false
        fun fail(msg: String) { try { root.removeView(w); w.destroy() } catch (_: Exception) {}; cb(id, JSONObject().put("error", msg).toString()) }
        w.webViewClient = object : WebViewClient() {
            override fun onPageFinished(v: WebView, u: String?) {
                if (done) return
                done = true
                main.postDelayed({
                    try {
                        val density = resources.displayMetrics.density
                        val hPx = minOf(16000, maxOf(200, (v.contentHeight * density).toInt() + 10))
                        v.layoutParams = FrameLayout.LayoutParams(widthPx, hPx)
                        v.requestLayout()
                        main.postDelayed({
                            try {
                                val h2 = minOf(16000, maxOf(hPx, (v.contentHeight * density).toInt() + 10))
                                /* تصيير فائق الدقة: نرسم المحتوى بضعف المقياس ليخرج الخط حادّاً،
                                   مع حدٍّ آمن للذاكرة (ميزانية بكسلات) حتى لا تتدهور الصور الطويلة */
                                var scale = 2f
                                val maxH = 16000f
                                if (h2 * scale > maxH) scale = minOf(scale, maxH / h2)
                                val budget = 26_000_000.0
                                if (widthPx.toDouble() * h2 * scale * scale > budget)
                                    scale = Math.sqrt(budget / (widthPx.toDouble() * h2)).toFloat()
                                if (scale < 1f) scale = 1f
                                val outW = maxOf(1, (widthPx * scale).toInt())
                                val outH = maxOf(1, (h2 * scale).toInt())
                                val bmp = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
                                val c = Canvas(bmp); c.drawColor(Color.WHITE)
                                if (scale != 1f) c.scale(scale, scale)
                                v.draw(c)
                                val out = ByteArrayOutputStream(); bmp.compress(Bitmap.CompressFormat.PNG, 100, out); bmp.recycle()
                                root.removeView(v); v.destroy()
                                cb(id, JSONObject().put("b64", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)).toString())
                            } catch (e: Throwable) { fail(e.message ?: "error") }
                        }, 700)
                    } catch (e: Throwable) { fail(e.message ?: "error") }
                }, 400)
            }
        }
        w.loadDataWithBaseURL("https://$HOST/", html, "text/html", "UTF-8", null)
    }

    /* ===== PDF متجهي مباشر من HTML (نصّ حادّ، صفحات متعدّدة، بلا نافذة طباعة) ===== */
    private val pdfRefs = ArrayList<WebView>()
    private fun renderHtmlPdf(id: String, html: String, fileName: String, title: String) {
        val w = WebView(this)
        w.settings.javaScriptEnabled = false
        root.addView(w, 0, FrameLayout.LayoutParams(1, 1))
        pdfRefs.add(w)
        var done = false
        fun fail(msg: String) { try { root.removeView(w); pdfRefs.remove(w); w.destroy() } catch (_: Exception) {}; cb(id, JSONObject().put("error", msg).toString()) }
        w.webViewClient = object : WebViewClient() {
            override fun onPageFinished(v: WebView, u: String?) {
                if (done) return
                done = true
                main.postDelayed({
                    try {
                        val docName = if (title.isNotEmpty()) title else "تقرير"
                        val adapter = v.createPrintDocumentAdapter(docName)
                        val attrs = PrintAttributes.Builder()
                            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                            .setResolution(PrintAttributes.Resolution("pdf", "pdf", 600, 600))
                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                            .build()
                        val file = File(cacheDir, "gen_${System.currentTimeMillis()}.pdf")
                        val pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_WRITE or ParcelFileDescriptor.MODE_CREATE or ParcelFileDescriptor.MODE_TRUNCATE)
                        android.print.PdfPrinter.write(adapter, attrs, pfd) { ok, err ->
                            if (ok) {
                                try {
                                    try { pfd.close() } catch (_: Exception) {}
                                    val bytes = file.readBytes()
                                    try { root.removeView(w); pdfRefs.remove(w); w.destroy() } catch (_: Exception) {}
                                    try { file.delete() } catch (_: Exception) {}
                                    cb(id, JSONObject().put("b64", Base64.encodeToString(bytes, Base64.NO_WRAP)).put("name", fileName).toString())
                                } catch (e: Throwable) { fail(e.message ?: "error") }
                            } else { try { pfd.close() } catch (_: Exception) {}; fail(err ?: "write failed") }
                        }
                    } catch (e: Throwable) { fail(e.message ?: "error") }
                }, 350)
            }
        }
        w.loadDataWithBaseURL("https://$HOST/", html, "text/html", "UTF-8", null)
    }

    inner class Bridge {
        @JavascriptInterface
        fun copy(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("نص", text))
            }
        }

        @JavascriptInterface
        fun saveFile(name: String, mime: String, b64: String) {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            saveToDownloads(safeName(name), mime.ifEmpty { "application/octet-stream" }, bytes)
        }

        @JavascriptInterface
        fun shareFile(name: String, mime: String, b64: String, title: String) {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            this@MainActivity.shareFile(safeName(name), mime.ifEmpty { "application/octet-stream" }, bytes, title)
        }

        @JavascriptInterface
        fun shareFiles(namesJson: String, mime: String, b64Json: String, title: String) {
            try {
                val na = org.json.JSONArray(namesJson)
                val ba = org.json.JSONArray(b64Json)
                val names = ArrayList<String>(); val datas = ArrayList<ByteArray>()
                for (i in 0 until ba.length()) {
                    names.add(if (i < na.length()) na.getString(i) else "file_$i.png")
                    datas.add(Base64.decode(ba.getString(i), Base64.DEFAULT))
                }
                if (datas.isEmpty()) return
                this@MainActivity.shareManyFiles(names, mime.ifEmpty { "image/png" }, datas, title)
            } catch (e: Exception) { toast("تعذّرت المشاركة: ${e.message}") }
        }

        @JavascriptInterface
        fun http(id: String, spec: String) {
            pool.execute {
                val res = try { doHttp(JSONObject(spec)) } catch (e: Throwable) { JSONObject().put("error", e.message ?: e.toString()) }
                cb(id, res.toString())
            }
        }

        @JavascriptInterface
        fun smsPermission(id: String) {
            if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED)
                cb(id, "{\"granted\":true}")
            else { smsPermCb = id; runOnUiThread { askSms.launch(Manifest.permission.SEND_SMS) } }
        }

        @JavascriptInterface
        fun sendSms(id: String, number: String, text: String) {
            runOnUiThread {
                try {
                    @Suppress("DEPRECATION")
                    val sm: SmsManager = if (Build.VERSION.SDK_INT >= 31) getSystemService(SmsManager::class.java) else SmsManager.getDefault()
                    val parts = sm.divideMessage(text)
                    val intent = Intent(SMS_SENT).setPackage(packageName).putExtra("id", id)
                    val pi = PendingIntent.getBroadcast(this@MainActivity, smsReq++, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
                    pendingSms[id] = true
                    val sent = ArrayList<PendingIntent>(); for (i in 0 until parts.size) sent.add(pi)
                    sm.sendMultipartTextMessage(number, null, parts, sent, null)
                    main.postDelayed({ if (pendingSms.remove(id) != null) cb(id, "{\"ok\":false,\"err\":\"لم يصل تأكيد الإرسال\"}") }, 45000)
                } catch (e: Throwable) {
                    pendingSms.remove(id)
                    cb(id, JSONObject().put("ok", false).put("err", e.message ?: "error").toString())
                }
            }
        }

        @JavascriptInterface
        fun openUrl(url: String) { runOnUiThread { openExternal(url) } }

        @JavascriptInterface
        fun printHtml(html: String, title: String) {
            runOnUiThread {
                val w = WebView(this@MainActivity); printRef = w
                var done = false
                w.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(v: WebView, u: String?) {
                        if (done) return
                        done = true
                        val pm = getSystemService(Context.PRINT_SERVICE) as PrintManager
                        pm.print(title, v.createPrintDocumentAdapter(title), PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
                    }
                }
                w.loadDataWithBaseURL("https://$HOST/", html, "text/html", "UTF-8", null)
            }
        }

        @JavascriptInterface
        fun htmlToImage(id: String, html: String, width: Int) {
            runOnUiThread { renderHtmlImage(id, html, if (width > 0) width else 1080) }
        }

        @JavascriptInterface
        fun htmlToPdf(id: String, html: String, fileName: String, title: String) {
            runOnUiThread { renderHtmlPdf(id, html, fileName, title) }
        }

        @JavascriptInterface
        fun pdfLoad(id: String, key: String, b64: String) {
            pool.execute {
                try {
                    val dir = File(cacheDir, "pdf"); dir.mkdirs()
                    val f = File(dir, key.replace(Regex("[^A-Za-z0-9_]"), "_") + ".pdf")
                    f.writeBytes(Base64.decode(b64, Base64.DEFAULT))
                    synchronized(pdfs) { pdfs.remove(key)?.close() }
                    val r = PdfRenderer(ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY))
                    synchronized(pdfs) { pdfs[key] = r }
                    cb(id, JSONObject().put("pages", r.pageCount).toString())
                } catch (e: Throwable) { cb(id, JSONObject().put("error", e.message ?: "error").toString()) }
            }
        }

        @JavascriptInterface
        fun pdfPage(id: String, key: String, index: Int, width: Int) {
            pool.execute {
                try {
                    val r = synchronized(pdfs) { pdfs[key] } ?: throw IllegalStateException("الملف غير مفتوح")
                    val out = ByteArrayOutputStream()
                    synchronized(r) {
                        val p = r.openPage(index)
                        val w = maxOf(200, minOf(2400, width))
                        val h = (w.toFloat() * p.height / p.width).toInt()
                        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                        bmp.eraseColor(Color.WHITE)
                        p.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        p.close()
                        bmp.compress(Bitmap.CompressFormat.JPEG, 88, out); bmp.recycle()
                    }
                    cb(id, JSONObject().put("b64", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)).toString())
                } catch (e: Throwable) { cb(id, JSONObject().put("error", e.message ?: "error").toString()) }
            }
        }

        @JavascriptInterface
        fun progress(title: String, text: String, pct: Int) {
            runOnUiThread {
                try {
                    if (!notifAsked && Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) { notifAsked = true; askNotif.launch(Manifest.permission.POST_NOTIFICATIONS) }
                    if (!ProgressService.running) {
                        val i = Intent(this@MainActivity, ProgressService::class.java).putExtra("title", title).putExtra("text", text).putExtra("pct", pct)
                        ContextCompat.startForegroundService(this@MainActivity, i)
                    } else {
                        val nm = getSystemService(NotificationManager::class.java)
                        nm.notify(ProgressService.ID, ProgressService.build(this@MainActivity, title, "$pct٪ – $text", pct, true))
                    }
                } catch (_: Throwable) {}
            }
        }

        @JavascriptInterface
        fun progressDone(text: String) {
            runOnUiThread {
                try {
                    stopService(Intent(this@MainActivity, ProgressService::class.java))
                    val nm = getSystemService(NotificationManager::class.java)
                    nm.notify(ProgressService.ID + 1, ProgressService.build(this@MainActivity, "مساعد معلم موديل", text, 100, false))
                } catch (_: Throwable) {}
            }
        }

        @JavascriptInterface
        fun secretPut(k: String, v: String) { try { Secure.put(this@MainActivity, k, v) } catch (e: Throwable) { toast("تعذّر الحفظ المشفّر: ${e.message}") } }

        @JavascriptInterface
        fun secretDel(k: String) { Secure.del(this@MainActivity, k) }

        @JavascriptInterface
        fun secretAppend(k: String, json: String) { try { Secure.append(this@MainActivity, k, json) } catch (_: Throwable) {} }

        @JavascriptInterface
        fun secretGet(id: String, k: String, auth: Boolean, reason: String) {
            val give = { cb(id, JSONObject().put("value", Secure.get(this@MainActivity, k) ?: JSONObject.NULL).toString()) }
            if (!auth) { pool.execute { give() }; return }
            runOnUiThread { authThen(reason, { pool.execute { give() } }, { m -> cb(id, JSONObject().put("error", "لم يتم التحقق: $m").toString()) }) }
        }

        @JavascriptInterface
        fun openFile(name: String, mime: String, b64: String) {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            runOnUiThread { openWithApp(name, mime, bytes) }
        }

        @JavascriptInterface
        fun openBrowser(url: String) { runOnUiThread { this@MainActivity.openBrowser(url) } }

        @JavascriptInterface
        fun bgConfig(json: String) {
            try {
                BgWorker.configure(this@MainActivity, json)
                if (Build.VERSION.SDK_INT >= 33 && !notifAsked && ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    notifAsked = true; runOnUiThread { askNotif.launch(Manifest.permission.POST_NOTIFICATIONS) }
                }
            } catch (_: Throwable) {}
        }

        @JavascriptInterface
        fun setAuth(url: String, token: String) { try { OpWorker.setAuth(this@MainActivity, url, token) } catch (_: Throwable) {} }

        @JavascriptInterface
        fun opEnqueue(opsJson: String) {
            try {
                OpWorker.enqueue(this@MainActivity, opsJson)
                if (Build.VERSION.SDK_INT >= 33 && !notifAsked && ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    notifAsked = true; runOnUiThread { askNotif.launch(Manifest.permission.POST_NOTIFICATIONS) }
                }
            } catch (_: Throwable) {}
        }

        @JavascriptInterface
        fun opList(): String = try { OpWorker.list(this@MainActivity) } catch (_: Throwable) { "[]" }

        @JavascriptInterface
        fun opClear(id: String) { try { OpWorker.clear(this@MainActivity, id) } catch (_: Throwable) {} }

        @JavascriptInterface
        fun opFlush() { try { OpWorker.flushNow(this@MainActivity) } catch (_: Throwable) {} }

        @JavascriptInterface
        fun smsQueue(batch: String, items: String) { SmsService.queue(this@MainActivity, batch, items) }

        @JavascriptInterface
        fun smsStatus(batch: String): String = SmsService.status(this@MainActivity, batch)

        @JavascriptInterface
        fun smsStop(batch: String) { SmsService.stop(this@MainActivity, batch) }

        @JavascriptInterface
        fun openBattery() {
            runOnUiThread {
                try { startActivity(Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))) }
                catch (_: Throwable) { try { startActivity(Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } catch (_: Throwable) {} }
            }
        }

        @JavascriptInterface
        fun batteryFree(): Boolean = try { (getSystemService(android.os.PowerManager::class.java)).isIgnoringBatteryOptimizations(packageName) } catch (_: Throwable) { true }

        @JavascriptInterface
        fun netType(): String {
            return try {
                val cm = getSystemService(android.net.ConnectivityManager::class.java)
                val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return "none"
                when {
                    caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET) -> "wifi"
                    caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR) -> "cell"
                    else -> "other"
                }
            } catch (_: Throwable) { "none" }
        }

        @JavascriptInterface
        fun openAppSettings() {
            runOnUiThread {
                try { startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) } catch (_: Throwable) {}
            }
        }

        @JavascriptInterface
        fun bgDisable() { try { BgWorker.disable(this@MainActivity) } catch (_: Throwable) {} }

        @JavascriptInterface
        fun scheduleReminder(id: String, at: String, title: String, text: String) {
            runOnUiThread {
                try {
                    if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                        askNotif.launch(Manifest.permission.POST_NOTIFICATIONS)
                    val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                    val i = Intent(this@MainActivity, ReminderReceiver::class.java).putExtra("title", title).putExtra("text", text)
                    val pi = PendingIntent.getBroadcast(this@MainActivity, id.hashCode(), i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.toLong(), pi)
                } catch (e: Throwable) { toast("تعذّر ضبط التنبيه: ${e.message}") }
            }
        }
    }

    private fun safeName(n: String): String =
        n.replace(Regex("[\\\\/:*?\"<>|]"), "_").ifBlank { "file" }.take(120)
}

/* جسر خفيف يُحقن في الصفحة */
private val SHIM = """
(function(){
  if (window.__mtaShim || !window.MTA) return; window.__mtaShim = true;
  function b64(blob){ return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(String(r.result).split(',')[1] || ''); }; r.onerror = rej; r.readAsDataURL(blob); }); }
  try {
    var cb = { writeText: function(t){ MTA.copy(String(t)); return Promise.resolve(); } };
    Object.defineProperty(navigator, 'clipboard', { value: cb, configurable: true });
  } catch(e){}
  var oc = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function(){
    var href = this.href || '', name = this.getAttribute('download');
    if (name !== null && /^(blob|data):/.test(href)){
      fetch(href).then(function(r){ return r.blob(); }).then(function(bl){ return b64(bl).then(function(d){ MTA.saveFile(name || 'file', bl.type || '', d); }); })
        .catch(function(e){ alert('تعذّر الحفظ: ' + e); });
      return;
    }
    return oc.apply(this, arguments);
  };
  navigator.canShare = function(d){ return !!(d && d.files && d.files.length); };
  navigator.share = function(d){
    if (!d || !d.files || !d.files.length) return Promise.reject(new Error('no files'));
    var f = d.files[0];
    return b64(f).then(function(x){ MTA.shareFile(f.name || 'file', f.type || '', x, d.title || f.name || ''); });
  };
})();
""".trimIndent()

/* زر الرجوع: يغلق النوافذ المفتوحة والمعاينة، ثم يرجع داخل التطبيق، وإلا يخرج */
private val BACK_JS = """
(function(){
  try {
    var pv = document.getElementById('pv');
    if (pv && pv.classList.contains('show')){ document.getElementById('pvClose').click(); return 'h'; }
    var ovs = document.querySelectorAll('body > .busy.show:not(#busy)');
    if (ovs.length){ ovs[ovs.length-1].remove(); return 'h'; }
    var b = document.getElementById('busy');
    if (b && b.classList.contains('show')) return 'h';
    var e = new Event('backbutton', { cancelable: true });
    document.dispatchEvent(e);
    return e.defaultPrevented ? 'h' : 'x';
  } catch(err){ return 'x'; }
})()
""".trimIndent()
