package com.offlinespeechtotext

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.net.Uri
import android.os.SystemClock
import com.callmemo.asr.NativeAsr
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs

/**
 * Speech to text on one background thread of its own, one job at a time. The loaded model stays in memory for
 * the next job until [release] or until a language from another pack is needed (two would need ~200 MB).
 * Callbacks come on that background thread.
 */
class Speech(context: Context) {
    interface Listener {
        /** A finished line, as soon as the engine is sure of it. */
        fun onLine(line: Line) {}
        /** 0..1 through a file, or negative when its length isn't known. */
        fun onProgress(part: Float) {}
        /** Loudness of the microphone, 0..1, about ten times a second. */
        fun onLevel(level: Float) {}
    }

    class Result(
        val lines: List<Line>,
        val language: String,
        val audioSeconds: Float,
        val processingSeconds: Float,
        val loadingSeconds: Float,
        val threads: Int,
    )

    /** [language] is null when there was no speech to judge. */
    class Detection(val language: String?, val confidence: Float)

    class Cancelled : Exception("Cancelled")
    class Busy : IllegalStateException("Another transcription is running. Call cancel() first.")
    class NoSpeech : IOException("No speech was found to tell the language. Pass a language instead of \"auto\".")

    private val context = context.applicationContext
    private val thread = Executors.newSingleThreadExecutor { Thread(it, "offline-speech-to-text") }
    private var loaded: Pair<Pack, Transcriber>? = null
    private val busy = AtomicBoolean(false)
    @Volatile private var current = 0
    @Volatile private var listening = false

    /** Unpacks (first time only) and loads a language, so the first job starts at once. */
    fun prepare(language: String, done: (Throwable?) -> Unit) = thread.execute {
        done(guard { engine(language); Unit }.second)
    }

    /** Which of [candidates] (default: every language in this build) is spoken in the file's first minute. */
    fun detect(uri: Uri, candidates: List<String>?, done: (Detection?, Throwable?) -> Unit) {
        if (!busy.compareAndSet(false, true)) return done(null, Busy())
        val id = ++current
        thread.execute {
            val (result, error) = guard { detectNow(uri, candidates, id) }
            busy.set(false)
            done(result, error)
        }
    }

    /**
     * Any audio file the phone can play: file://, content:// or a plain path. [language] "auto" tells the
     * language first from the first minute, among the languages of this build.
     */
    fun transcribe(uri: Uri, language: String, listener: Listener, done: (Result?, Throwable?) -> Unit) {
        if (!busy.compareAndSet(false, true)) return done(null, Busy())
        val id = ++current
        thread.execute {
            val (result, error) = guard {
                val t0 = SystemClock.elapsedRealtime()
                val code = if (language.equals("auto", ignoreCase = true)) {
                    detectNow(uri, null, id).language ?: throw NoSpeech()
                } else language
                val engine = engine(code)
                val t1 = SystemClock.elapsedRealtime()
                val lines = ArrayList<Line>()
                var samples = 0L
                var told = 0L
                engine.Job(code).use { job ->
                    AudioDecoder.decode(context, uri) { pcm, length ->
                        samples += pcm.size
                        for (l in job.push(pcm)) { lines += l; listener.onLine(l) }
                        val now = SystemClock.elapsedRealtime()
                        if (now - told > 200) {
                            told = now
                            listener.onProgress(if (length > 0) (samples / RATE.toFloat() / length).coerceAtMost(1f) else -1f)
                        }
                        id == current
                    }
                    if (id != current) throw Cancelled()
                    for (l in job.finish()) { lines += l; listener.onLine(l) }
                }
                listener.onProgress(1f)
                Result(lines, code, samples / RATE.toFloat(), (SystemClock.elapsedRealtime() - t1) / 1000f, (t1 - t0) / 1000f, engine.threads)
            }
            busy.set(false)
            done(result, error)
        }
    }

