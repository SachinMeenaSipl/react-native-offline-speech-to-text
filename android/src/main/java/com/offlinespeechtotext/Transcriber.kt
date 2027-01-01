package com.offlinespeechtotext

import com.callmemo.asr.NativeAsr

import java.io.Closeable
import java.io.File

/** Times are seconds from the start of the recording, as the engine gives them. They are never guessed. */
data class Word(val text: String, val start: Float, val end: Float, val joined: Boolean)

data class Line(val text: String, val start: Float, val end: Float)

/**
 * One loaded language pack. Create it and use it on ONE background thread:
 * that thread is moved to the phone's fast cores, and the engine isn't thread-safe.
 */
class Transcriber(asr: File, vad: File, paragraphs: File) : Closeable {
    private var engine = NativeAsr.load(asr.path, vad.path, paragraphs.path)
    val languages: List<String>
    val threads: Int

    init {
        val (langs, n) = NativeAsr.info(engine)!!.split(';')
        languages = langs.split(',')
        threads = n.toInt()
    }

    /** Feed audio in pieces, 16 kHz mono; finished lines come back as soon as they are ready. */
    inner class Job(language: String) : Closeable {
        private var job = NativeAsr.open(engine, language)
        val position: Float get() = NativeAsr.position(job)

        fun push(pcm: FloatArray, count: Int = pcm.size): List<Line> {
            NativeAsr.push(job, pcm, count)
            return drain()
        }

        fun finish(): List<Line> {
            NativeAsr.finish(job)
            return drain()
        }

        private fun drain(): List<Line> {
            val out = ArrayList<Line>()
            while (true) out += toLines(decode(NativeAsr.next(job) ?: return out))
        }

        override fun close() {
            NativeAsr.closeJob(job)
            job = 0
        }
    }

    override fun close() {
        NativeAsr.close(engine)
        engine = 0
    }

    companion object {
        internal fun decode(s: String): List<Word> = s.split('\u001e').filter { it.isNotEmpty() }.map {
            val f = it.split('\u001f', limit = 4)
            Word(f[3], f[0].toFloat(), f[1].toFloat(), f[2] == "1")
        }

        /** Lines that are easy to read and tap: a new one after a sentence, a pause or a paragraph; long sentences are divided. */
        internal fun toLines(words: List<Word>): List<Line> {
            val lines = ArrayList<Line>()
            var part = ArrayList<Word>()
            fun cut() {
                divide(part, lines)
                part = ArrayList()
            }
            for (w in words) {
                if (w.text.isBlank()) { cut(); continue }
                if (part.isNotEmpty() && w.start - part.last().end > 1.2f) cut()
                part.add(w)
                if (w.text.last() in ".?!।") cut()
            }
            cut()
            return lines
        }

        private fun divide(words: List<Word>, to: MutableList<Line>) {
            if (words.isEmpty()) return
            val length = words.sumOf { it.text.length + 1 }
            if (length > LONG && words.size > 1) {
                // near the middle, better after a comma than inside a phrase
                var seen = 0
                var best = 1
                var bestCost = Int.MAX_VALUE
                for (i in 0 until words.size - 1) {
                    seen += words[i].text.length + 1
                    val cost = Math.abs(2 * seen - length) + (if (words[i].text.last() in ",;:") 0 else LONG / 2) + (if (words[i + 1].joined) LONG else 0)
                    if (cost < bestCost) { bestCost = cost; best = i + 1 }
                }
                divide(words.subList(0, best), to)
                divide(words.subList(best, words.size), to)
                return
            }
            val text = StringBuilder()
            for (w in words) {
                if (text.isNotEmpty() && !w.joined) text.append(' ')
                text.append(w.text)
            }
            to += Line(text.toString(), words.first().start, words.last().end)
        }

        private const val LONG = 130
    }
}
