package android.print

import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor

/* مساعد داخل حزمة android.print للوصول إلى الـcallbacks ذات المُنشئ المحميّ،
   فيولّد PDF متجهياً من PrintDocumentAdapter دون نافذة الطباعة. */
object PdfPrinter {
    fun write(
        adapter: PrintDocumentAdapter,
        attrs: PrintAttributes,
        pfd: ParcelFileDescriptor,
        onDone: (Boolean, String?) -> Unit
    ) {
        adapter.onLayout(null, attrs, CancellationSignal(), object : PrintDocumentAdapter.LayoutResultCallback() {
            override fun onLayoutFinished(info: PrintDocumentInfo?, changed: Boolean) {
                adapter.onWrite(arrayOf(PageRange.ALL_PAGES), pfd, CancellationSignal(), object : PrintDocumentAdapter.WriteResultCallback() {
                    override fun onWriteFinished(pages: Array<out PageRange>?) { onDone(true, null) }
                    override fun onWriteFailed(error: CharSequence?) { onDone(false, error?.toString()) }
                })
            }
            override fun onLayoutFailed(error: CharSequence?) { onDone(false, error?.toString()) }
        }, Bundle())
    }
}
