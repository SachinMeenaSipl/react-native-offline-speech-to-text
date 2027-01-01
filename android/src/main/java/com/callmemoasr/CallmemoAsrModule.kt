package com.callmemoasr

import com.facebook.react.bridge.ReactApplicationContext

class CallmemoAsrModule(reactContext: ReactApplicationContext) :
  NativeCallmemoAsrSpec(reactContext) {

  override fun multiply(a: Double, b: Double): Double {
    return a * b
  }

  companion object {
    const val NAME = NativeCallmemoAsrSpec.NAME
  }
}
