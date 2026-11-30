package com.aymanmofty.moodleassistant

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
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
import java.io.File
import java.io.FileOutputStream

class MainActivity : AppCompatActivity() {

    companion object {
        private const val HOST = "appassets.androidplatform.net"
        private const val START_URL = "https://$HOST/assets/index.html"
    }

    private lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private lateinit var pickFiles: ActivityResultLauncher<Intent>
    private lateinit var askWrite: ActivityResultLauncher<String>
    private var pendingSave: Triple<String, String, ByteArray>? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.parseColor("#f4f3fa")
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = true
        }

        val root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#3f3d9e"))
        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#f4f3fa"))
        root.addView(web, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)

        // الحواف: شريط الحالة ولوحة المفاتيح لا تغطيان الصفحة
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }

        pickFiles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
            val cb = fileCallback ?: return@registerForActivityResult
            fileCallback = null
            val data = res.data
            if (res.resultCode != RESULT_OK || data == null) { cb.onReceiveValue(null); return@registerForActivityResult }
            val uris = mutableListOf<Uri>()
            val clip = data.clipData
            if (clip != null) for (i in 0 until clip.itemCount) uris.add(clip.getItemAt(i).uri)
            else data.data?.let { uris.add(it) }
            cb.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
        }
        askWrite = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
            val p = pendingSave; pendingSave = null
            if (ok && p != null) saveToDownloads(p.first, p.second, p.third)
            else if (p != null) toast("لم يُسمح بالحفظ، استعمل زر المشاركة")
        }

        val loader = WebViewAssetLoader.Builder()
            .setDomain(HOST)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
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
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: ActivityNotFoundException) {}
                return true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                // احتياط للأجهزة التي لا تدعم الحقن المبكر
                view.evaluateJavascript(SHIM, null)
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val types = params.acceptTypes
                    .flatMap { it.split(",") }.map { it.trim() }.filter { it.isNotEmpty() }
                    .ifEmpty { listOf("application/pdf", "image/*") }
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
                web.evaluateJavascript(BACK_JS) { r ->
                    if (r != null && r.contains("x")) finish()
                }
            }
        })

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl(START_URL)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    private fun toast(m: String) = runOnUiThread { Toast.makeText(this, m, Toast.LENGTH_LONG).show() }

    /* ===== الحفظ في التنزيلات ===== */
    private fun saveToDownloads(name: String, mime: String, bytes: ByteArray) {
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
                    return
                }
                val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                dir.mkdirs()
                var f = File(dir, name); var i = 1
                while (f.exists()) { f = File(dir, name.replace(Regex("(\\.[^.]*)?$"), "($i)$1")); i++ }
                FileOutputStream(f).use { it.write(bytes) }
            }
            toast("حُفظ الملف في مجلد التنزيلات (Download):\n$name")
        } catch (e: Exception) {
            toast("تعذّر الحفظ: ${e.message}")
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
    }

    private fun safeName(n: String): String =
        n.replace(Regex("[\\\\/:*?\"<>|]"), "_").ifBlank { "file" }.take(120)
}

/* جسر خفيف يُحقن في الصفحة دون تعديل ملف index.html */
private val SHIM = """
(function(){
  if (window.__mtaShim || !window.MTA) return; window.__mtaShim = true;
  function b64(blob){ return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(String(r.result).split(',')[1] || ''); }; r.onerror = rej; r.readAsDataURL(blob); }); }
  // النسخ إلى الحافظة عبر أندرويد مباشرة
  try {
    var cb = { writeText: function(t){ MTA.copy(String(t)); return Promise.resolve(); } };
    Object.defineProperty(navigator, 'clipboard', { value: cb, configurable: true });
  } catch(e){}
  // حفظ الملفات المنزّلة عبر رابط مؤقت (blob)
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
  // المشاركة
  navigator.canShare = function(d){ return !!(d && d.files && d.files.length); };
  navigator.share = function(d){
    if (!d || !d.files || !d.files.length) return Promise.reject(new Error('no files'));
    var f = d.files[0];
    return b64(f).then(function(x){ MTA.shareFile(f.name || 'file', f.type || '', x, d.title || f.name || ''); });
  };
})();
""".trimIndent()

/* زر الرجوع: يغلق المعاينة أو النافذة المفتوحة، ثم يرجع داخل التطبيق، وإلا يخرج */
private val BACK_JS = """
(function(){
  try {
    var pv = document.getElementById('pv');
    if (pv && pv.classList.contains('show')){ document.getElementById('pvClose').click(); return 'h'; }
    var ov = document.querySelector('body > .busy.show:not(#busy)');
    if (ov){ ov.remove(); return 'h'; }
    var b = document.getElementById('busy');
    if (b && b.classList.contains('show')) return 'h';
    var e = new Event('backbutton', { cancelable: true });
    document.dispatchEvent(e);
    return e.defaultPrevented ? 'h' : 'x';
  } catch(err){ return 'x'; }
})()
""".trimIndent()
