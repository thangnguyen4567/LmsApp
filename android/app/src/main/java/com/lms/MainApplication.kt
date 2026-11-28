package com.lms

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.microsoft.codepush.react.CodePush

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    val packages =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
          // Dò/mở app AMIS theo package name — xem AmisDetectModule.kt
          add(AmisDetectPackage())
        }
    getDefaultReactHost(
        context = applicationContext,
        packageList = packages,
        jsMainModulePath = "index",
        // OTA CodePush: đường dẫn bundle đang dùng — `assets://index.android.bundle`
        // khi chưa có update, file bundle đã tải khi đã cài update. Phải đứng SAU
        // packageList: tạo PackageList mới khởi tạo instance CodePush mà
        // getJSBundleFile() cần. Debug vẫn ưu tiên Metro khi packager đang chạy.
        jsBundleFilePath = CodePush.getJSBundleFile(),
        useDevSupport = BuildConfig.DEBUG,
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