    /**
     * Listens to the microphone and writes text while the person speaks, until [stopListening] or [cancel].
     * The app must hold RECORD_AUDIO. [started] is called once the microphone is on (or with why it isn't);
     * [done] when listening ends, with every line.
     */
    @SuppressLint("MissingPermission") // checked by the caller; a SecurityException is reported through started()
    fun listen(language: String, listener: Listener, started: (Throwable?) -> Unit, done: (Result?, Throwable?) -> Unit) {
        if (language.equals("auto", ignoreCase = true)) {
            return started(IllegalArgumentException("\"auto\" works for files only. Pass the language to listen in."))
        }
        if (!busy.compareAndSet(false, true)) return started(Busy())
        val id = ++current
        listening = true
        thread.execute {
            var on = false
            val (result, error) = guard {
                val t0 = SystemClock.elapsedRealtime()
                val engine = engine(language)
                val t1 = SystemClock.elapsedRealtime()
                if (id != current) throw Cancelled()
                val size = maxOf(AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), RATE * 2)
                val rec = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size)
                val lines = ArrayList<Line>()
                var samples = 0L
                try {
                    if (rec.state != AudioRecord.STATE_INITIALIZED) throw IOException("The microphone can't be used now")
                    rec.startRecording()
                    if (rec.recordingState != AudioRecord.RECORDSTATE_RECORDING) throw IOException("The microphone is in use by another app")
                    on = true
                    started(null)
                    engine.Job(language).use { job ->
                        val buf = ShortArray(RATE / 10)
                        while (listening && id == current) {
                            val n = rec.read(buf, 0, buf.size)
                            if (n < 0) throw IOException("The microphone stopped (error $n)")
                            if (n == 0) continue
                            var peak = 0f
                            val pcm = FloatArray(n) { val v = buf[it] / 32768f; peak = maxOf(peak, abs(v)); v }
                            samples += n
                            listener.onLevel(peak)
                            for (l in job.push(pcm, n)) { lines += l; listener.onLine(l) }
                        }
                        if (id != current) throw Cancelled()
                        for (l in job.finish()) { lines += l; listener.onLine(l) }
                    }
                } finally {
                    if (on) try { rec.stop() } catch (e: IllegalStateException) {}
                    rec.release()
                }
                Result(lines, language, samples / RATE.toFloat(), (SystemClock.elapsedRealtime() - t1) / 1000f, (t1 - t0) / 1000f, engine.threads)
            }
            listening = false
            busy.set(false)
            if (!on) started(error ?: Cancelled())
            done(result, error)
        }
    }

    /** Ends listening normally: the last words are finished and [listen]'s done gets every line. */
    fun stopListening() { listening = false }

    /** Stops the running job; its done gets [Cancelled]. */
    fun cancel() { current++; listening = false }

    val isBusy: Boolean get() = busy.get()

    /** Frees the loaded model (about 100 MB). It loads again when needed. */
    fun release(done: () -> Unit) {
        cancel()
        thread.execute {
            loaded?.second?.close()
            loaded = null
            done()
        }
    }

    /** On the engine thread. Reads up to a minute of sound, the most the detector listens to. */
    private fun detectNow(uri: Uri, candidates: List<String>?, id: Int): Detection {
        val list = (candidates?.takeIf { it.isNotEmpty() } ?: Models.languages(context))
        if (list.isEmpty()) throw IOException("This app has no speech models. Set speechToTextLanguages.")
        val pcm = FloatArray(RATE * 60)
        var n = 0
        AudioDecoder.decode(context, uri) { piece, _ ->
            val take = minOf(piece.size, pcm.size - n)
            System.arraycopy(piece, 0, pcm, n, take)
            n += take
            n < pcm.size && id == current
        }
        if (id != current) throw Cancelled()
        val r = NativeAsr.detect(Models.file(context, Models.DETECTOR).path, Models.file(context, Models.VAD).path, pcm, n, list.joinToString(","))
        if (r.isNullOrEmpty()) return Detection(null, 0f)
        val (code, p) = r.split(';')
        return Detection(code, p.toFloat())
    }

    private fun engine(language: String): Transcriber {
        val pack = Models.packFor(context, language, loaded?.first)
        loaded?.let { (p, e) ->
            if (p == pack) return e
            e.close()
            loaded = null
        }
        val e = Transcriber(Models.file(context, pack.file), Models.file(context, Models.VAD), Models.file(context, Models.PARAGRAPHS))
        loaded = pack to e
        return e
    }

    /** Errors become values: one failed job must never take the app down. */
    private inline fun <T> guard(f: () -> T): Pair<T?, Throwable?> = try {
        f() to null
    } catch (e: Exception) {
        null to e
    } catch (e: OutOfMemoryError) {
        null to e
    } catch (e: LinkageError) { // no engine for this phone's processor
        null to e
    }

    companion object {
        const val RATE = 16_000

        /** False on phones this engine isn't built for (64-bit ARM, Android 8+), so the app can hide the feature. */
        val isSupported: Boolean by lazy {
            if (android.os.Build.VERSION.SDK_INT < 26) return@lazy false
            try {
                System.loadLibrary("callmemo_asr")
                true
            } catch (e: LinkageError) {
                false
            }
        }
    }
}
