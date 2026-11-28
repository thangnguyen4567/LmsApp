package com.lms

import android.os.Build
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil

/**
 * Thanh điều hướng (gesture bar / 3 nút) khi app chạy edge-to-edge.
 *
 * Vì sao phải viết native: `StatusBar` của React Native chỉ lo thanh trạng thái, không có API
 * cho thanh điều hướng. Mà edge-to-edge (bật trong gradle.properties, và Android 15+ với
 * targetSdk >= 35 thì bị ép) làm thanh điều hướng trong suốt: app tự tô nền phía dưới nó
 * (dải `insets.bottom`, màu theo site — xem HomeView), còn icon sáng/tối thì phải chỉnh ở đây.
 *
 * `isNavigationBarContrastEnforced` mặc định true → Android phủ một lớp trắng ~90% (máy để chế
 * độ sáng) lên trên nền của app, thành dải xám lệch màu site. App đã tự tô nền nên tắt lớp đó.
 */
class SystemBarsModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = NAME

  /** [lightBackground] = nền dưới thanh điều hướng là màu sáng → icon / thanh vuốt màu tối. */
  @ReactMethod
  fun setNavigationBarStyle(lightBackground: Boolean) {
    val activity = reactApplicationContext.currentActivity ?: return
    UiThreadUtil.runOnUiThread {
      val window = activity.window ?: return@runOnUiThread
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        window.isNavigationBarContrastEnforced = false
      }
      WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightNavigationBars =
          lightBackground
    }
  }

  companion object {
    const val NAME = "SystemBars"
  }
}
