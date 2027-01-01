package com.offlinespeechtotext

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.io.IOException
import java.nio.ByteOrder

class UnreadableAudio(cause: Throwable? = null) : IOException("This audio can't be read", cause)

/** Any audio file the phone can play, as 16 kHz mono pieces. Only a second or so is in memory at a time. */
object AudioDecoder {
    /** [onPiece] gets sound and the file's length in seconds (0 if unknown); it returns false to stop. */
    fun decode(context: Context, uri: Uri, onPiece: (FloatArray, Float) -> Boolean) {
        val ex = MediaExtractor()
        var codec: MediaCodec? = null
        try {
            ex.setDataSource(context, uri, null)
            val track = (0 until ex.trackCount).firstOrNull {
                ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: throw UnreadableAudio()
            ex.selectTrack(track)
            val format = ex.getTrackFormat(track)
            val length = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) / 1e6f else 0f
            codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
            codec.configure(format, null, null, 0)
            codec.start()
            run(ex, codec, format) { onPiece(it, length) }
        } catch (e: UnreadableAudio) {
            throw e
        } catch (e: IOException) {
            throw UnreadableAudio(e)
        } catch (e: IllegalArgumentException) {
            throw UnreadableAudio(e)
        } catch (e: IllegalStateException) { // MediaCodec.CodecException, too
            throw UnreadableAudio(e)
        } finally {
            codec?.release()
            ex.release()
        }
    }

    private fun run(ex: MediaExtractor, codec: MediaCodec, input: MediaFormat, sink: (FloatArray) -> Boolean) {
        var rate = input.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        var channels = input.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        var float = false
        var resampler = Resampler(rate)
        val info = MediaCodec.BufferInfo()
        var fed = false
        while (true) {
            if (!fed) {
                val i = codec.dequeueInputBuffer(10_000)
                if (i >= 0) {
                    val n = ex.readSampleData(codec.getInputBuffer(i)!!, 0)
                    if (n < 0) {
                        codec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                        fed = true
                    } else {
                        codec.queueInputBuffer(i, 0, n, ex.sampleTime, 0)
                        ex.advance()
                    }
                }
            }
            val o = codec.dequeueOutputBuffer(info, 10_000)
            if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                val f = codec.outputFormat // the real one: some files say 22 kHz mono and hold 44 kHz stereo
                val r = f.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                channels = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                float = f.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
                    f.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
                if (r != rate) { rate = r; resampler = Resampler(rate) }
            } else if (o >= 0) {
                val b = codec.getOutputBuffer(o)!!.order(ByteOrder.nativeOrder())
                b.position(info.offset)
                b.limit(info.offset + info.size)
                val mono: FloatArray
                if (float) {
                    val s = b.asFloatBuffer()
                    mono = FloatArray(s.remaining() / channels) { var v = 0f; for (c in 0 until channels) v += s.get(); v / channels }
                } else {
                    val s = b.asShortBuffer()
                    mono = FloatArray(s.remaining() / channels) { var v = 0f; for (c in 0 until channels) v += s.get(); v / channels / 32768f }
                }
                codec.releaseOutputBuffer(o, false)
                if (mono.isNotEmpty() && !sink(resampler.push(mono))) return
                if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) {
                    sink(resampler.finish())
                    return
                }
            }
        }
    }
}
