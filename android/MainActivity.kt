package dev.bee.mdeditor

import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import android.view.View
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

// 이 폴더의 파일은 scripts/android-setup.mjs가 Android 프로젝트로 복사한다.
class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // 앱 화면은 상태 표시줄, 내비게이션 바, 키보드 밑까지 깔린다.
    // 가려지는 만큼 화면을 줄여야 메뉴를 누를 수 있고, 쓰는 줄이 키보드에 가리지 않는다.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val covered = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(covered.left, covered.top, covered.right, covered.bottom)
      WindowInsetsCompat.CONSUMED
    }
    paintBars()
  }

  // 다크 모드를 바꿔도 화면을 새로 만들지 않으므로, 여기서 다시 칠한다.
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    enableEdgeToEdge()
    paintBars()
  }

  /** 상태 표시줄 뒤의 색. App.css의 --surface와 같게 둔다. */
  private fun paintBars() {
    val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
    val dark = night == Configuration.UI_MODE_NIGHT_YES
    findViewById<View>(android.R.id.content)
      .setBackgroundColor(Color.parseColor(if (dark) "#252526" else "#f3f3f3"))
  }
}
