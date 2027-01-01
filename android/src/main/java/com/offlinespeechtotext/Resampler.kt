package com.offlinespeechtotext

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * Any sample rate to 16 kHz, piece by piece. A plain "take every third sample" folds high sounds into speech
 * and makes recognition worse, so this filters first (windowed sinc).
 */
class Resampler(private val from: Int, private val to: Int = 16_000) {
    private val step = from.toDouble() / to
    private val cut = min(1.0, to.toDouble() / from) * 0.95
    private val half = (16 / cut).toInt() + 1
    private var buf = FloatArray(half) // silence before the start
    private var size = half
    private var pos = half.toDouble() // place of the next output sample in buf
    private val table = FloatArray(half * RES + 2) { i ->
        val x = i.toDouble() / RES
        val w = 0.5 + 0.5 * cos(PI * min(1.0, x / half))
        val s = if (i == 0) 1.0 else sin(PI * x * cut) / (PI * x * cut)
        (s * w * cut).toFloat()
    }

    fun push(x: FloatArray, count: Int = x.size): FloatArray {
        if (from == to) return x.copyOf(count)
        if (size + count > buf.size) buf = buf.copyOf(maxOf(buf.size * 2, size + count))
        System.arraycopy(x, 0, buf, size, count)
        size += count
        return run()
    }

    /** The last few milliseconds, still waiting for sound after them. */
    fun finish(): FloatArray = if (from == to) FloatArray(0) else push(FloatArray(half))

    private fun run(): FloatArray {
        val n = maxOf(0, ((size - half - pos) / step).toInt() + if (size - half > pos) 1 else 0)
        val out = FloatArray(n)
        var made = 0
        while (made < n && pos + half < size) {
            val first = (pos - half).toInt() + 1
            var sum = 0f
            for (i in first until first + 2 * half) {
                if (i < 0 || i >= size) continue
                val d = Math.abs(i - pos) * RES
                val k = d.toInt()
                if (k >= half * RES) continue
                val a = table[k]
                sum += buf[i] * (a + (table[k + 1] - a) * (d - k).toFloat())
            }
            out[made++] = sum
            pos += step
        }
        val drop = (pos - half).toInt() - 1
        if (drop > 0) {
            System.arraycopy(buf, drop, buf, 0, size - drop)
            size -= drop
            pos -= drop
        }
        return if (made == n) out else out.copyOf(made)
    }

    private companion object { const val RES = 256 }
}
