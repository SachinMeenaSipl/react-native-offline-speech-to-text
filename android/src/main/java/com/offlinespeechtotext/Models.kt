package com.offlinespeechtotext

import android.content.Context
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.util.zip.GZIPInputStream

/** A speech model file and the language codes it knows, in the model's own order ("hi", "hi-Deva", "mr", ...). */
data class Pack(val file: String, val languages: List<String>) {
    /** "hi" matches "hi"; a plain "uz" or "zh" also matches its variants ("uz-Latn", "zh-Hans"). */
    fun covers(code: String): Boolean =
        languages.any { it.equals(code, ignoreCase = true) } ||
            (!code.contains('-') && !code.contains('_') && languages.any { base(it) == code.lowercase() })

    private fun base(c: String) = c.lowercase().split('-', '_')[0]
}

class UnknownLanguage(code: String, have: List<String>) :
    IllegalArgumentException("No speech model for \"$code\" in this app. It has: ${have.joinToString(", ")}. Add it to speechToTextLanguages in android/gradle.properties.")

/**
 * The models come inside the app as gzip files in assets/offline-speech-to-text, put there at build time for the
 * languages in speechToTextLanguages. Each is unpacked once into the app's private no-backup folder. Nothing is
 * downloaded. The gzip check (CRC-32) catches a damaged file; the build checked each file against TinyASR's.
 */
object Models {
    const val VAD = "silero_vad.onnx"
    const val PARAGRAPHS = "tinypar.tpar"
    const val DETECTOR = "tinylid.bin"
    private const val DIR = "offline-speech-to-text"

    @Volatile private var index: List<Pack>? = null

    /** The packs in this app's build, from languages.txt, which the build writes. */
    fun packs(context: Context): List<Pack> = index ?: synchronized(this) {
        index ?: try {
            context.assets.open("$DIR/languages.txt").bufferedReader().readLines()
                .filter { it.isNotBlank() }
                .map { line -> line.split('\t').let { Pack(it[0], it[1].split(',')) } }
        } catch (e: FileNotFoundException) {
            emptyList()
        }.also { index = it }
    }

    /** Every language code in this build, without repeats. */
    fun languages(context: Context): List<String> = packs(context).flatMap { it.languages }.distinct()

    /** The pack for a language: [loaded] when it has it (no reload), else the first that has it. */
    fun packFor(context: Context, code: String, loaded: Pack? = null): Pack {
        if (loaded != null && loaded.covers(code)) return loaded
        return packs(context).firstOrNull { it.covers(code) } ?: throw UnknownLanguage(code, languages(context))
    }

    /** Unpacks on first use. A file gets its real name only when complete and correct, so half a file is never used. */
    @Synchronized
    fun file(context: Context, name: String): File {
        val dir = File(context.noBackupFilesDir, DIR).apply { mkdirs() }
        val done = File(dir, name)
        if (done.exists()) return done
        val part = File(dir, "$name.part")
        try {
            val stream = try {
                context.assets.open("$DIR/$name.pack")
            } catch (e: FileNotFoundException) {
                throw IOException("$name is not in this app's build", e)
            }
            // GZIPInputStream checks the CRC-32 and length at the end: a damaged file throws here
            GZIPInputStream(stream, 1 shl 16).use { input -> part.outputStream().use { input.copyTo(it, 1 shl 16) } }
            if (!part.renameTo(done)) throw IOException("$name can't be saved")
        } finally {
            part.delete()
        }
        return done
    }
}
