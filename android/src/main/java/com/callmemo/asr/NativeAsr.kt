package com.callmemo.asr

/** The Rust side (engine/src/lib.rs). Use [Transcriber] instead of calling this directly. */
internal object NativeAsr {
    init { System.loadLibrary("callmemo_asr") }

    @JvmStatic external fun load(asrPath: String, vadPath: String, paraPath: String): Long
    @JvmStatic external fun info(engine: Long): String?
    @JvmStatic external fun open(engine: Long, lang: String): Long
    @JvmStatic external fun push(job: Long, pcm: FloatArray, count: Int)
    @JvmStatic external fun finish(job: Long)
    @JvmStatic external fun next(job: Long): String?
    @JvmStatic external fun position(job: Long): Float
    @JvmStatic external fun closeJob(job: Long)
    @JvmStatic external fun close(engine: Long)
    @JvmStatic external fun detect(lidPath: String, vadPath: String, pcm: FloatArray, count: Int, candidates: String): String?
}
