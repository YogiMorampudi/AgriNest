package com.agrinest.upi

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.os.bundleOf
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.URLDecoder
import java.util.Locale

private const val UPI_REQUEST_CODE = 4089

class AgriNestUpiModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var pendingPromise: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("AgriNestUpi")

    Function("isUpiAppInstalled") { upiUrl: String, packageName: String? ->
      val pm = context.packageManager ?: return@Function false
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(upiUrl))
      if (!packageName.isNullOrBlank()) {
        intent.setPackage(packageName)
      }
      pm.resolveActivity(intent, 0) != null
    }

    AsyncFunction("startUpiIntent") { upiUrl: String, packageName: String?, chooserTitle: String?, promise: Promise ->
      if (pendingPromise != null) {
        promise.reject(
          CodedException("ERR_UPI_IN_PROGRESS", "A UPI payment request is already open.", null)
        )
        return@AsyncFunction
      }

      val pm = context.packageManager
      if (pm == null) {
        promise.reject(
          CodedException("ERR_NO_PACKAGE_MANAGER", "Android PackageManager is unavailable.", null)
        )
        return@AsyncFunction
      }

      val baseIntent = Intent(Intent.ACTION_VIEW, Uri.parse(upiUrl))
      val launchIntent: Intent = if (!packageName.isNullOrBlank()) {
        baseIntent.setPackage(packageName)
        if (pm.resolveActivity(baseIntent, 0) == null) {
          promise.reject(
            CodedException(
              "ERR_UPI_APP_NOT_FOUND",
              "The selected UPI app ($packageName) is not installed or cannot handle UPI intents.",
              null
            )
          )
          return@AsyncFunction
        }
        baseIntent
      } else {
        if (pm.resolveActivity(baseIntent, 0) == null) {
          promise.reject(
            CodedException("ERR_NO_UPI_APP", "No UPI app is installed on this device.", null)
          )
          return@AsyncFunction
        }
        val title = chooserTitle?.takeIf { it.isNotBlank() } ?: "Pay with UPI"
        Intent.createChooser(baseIntent, title)
      }

      try {
        // Launch in the same task stack via startActivityForResult (no FLAG_ACTIVITY_NEW_TASK)
        // so PhonePe, Google Pay, and Paytm accept the UPI Intent and return status/cancel results.
        pendingPromise = promise
        appContext.throwingActivity.startActivityForResult(launchIntent, UPI_REQUEST_CODE)
      } catch (e: Throwable) {
        pendingPromise = null
        promise.reject(
          CodedException("ERR_UPI_LAUNCH", e.message ?: "Unable to open UPI app.", e)
        )
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != UPI_REQUEST_CODE) {
        return@OnActivityResult
      }

      val intentData = payload.data
      val rawResponse = intentData?.getStringExtra("response") ?: intentData?.dataString ?: ""
      val parsed = parseUpiResponse(rawResponse)
      val response = bundleOf(
        "resultCode" to payload.resultCode,
        "status" to (parsed["status"] ?: ""),
        "responseCode" to (parsed["responsecode"] ?: ""),
        "txnId" to (parsed["txnid"] ?: ""),
        "txnRef" to (parsed["txnref"] ?: ""),
        "approvalRefNo" to (parsed["approvalrefno"] ?: ""),
        "rawPresent" to rawResponse.isNotBlank()
      )

      pendingPromise?.resolve(response)
      pendingPromise = null
    }
  }

  private fun parseUpiResponse(raw: String): Map<String, String> {
    if (raw.isBlank()) return emptyMap()
    val queryPart = if (raw.contains("?")) raw.substringAfter("?") else raw
    val result = mutableMapOf<String, String>()
    for (pair in queryPart.split("&")) {
      if (!pair.contains("=")) continue
      val key = pair.substringBefore("=").trim().lowercase(Locale.ROOT)
      val encodedVal = pair.substringAfter("=").trim()
      val value = try {
        URLDecoder.decode(encodedVal, "UTF-8")
      } catch (_: IllegalArgumentException) {
        encodedVal
      }
      if (key.isNotEmpty()) {
        result[key] = value
      }
    }
    return result
  }
}
