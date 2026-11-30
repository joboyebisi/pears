package app.pears.android.ai

import android.graphics.Bitmap
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.InlineDataPart
import com.google.firebase.ai.type.ResponseModality
import com.google.firebase.ai.type.SpeechConfig
import com.google.firebase.ai.type.SpeechMetadata
import com.google.firebase.ai.type.Voice
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.remoteconfig.remoteConfig
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.ImagePart
import com.google.mlkit.genai.prompt.TextPart
import com.google.mlkit.genai.prompt.generateContentRequest
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow

private const val TAG = "PearsHybridAI"

enum class NanoAvailability {
    AVAILABLE, DOWNLOADABLE, DOWNLOADING, UNAVAILABLE
}

enum class ExecutionSource {
    ON_DEVICE_NANO, CLOUD_GEMINI
}

data class HybridAiResult(
    val text: String,
    val source: ExecutionSource,
    val modelUsed: String
)

/**
 * Pears Hybrid On-Device (Gemini Nano 4 via ML Kit GenAI Prompt / AICore) +
 * Cloud Gemini (Firebase AI Logic with limited-use App Check replay protection) engine.
 * Also supports Gemini 3.8 TTS low-latency 24kHz PCM streaming via AudioTrack.
 */
class PearsHybridAiEngine {

    private val nanoClient by lazy { Generation.getClient() }
    private var nanoWarmedUp = false

    private val cloudAi by lazy {
        // Replay protection enforced via limited-use App Check tokens
        Firebase.ai(
            backend = GenerativeBackend.googleAI(),
            useLimitedUseAppCheckTokens = true
        )
    }

    private fun primaryCloudModel(): String =
        Firebase.remoteConfig.getString("ai_cloud_model_primary").ifBlank { "gemini-3.8-flash" }

    private fun ttsFastModel(): String =
        Firebase.remoteConfig.getString("ai_tts_model_fast").ifBlank { "gemini-3.8-flash-lite-tts" }

    private fun onDeviceTokenLimit(): Int =
        Firebase.remoteConfig.getLong("on_device_token_threshold").toInt().coerceIn(1000, 3800)

    /**
     * Always call checkStatus() before showing on-device UI so AICore setup errors
     * (e.g., 601-BINDING_FAILURE, 606-FEATURE_NOT_FOUND, unlocked bootloader) never crash UX.
     */
    suspend fun checkNanoAvailability(): NanoAvailability {
        return try {
            when (nanoClient.checkStatus()) {
                FeatureStatus.AVAILABLE -> {
                    if (!nanoWarmedUp) {
                        runCatching { nanoClient.warmup() }
                        nanoWarmedUp = true
                    }
                    NanoAvailability.AVAILABLE
                }
                FeatureStatus.DOWNLOADABLE -> NanoAvailability.DOWNLOADABLE
                FeatureStatus.DOWNLOADING -> NanoAvailability.DOWNLOADING
                else -> NanoAvailability.UNAVAILABLE
            }
        } catch (e: Exception) {
            Log.w(TAG, "AICore unavailable; using Cloud Gemini fallback: ${e.message}")
            NanoAvailability.UNAVAILABLE
        }
    }

