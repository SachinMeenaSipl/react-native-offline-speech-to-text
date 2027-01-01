package com.offlinespeechtotext

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import java.io.File

/** The bridge to JavaScript. All the work is in [Speech]; this only turns it into promises and events. */
class OfflineSpeechToTextModule(context: ReactApplicationContext) : NativeOfflineSpeechToTextSpec(context) {
    private val speech by lazy { Speech(reactApplicationContext) }
    private val lock = Any()
    private var listening = false
    private var stopPromise: Promise? = null
    private var ended: Pair<Speech.Result?, Throwable?>? = null

    override fun getName() = NAME

    override fun isSupported(): Boolean = Speech.isSupported

    override fun languages(): WritableArray = Arguments.createArray().apply {
        if (Speech.isSupported) Models.languages(reactApplicationContext).forEach { pushString(it) }
    }

    override fun prepare(language: String, promise: Promise) {
        if (!check(language, promise)) return
        speech.prepare(language) { e -> if (e == null) promise.resolve(null) else reject(promise, e) }
    }

    override fun detectLanguage(uri: String, candidates: ReadableArray, promise: Promise) {
        if (!check(null, promise)) return
        val list = (0 until candidates.size()).mapNotNull { candidates.getString(it) }
        speech.detect(uri(uri), list) { d, e ->
            if (d == null) return@detect reject(promise, e!!)
            promise.resolve(Arguments.createMap().apply {
                if (d.language != null) putString("language", d.language) else putNull("language")
                putDouble("confidence", d.confidence.toDouble())
            })
        }
    }

    override fun transcribeFile(uri: String, language: String, promise: Promise) {
        if (!check(language, promise)) return
        speech.transcribe(uri(uri), language, events) { result, e ->
            if (result != null) promise.resolve(map(result)) else reject(promise, e!!)
        }
    }

    override fun startListening(language: String, promise: Promise) {
        if (!check(language, promise)) return
        if (reactApplicationContext.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            promise.reject("E_PERMISSION", "Microphone permission is not granted. Ask for RECORD_AUDIO first.")
            return
        }
        synchronized(lock) { ended = null }
        speech.listen(language, events, started = { e ->
            if (e == null) {
                synchronized(lock) { listening = true }
                promise.resolve(null)
            } else {
                reject(promise, e)
            }
        }, done = done@{ result, e ->
            val waiting = synchronized(lock) {
                if (!listening) return@done // never started: startListening was rejected already
                listening = false
                stopPromise.also { stopPromise = null } ?: run { ended = result to e; null }
            }
            if (waiting != null) {
                if (result != null) waiting.resolve(map(result)) else reject(waiting, e!!)
            } else {
                // stopped by itself (microphone taken away, cancel): tell the app
                emit("OfflineSpeechToText.end", Arguments.createMap().apply {
                    putString("code", e?.let(::code))
                    putString("message", e?.message)
                })
            }
        })
    }

    override fun stopListening(promise: Promise) {
        val early = synchronized(lock) {
            if (listening) {
                stopPromise?.reject("E_BUSY", "stopListening() was called again")
                stopPromise = promise
                null
            } else {
                ended.also { ended = null } ?: (null to IllegalStateException("Not listening"))
            }
        }
        if (early == null) speech.stopListening()
        else if (early.first != null) promise.resolve(map(early.first!!))
        else reject(promise, early.second!!)
    }

    override fun cancel() = speech.cancel()

    override fun release(promise: Promise) = speech.release { promise.resolve(null) }

    override fun addListener(eventName: String) {}
    override fun removeListeners(count: Double) {}

    override fun invalidate() {
        speech.release {}
        super.invalidate()
    }

    private val events = object : Speech.Listener {
        override fun onLine(line: Line) = emit("OfflineSpeechToText.line", line(line))
        override fun onProgress(part: Float) = emit("OfflineSpeechToText.progress", value(part))
        override fun onLevel(level: Float) = emit("OfflineSpeechToText.level", value(level))
    }

    private fun emit(name: String, data: WritableMap) {
        if (reactApplicationContext.hasActiveReactInstance()) reactApplicationContext.emitDeviceEvent(name, data)
    }

    /** False after rejecting: no engine on this device, or no model for the language in this build. */
    private fun check(language: String?, promise: Promise): Boolean {
        if (!Speech.isSupported) {
            promise.reject("E_UNSUPPORTED", "The speech engine isn't available on this device (it needs a 64-bit ARM phone with Android 8+).")
            return false
        }
        if (language == null || language.equals("auto", ignoreCase = true)) return true
        return try {
            Models.packFor(reactApplicationContext, language)
            true
        } catch (e: UnknownLanguage) {
            promise.reject("E_LANGUAGE", e.message, e)
            false
        }
    }

    private fun uri(s: String) = if (s.startsWith("/")) Uri.fromFile(File(s)) else Uri.parse(s)

    private fun reject(promise: Promise, e: Throwable) = promise.reject(code(e), e.message ?: e.toString(), e)

    private fun code(e: Throwable) = when (e) {
        is Speech.Cancelled -> "E_CANCELLED"
        is Speech.Busy -> "E_BUSY"
        is Speech.NoSpeech -> "E_NO_SPEECH"
        is IllegalArgumentException -> "E_LANGUAGE" // UnknownLanguage, "auto" for the microphone
        is UnreadableAudio -> "E_AUDIO"
        is SecurityException -> "E_PERMISSION"
        is OutOfMemoryError -> "E_MEMORY"
        is LinkageError -> "E_UNSUPPORTED"
        else -> "E_FAILED"
    }

    private fun line(l: Line) = Arguments.createMap().apply {
        putString("text", l.text)
        putDouble("start", l.start.toDouble())
        putDouble("end", l.end.toDouble())
    }

    private fun value(v: Float) = Arguments.createMap().apply { putDouble("value", v.toDouble()) }

    private fun map(r: Speech.Result) = Arguments.createMap().apply {
        putArray("lines", Arguments.createArray().apply { r.lines.forEach { pushMap(line(it)) } })
        putString("text", r.lines.joinToString("\n") { it.text })
        putString("language", r.language)
        putDouble("audioSeconds", r.audioSeconds.toDouble())
        putDouble("processingSeconds", r.processingSeconds.toDouble())
        putDouble("loadingSeconds", r.loadingSeconds.toDouble())
        putInt("threads", r.threads)
    }

    companion object {
        const val NAME = NativeOfflineSpeechToTextSpec.NAME
    }
}
