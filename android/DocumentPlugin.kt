package dev.bee.mdeditor

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.activity.result.ActivityResult
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@InvokeArg
class SaveArgs {
  lateinit var name: String
}

@InvokeArg
class PathArgs {
  lateinit var path: String
}

@InvokeArg
class DescriptorArgs {
  lateinit var path: String
  lateinit var mode: String
}

private const val READ_WRITE =
  Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION

/**
 * 파일 고르기와 열기.
 *
 * Tauri의 dialog 플러그인은 ACTION_GET_CONTENT로 파일을 고르는데, 이것으로 받은 파일은
 * 읽기만 되는 경우가 많아 고친 글을 저장할 수 없다. 그래서 쓰기 권한까지 주는
 * ACTION_OPEN_DOCUMENT를 직접 쓴다. 고른 파일만 열 수 있고 저장소 권한은 필요 없다.
 *
 * 파일 주소(content://...)에는 이름이 없어서, 주소 끝에 #이름을 붙여 넘긴다. paths.ts의 fileName이 읽는다.
 */
@TauriPlugin
class DocumentPlugin(private val activity: Activity) : Plugin(activity) {
  // 폰이 .md의 종류를 모르는 경우가 많아 모든 파일을 보여준다. 글이 아닌 파일은 열 때 거부한다.
  @Command
  fun pickOpen(invoke: Invoke) = pick(invoke, Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"))

  @Command
  fun pickSave(invoke: Invoke) {
    val name = invoke.parseArgs(SaveArgs::class.java).name
    // 폰이 아는 종류와 확장자가 다르면 "글.md.txt"처럼 확장자가 덧붙는다. 그래서 폰에게 종류를 물어 그대로 쓴다.
    val type = MimeTypeMap.getSingleton()
      .getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase())
    pick(
      invoke,
      Intent(Intent.ACTION_CREATE_DOCUMENT)
        .setType(type ?: "application/octet-stream")
        .putExtra(Intent.EXTRA_TITLE, name)
    )
  }

  private fun pick(invoke: Invoke, intent: Intent) {
    intent.addCategory(Intent.CATEGORY_OPENABLE)
    try {
      startActivityForResult(invoke, intent, "picked")
    } catch (e: ActivityNotFoundException) {
      invoke.reject("파일을 고르는 앱이 없습니다.")
    }
  }

  @ActivityCallback
  fun picked(invoke: Invoke, result: ActivityResult) {
    val uri = result.data?.data
    if (result.resultCode != Activity.RESULT_OK || uri == null) {
      invoke.resolve(JSObject()) // 취소
      return
    }
    // 앱이 꺼졌다 켜져도, 임시 보관한 글을 원래 파일에 저장할 수 있게 권한을 기억한다.
    val granted = result.data!!.flags and READ_WRITE
    try {
      activity.contentResolver.takePersistableUriPermission(uri, granted)
    } catch (e: SecurityException) {
      // 기억할 수 없는 파일도 지금은 쓸 수 있다.
    }
    resolveNamed(invoke, uri)
  }

  /** 다른 앱이 넘겨준 주소에 이름을 붙인다. */
  @Command
  fun nameOf(invoke: Invoke) =
    resolveNamed(invoke, Uri.parse(invoke.parseArgs(PathArgs::class.java).path))

  @Command
  fun openDescriptor(invoke: Invoke) {
    val args = invoke.parseArgs(DescriptorArgs::class.java)
    val uri = Uri.parse(args.path).buildUpon().fragment(null).build()
    inBackground(invoke) {
      val descriptor = activity.contentResolver.openFileDescriptor(uri, args.mode)
        ?: throw IllegalStateException("파일을 준 앱이 응답하지 않습니다.")
      JSObject().put("fd", descriptor.detachFd())
    }
  }

  private fun resolveNamed(invoke: Invoke, uri: Uri) = inBackground(invoke) {
    val named = uri.buildUpon().fragment(displayName(uri)).build()
    JSObject().put("path", named.toString())
  }

  private fun displayName(uri: Uri): String {
    val name = try {
      activity.contentResolver
        .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
        ?.use { if (it.moveToFirst()) it.getString(0) else null }
    } catch (e: Exception) {
      null // 이름을 몰라도 파일은 열 수 있다.
    }
    return name ?: uri.lastPathSegment?.substringAfterLast('/') ?: "문서"
  }

  /** 클라우드에 있는 파일은 내려받느라 오래 걸릴 수 있어서, 화면이 멈추지 않게 따로 실행한다. */
  private fun inBackground(invoke: Invoke, work: () -> JSObject) {
    Thread {
      try {
        invoke.resolve(work())
      } catch (e: Exception) {
        invoke.reject(e.message ?: e.toString())
      }
    }.start()
  }
}
