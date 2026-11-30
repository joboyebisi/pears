import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.google.gms.google-services")
    id("com.google.devtools.ksp")
}

val localProperties = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) load(file.inputStream())
}
val appCheckDebugToken =
    localProperties.getProperty("APP_CHECK_DEBUG_TOKEN") ?: System.getenv("APP_CHECK_DEBUG_TOKEN") ?: ""

android {
    namespace = "app.pears.android"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.pears.android"
        // Required minimum API level 26 for ML Kit GenAI Prompt API (Gemini Nano 4)
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        // Safe dynamic App Check debug token injection (never hardcoded in source)
        manifestPlaceholders["firebaseAppCheckDebugSecret"] = appCheckDebugToken
        if (appCheckDebugToken.isNotEmpty()) {
            testInstrumentationRunnerArguments["firebaseAppCheckDebugSecret"] = appCheckDebugToken
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    // Jetpack Compose Material 3
    implementation(platform("androidx.compose:compose-bom:2025.08.00"))
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.9.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.0")

    // Firebase BoM + AI Logic Hybrid SDK + App Check + Remote Config + Auth + Firestore
    implementation(platform("com.google.firebase:firebase-bom:34.1.0"))
    implementation("com.google.firebase:firebase-ai")
    implementation("com.google.firebase:firebase-ai-ondevice:16.0.0-beta01")
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("com.google.firebase:firebase-config")
    implementation("com.google.firebase:firebase-appcheck-playintegrity")
    debugImplementation("com.google.firebase:firebase-appcheck-debug")

    // ML Kit GenAI Prompt API for direct Gemini Nano 4 status, download, warmup & token count
    implementation("com.google.mlkit:genai-prompt:1.0.0-beta4")

    // Offline-First Local Notes Vault (Room)
    implementation("androidx.room:room-runtime:2.7.1")
    implementation("androidx.room:room-ktx:2.7.1")
    ksp("androidx.room:room-compiler:2.7.1")

    // Coroutines + Firebase Task await()
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.10.1")
}