    fun downloadGeminiNano(): Flow<String> = flow {
        try {
            nanoClient.download().collect { status ->
                when (status) {
                    is DownloadStatus.DownloadStarted -> emit("Starting Gemini Nano download…")
                    is DownloadStatus.DownloadProgress ->
                        emit("Downloading Gemini Nano (${status.totalBytesDownloaded / (1024 * 1024)} MB)…")
                    DownloadStatus.DownloadCompleted -> {
                        runCatching { nanoClient.warmup() }
                        nanoWarmedUp = true
                        emit("Gemini Nano ready offline!")
                    }
                    is DownloadStatus.DownloadFailed ->
                        emit("Download paused — Pears will use Cloud Gemini meanwhile.")
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "Gemini Nano download fallback: ${e.message}")
            emit("Using Cloud Gemini fallback.")
        }
    }

    /**
     * Runs concise neurodivergent study prompts on-device with Gemini Nano 4 when available
     * and within the 4,000-token context window; automatically hands long documents to Cloud Gemini.
     */
    suspend fun generateAccessibleOutput(
        prompt: String,
        images: List<Bitmap> = emptyList(),
        preferOnDevice: Boolean = true
    ): HybridAiResult {
        val nanoStatus = if (preferOnDevice) checkNanoAvailability() else NanoAvailability.UNAVAILABLE

        if (preferOnDevice && nanoStatus == NanoAvailability.AVAILABLE && images.size <= 10) {
            try {
                val request = if (images.isEmpty()) {
                    generateContentRequest(TextPart(prompt)) {
                        temperature = 0.25f
                        topK = 20
                        maxOutputTokens = 768
                    }
                } else {
                    val parts = buildList {
                        images.forEach { add(ImagePart(it)) }
                        add(TextPart(prompt))
                    }
                    generateContentRequest(*parts.toTypedArray()) {
                        temperature = 0.25f
                        topK = 20
                        maxOutputTokens = 768
                    }
                }

                // Token window guard: hand off to Cloud Gemini if approaching Nano's 4K token limit
                val tokenCount = nanoClient.countTokens(request).totalTokens
                if (tokenCount < onDeviceTokenLimit()) {
                    val nanoResp = nanoClient.generateContent(request)
                    val text = nanoResp.candidates.firstOrNull()?.text.orEmpty()
                    if (text.isNotBlank()) {
                        return HybridAiResult(
                            text = text,
                            source = ExecutionSource.ON_DEVICE_NANO,
                            modelUsed = "gemini-nano-4-on-device"
                        )
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Nano inference handed off to Cloud Gemini: ${e.message}")
            }
        }

        // Cloud Gemini fallback via Firebase AI Logic (Remote Config stable model)
        val cloudModelName = primaryCloudModel()
        val model = cloudAi.generativeModel(modelName = cloudModelName)
        val cloudContent = content {
            images.forEach { image(it) }
            text(prompt)
        }
        val response = model.generateContent(cloudContent)
        return HybridAiResult(
            text = response.text.orEmpty(),
            source = ExecutionSource.CLOUD_GEMINI,
            modelUsed = cloudModelName
        )
    }

    /**
     * Streams calm spoken study walkthroughs directly to Android AudioTrack using Gemini 3.8 TTS
     * (`gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts`), passing verbatim text and SpeechMetadata.
     * Supports both en-US and ja-JP native voices. Omits unsupported sampling parameters.
     */
    suspend fun streamCalmAudioWalkthrough(
        verbatimText: String,
        voiceName: String = Firebase.remoteConfig.getString("ai_tts_default_voice").ifBlank { "Vindemiatrix" },
        style: String = "calm, clear, unhurried study tutor",
        languageCode: String = "en-US"
    ) {
        val ttsConfig = generationConfig {
            responseModalities = listOf(ResponseModality.AUDIO)
            speechConfig = SpeechConfig(
                voice = Voice(voiceName),
                languageCode = languageCode
            )
        }

        val ttsModel = cloudAi.generativeModel(
            modelName = ttsFastModel(),
            generationConfig = ttsConfig
        )

        val prompt = content {
            text(
                text = verbatimText,
                speechMetadata = SpeechMetadata(style = style)
            )
        }

        val minBuf = AudioTrack.getMinBufferSize(
            24000,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        )
        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(24000)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()
            )
            .setBufferSizeInBytes(minBuf * 2)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()

        track.play()
        try {
            ttsModel.generateContentStream(prompt).collect { chunk ->
                val part = chunk.candidates.firstOrNull()?.content?.parts?.firstOrNull()
                if (part is InlineDataPart) {
                    val pcmChunk = part.inlineData // Headerless raw 24kHz 16-bit mono PCM (audio/l16)
                    track.write(pcmChunk, 0, pcmChunk.size)
                }
            }
        } finally {
            track.stop()
            track.release()
        }
    }
}
