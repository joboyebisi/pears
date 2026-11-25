package app.pears.android

import android.app.Application
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.appCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.google.firebase.remoteconfig.remoteConfig
import com.google.firebase.remoteconfig.remoteConfigSettings

/**
 * Pears Android Application Bootstrap (November 2026)
 * Initializes Firebase App Check (Play Integrity in release, Debug provider in debug)
 * and Firebase Remote Config defaults so model names are never hardcoded.
 */
class PearsApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        FirebaseApp.initializeApp(this)

        val factory = if (BuildConfig.DEBUG) {
            DebugAppCheckProviderFactory.getInstance()
        } else {
            PlayIntegrityAppCheckProviderFactory.getInstance()
        }
        Firebase.appCheck.installAppCheckProviderFactory(factory)

        val rc = Firebase.remoteConfig
        rc.setConfigSettingsAsync(
            remoteConfigSettings {
                minimumFetchIntervalInSeconds = if (BuildConfig.DEBUG) 60L else 3600L
            }
        )
        rc.setDefaultsAsync(
            mapOf(
                "ai_cloud_model_primary" to "gemini-3.8-flash",
                "ai_cloud_model_reasoning" to "gemini-4-hydrogen",
                "ai_tts_model_fast" to "gemini-3.8-flash-lite-tts",
                "ai_tts_model_studio" to "gemini-3.8-flash-tts",
                "ai_tts_default_voice" to "Vindemiatrix",
                "on_device_token_threshold" to 3500L,
                "ai_max_output_tokens_concise" to 1024L
            )
        )
        rc.fetchAndActivate()
    }
}
