package app.pears.android

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import java.security.MessageDigest
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddCircleOutline
import androidx.compose.material.icons.rounded.Badge
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.Book
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.CloudSync
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.OpenInBrowser
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.pears.android.ai.ExecutionSource
import app.pears.android.ai.NanoAvailability
import app.pears.android.ai.PearsHybridAiEngine
import app.pears.android.data.LearningPassportEntity
import app.pears.android.data.LocalNoteEntity
import app.pears.android.data.PearsCloudSyncRepository
import app.pears.android.data.PearsVaultDatabase
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val PEARS_WEB_BASE = "https://pears-web-100628703692.us-central1.run.app"

enum class PearsSensoryTheme(
    val labelEn: String,
    val labelJa: String,
    val bg: Color,
    val surface: Color,
    val border: Color,
    val ink: Color,
    val muted: Color
) {
    CRISP_LIGHT(
        "Light", "ライト",
        Color(0xFFFFFFFF), Color(0xFFF9FAFB), Color(0xFFE5E7EB),
        Color(0xFF111827), Color(0xFF6B7280)
    ),
    WARM_PAPER(
        "Paper", "紙色",
        Color(0xFFFAF6EE), Color(0xFFF3ECDF), Color(0xFFE2D8C5),
        Color(0xFF1F1B16), Color(0xFF6E6354)
    ),
    CALM_DARK(
        "Dark", "ダーク",
        Color(0xFF16181D), Color(0xFF1E2128), Color(0xFF2F3440),
        Color(0xFFF3F4F6), Color(0xFF9CA3AF)
    )
}

private val PASSPORT_ADJUSTMENTS = listOf(
    Triple("slides_ahead", "Share slides 24h before lecture", "講義資料・スライドの事前共有"),
    Triple("private_audio_recording", "Private audio recording in class", "講義のプライベート音声録音"),
    Triple("structured_lab_steps", "Numbered step-by-step lab sheets", "番号付きの段階的な実験手順書"),
    Triple("captions_and_transcripts", "Captions & transcripts on videos", "講義動画の字幕・テキスト提供"),
    Triple("milestone_deadlines", "Weekly milestones for large coursework", "大型課題の中間マイルストーン"),
    Triple("concise_written_instructions", "Concise bulleted task instructions", "簡潔な箇条書きでの課題指示")
)

class MainActivity : ComponentActivity() {
    private val aiEngine by lazy { PearsHybridAiEngine() }
    private val vaultDb by lazy { PearsVaultDatabase.getInstance(applicationContext) }
    private val syncRepo by lazy { PearsCloudSyncRepository(vaultDb) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                PearsAndroidApp(
                    aiEngine = aiEngine,
                    vaultDb = vaultDb,
                    syncRepo = syncRepo
                )
            }
        }
    }
}

/**
 * Custom geometric Pears brand mark (strictly monochrome vector, zero AI sparkles).
 */
@Composable
fun PearsLogoMark(size: Dp = 28.dp, darkContainer: Color = Color(0xFF111827), glyphColor: Color = Color.White) {
    Canvas(modifier = Modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        drawRoundRect(
            color = darkContainer,
            cornerRadius = CornerRadius(w * 0.24f, h * 0.24f),
            size = Size(w, h)
        )
        // Lower pear body
        drawOval(
            color = glyphColor,
            topLeft = Offset(w * 0.29f, h * 0.46f),
            size = Size(w * 0.42f, h * 0.36f)
        )
        // Upper pear neck
        drawOval(
            color = glyphColor,
            topLeft = Offset(w * 0.36f, h * 0.31f),
            size = Size(w * 0.28f, h * 0.29f)
        )
        // Stem
        drawLine(
            color = glyphColor,
            start = Offset(w * 0.50f, h * 0.20f),
            end = Offset(w * 0.50f, h * 0.32f),
            strokeWidth = w * 0.06f,
            cap = StrokeCap.Round
        )
        // Small leaf
        drawOval(
            color = glyphColor,
            topLeft = Offset(w * 0.53f, h * 0.17f),
            size = Size(w * 0.18f, h * 0.09f)
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun PearsAndroidApp(
    aiEngine: PearsHybridAiEngine,
    vaultDb: PearsVaultDatabase,
    syncRepo: PearsCloudSyncRepository
) {
    val context = LocalContext.current
    val baseDensity = LocalDensity.current
    val scope = rememberCoroutineScope()

    var sensoryTheme by remember { mutableStateOf(PearsSensoryTheme.CRISP_LIGHT) }
    var fontScaleMultiplier by remember { mutableFloatStateOf(1.0f) } // 1.0f -> 1.13f -> 1.25f -> 1.38f
    var isJa by remember { mutableStateOf(false) }
    var selectedTab by remember { mutableIntStateOf(0) } // 0=Capture, 1=Workspace, 2=Notes, 3=Passport
    var captureMode by remember { mutableIntStateOf(0) } // 0=Add Material, 1=Record Live
    var studyMode by remember { mutableIntStateOf(0) } // 0=Adapt & Study, 1=Write Doc (Provenance)

    // Calm Mobile Writing & Granular Provenance Studio State
    var docTitle by remember { mutableStateOf("") }
    var docBody by remember { mutableStateOf("") }
    var docNoAiLocked by remember { mutableStateOf(true) }
    var docActiveSec by remember { mutableIntStateOf(0) }
    var docLastEditMs by remember { mutableStateOf(0L) }
    var docTypedChars by remember { mutableIntStateOf(0) }
    var docPastedChars by remember { mutableIntStateOf(0) }
    val docCheckpoints = remember { mutableStateListOf<Pair<Int, String>>() }
    var shareProvAi by remember { mutableStateOf(true) }
    var shareProvTime by remember { mutableStateOf(true) }
    var shareProvTyping by remember { mutableStateOf(true) }
    var shareProvHistory by remember { mutableStateOf(true) }

    val pdfPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            scope.launch {
                val displayName = runCatching {
                    var name = "Lecture-Slides.pdf"
                    context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                        val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        if (cursor.moveToFirst() && idx >= 0) {
                            name = cursor.getString(idx) ?: name
                        }
                    }
                    name
                }.getOrDefault("Lecture-Slides.pdf")

                val extractedText = runCatching {
                    val mime = context.contentResolver.getType(uri).orEmpty()
                    if (mime.startsWith("text/") || displayName.endsWith(".txt") || displayName.endsWith(".md")) {
                        context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText().take(24000) } ?: ""
                    } else {
                        if (isJa) {
                            "PDF資料「$displayName」を読み込みました。下の形式チップ（箇条書き・比較表・手順解説・音声解説）を選ぶか、右上の「Web」から高精度ページOCR解析を開けます。"
                        } else {
                            "Loaded PDF \"$displayName\" for self-service adaptation. Tap any format chip below (Bullets, Table, Steps, Audio) or open Web for full page-accurate PDF OCR."
                        }
                    }
                }.getOrDefault("Loaded file: $displayName")

                val note = LocalNoteEntity(
                    id = "pdf_${System.currentTimeMillis()}",
                    title = displayName.substringBeforeLast(".").take(64),
                    sourceType = "pdf",
                    courseTag = courseTag.ifBlank { "PDF" },
                    capturedOn = "android",
                    transcriptText = extractedText,
                    lastInferenceSource = "on_device"
                )
                vaultDb.noteDao().upsert(note)
                syncRepo.pushNote(note)
                activeNote = note
                aiOutput = ""
                studyMode = 0
                selectedTab = 1
                syncToast = if (isJa) "PDFを学習スペースに読み込みました" else "PDF ready to adapt in your format"
            }
        }
    }

    var nanoStatus by remember { mutableStateOf(NanoAvailability.UNAVAILABLE) }
    var inputMaterial by remember { mutableStateOf("") }
    var courseTag by remember { mutableStateOf("COMP 204") }

    // Live Recorder State (Mobile Classroom Companion)
    var isRecording by remember { mutableStateOf(false) }
    var elapsedSec by remember { mutableIntStateOf(0) }
    var liveNotesDraft by remember { mutableStateOf("") }
    val lostTrackLog = remember { mutableStateListOf<Pair<Int, String>>() }

    // Workspace State
    val savedNotes by vaultDb.noteDao().observeAllNotes().collectAsState(initial = emptyList())
    val storedPassport by vaultDb.passportDao().observePassport().collectAsState(initial = null)
    var activeNote by remember { mutableStateOf<LocalNoteEntity?>(null) }
    var aiOutput by remember { mutableStateOf("") }
    var executionBadge by remember { mutableStateOf("Ready") }
    var busy by remember { mutableStateOf(false) }

    // Connected Auth & Sync Dialog
    var signedInEmail by remember { mutableStateOf(syncRepo.currentUserEmail()) }
    var showAuthDialog by remember { mutableStateOf(false) }
    var syncToast by remember { mutableStateOf("") }

    // Passport Draft
    var passportName by remember { mutableStateOf("") }
    var passportInst by remember { mutableStateOf("") }
    var passportCourses by remember { mutableStateOf("COMP 204, MATH 201") }
    var passportNote by remember { mutableStateOf("") }
    val selectedAdjustments = remember {
        mutableStateListOf(
            "slides_ahead",
            "private_audio_recording",
            "structured_lab_steps",
            "concise_written_instructions"
        )
    }

    LaunchedEffect(Unit) {
        nanoStatus = aiEngine.checkNanoAvailability()
        if (syncRepo.isSignedIn()) {
            syncRepo.pullCloudNotes()
            syncRepo.pullPassport()
        }
    }

    LaunchedEffect(storedPassport) {
        storedPassport?.let { p ->
            passportName = p.studentLabel
            passportInst = p.institution
            if (p.coursesCsv.isNotBlank()) passportCourses = p.coursesCsv
            passportNote = p.customNote
            val items = p.adjustmentsCsv.split(",").map { it.trim() }.filter { it.isNotEmpty() }
            if (items.isNotEmpty()) {
                selectedAdjustments.clear()
                selectedAdjustments.addAll(items)
            }
        }
    }

    LaunchedEffect(isRecording) {
        while (isRecording) {
            delay(1000)
            elapsedSec += 1
        }
    }

    LaunchedEffect(selectedTab, studyMode) {
        while (selectedTab == 1 && studyMode == 1) {
            delay(1000)
            if (docLastEditMs > 0L && System.currentTimeMillis() - docLastEditMs <= 45_000L) {
                docActiveSec += 1
            }
        }
    }

    fun buildDocShareTextWithProvenance(): String {
        val cleanTitle = docTitle.ifBlank { if (isJa) "Pears 作成ドキュメント" else "Pears Study Document" }
        val total = (docTypedChars + docPastedChars).coerceAtLeast(1)
        val typedPct = ((docTypedChars * 100) / total).coerceIn(0, 100)
        val digestInput = "$cleanTitle|$docBody|$docActiveSec|$docTypedChars|$docPastedChars|${docCheckpoints.size}|$docNoAiLocked"
        val digestHex = runCatching {
            MessageDigest.getInstance("SHA-256")
                .digest(digestInput.toByteArray())
                .joinToString("") { "%02x".format(it) }
                .take(24)
        }.getOrDefault("local")

        val provLines = mutableListOf<String>()
        if (shareProvAi) {
            provLines.add(
                if (docNoAiLocked) "• AI Policy: Verified Independent (No Generative AI · 0 AI calls)"
                else "• AI Policy: 0 Generative AI calls in studio"
            )
        }
        if (shareProvTime) {
            provLines.add("• Active Authoring Time: ${formatMmSs(docActiveSec)}")
        }
        if (shareProvTyping) {
            provLines.add("• Composition Ratio: $typedPct% typed incrementally ($docTypedChars typed / $docPastedChars pasted chars)")
        }
        if (shareProvHistory) {
            provLines.add("• Revision Checkpoints Captured: ${docCheckpoints.size.coerceAtLeast(1)}")
        }
        val receiptBlock = if (provLines.isNotEmpty()) {
            "\n\n---\nPEARS AUTHORSHIP PROVENANCE RECEIPT\n${provLines.joinToString("\n")}\nVerification Digest: sha256:$digestHex"
        } else ""
        return "$cleanTitle\n\n${docBody.trim()}$receiptBlock"
    }

    fun formatMmSs(sec: Int): String {
        val m = (sec / 60).toString().padStart(2, '0')
        val s = (sec % 60).toString().padStart(2, '0')
        return "$m:$s"
    }

    fun buildPassportShareText(): String {
        val header = if (isJa) {
            "【Pears 学習サポートパスポート（診断名非開示）】\n学生: ${passportName.ifBlank { "STEM履修学生" }}\n所属: ${passportInst.ifBlank { "大学STEM課程" }}\n科目: $passportCourses"
        } else {
            "PEARS LEARNING SUPPORT PASSPORT (Zero-Diagnosis)\nStudent: ${passportName.ifBlank { "STEM Student" }}\nInstitution: ${passportInst.ifBlank { "University STEM" }}\nCourses: $passportCourses"
        }
        val lines = PASSPORT_ADJUSTMENTS
            .filter { selectedAdjustments.contains(it.first) }
            .joinToString("\n") { "• ${if (isJa) it.third else it.second}" }
        val extra = if (passportNote.isNotBlank()) "\n\n${if (isJa) "補足" else "Note"}: $passportNote" else ""
        return "$header\n\n${if (isJa) "講義・実習で特に助かる配慮:" else "Classroom & Lab Practices That Help Me:"}\n$lines$extra\n\nSynced via Pears (Engineering Inclusion · Royal Academy of Engineering)"
    }

    val scaledDensity = remember(baseDensity, fontScaleMultiplier) {
        Density(
            density = baseDensity.density,
            fontScale = baseDensity.fontScale * fontScaleMultiplier
        )
    }

    CompositionLocalProvider(LocalDensity provides scaledDensity) {
    Scaffold(
        containerColor = sensoryTheme.bg,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = sensoryTheme.bg,
                    titleContentColor = sensoryTheme.ink
                ),
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        PearsLogoMark(size = 26.dp)
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text("pears", fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                            Text(
                                text = when {
                                    signedInEmail != null -> if (isJa) "クラウド同期中" else "Synced · Web ↔ Phone"
                                    nanoStatus == NanoAvailability.AVAILABLE -> "Gemini Nano 4 On-Device"
                                    else -> "Hybrid AI · Gemini 3.8"
                                },
                                fontSize = 10.sp,
                                color = sensoryTheme.muted
                            )
                        }
                    }
                },
                actions = {
                    TextButton(
                        onClick = {
                            fontScaleMultiplier = when {
                                fontScaleMultiplier < 1.1f -> 1.13f
                                fontScaleMultiplier < 1.2f -> 1.25f
                                fontScaleMultiplier < 1.3f -> 1.38f
                                else -> 1.0f
                            }
                        }
                    ) {
                        Text(
                            if (fontScaleMultiplier > 1.05f) "A+ ${(fontScaleMultiplier * 100).toInt()}%" else "A+",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = sensoryTheme.ink
                        )
                    }
                    TextButton(onClick = { isJa = !isJa }) {
                        Text(
                            if (isJa) "EN" else "日本語",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = sensoryTheme.ink
                        )
                    }
                    OutlinedButton(
                        onClick = {
                            val nextIdx = (sensoryTheme.ordinal + 1) % PearsSensoryTheme.entries.size
                            sensoryTheme = PearsSensoryTheme.entries[nextIdx]
                        },
                        border = BorderStroke(1.dp, sensoryTheme.border),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.padding(end = 6.dp)
                    ) {
                        Text(
                            if (isJa) sensoryTheme.labelJa else sensoryTheme.labelEn,
                            fontSize = 11.sp,
                            color = sensoryTheme.ink
                        )
                    }
                    OutlinedButton(
                        onClick = { showAuthDialog = true },
                        border = BorderStroke(1.dp, sensoryTheme.border),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.padding(end = 8.dp)
                    ) {
                        Icon(
                            if (signedInEmail != null) Icons.Rounded.CloudDone else Icons.Rounded.CloudSync,
                            contentDescription = "Sync",
                            modifier = Modifier.size(16.dp),
                            tint = if (signedInEmail != null) Color(0xFF047857) else sensoryTheme.ink
                        )
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = sensoryTheme.surface) {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Rounded.AddCircleOutline, contentDescription = null) },
                    label = { Text(if (isJa) "追加" else "Capture", fontSize = 11.sp) }
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Icon(Icons.Rounded.Dashboard, contentDescription = null) },
                    label = { Text(if (isJa) "学習" else "Study", fontSize = 11.sp) }
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = { Icon(Icons.Rounded.Book, contentDescription = null) },
                    label = { Text(if (isJa) "ノート (${savedNotes.size})" else "Notes (${savedNotes.size})", fontSize = 11.sp) }
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    icon = { Icon(Icons.Rounded.Badge, contentDescription = null) },
                    label = { Text(if (isJa) "パスポート" else "Passport", fontSize = 11.sp) }
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(sensoryTheme.bg)
                .padding(padding)
                .padding(horizontal = 16.dp, vertical = 12.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (syncToast.isNotBlank()) {
                Surface(
                    color = Color(0xFFECFDF5),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        syncToast,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        fontSize = 12.sp,
                        color = Color(0xFF047857)
                    )
                }
            }

            when (selectedTab) {
                // =================================================================
                // TAB 0: ZERO-FRICTION CAPTURE + LIVE LECTURE RECORDER
                // =================================================================
                0 -> {
                    Text(
                        if (isJa) "今日は何を学びますか？" else "What are we learning today?",
                        fontSize = 24.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = sensoryTheme.ink
                    )
                    Text(
                        if (isJa) "焦らず一歩ずつ。講義を端末内で録音するか、教材を貼り付けてWebとも同期できます。"
                        else "One calm step at a time. Capture notes or record a live lecture — synced straight to your laptop.",
                        fontSize = 13.sp,
                        color = sensoryTheme.muted,
                        lineHeight = 20.sp
                    )

                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = captureMode == 0,
                            onClick = { captureMode = 0 },
                            leadingIcon = { Icon(Icons.Rounded.Description, null, modifier = Modifier.size(16.dp)) },
                            label = { Text(if (isJa) "PDF・スライド・YouTube変換" else "Adapt PDF / Slides / YT") }
                        )
                        FilterChip(
                            selected = false,
                            onClick = {
                                studyMode = 1
                                selectedTab = 1
                            },
                            leadingIcon = { Icon(Icons.Rounded.EditNote, null, modifier = Modifier.size(16.dp)) },
                            label = { Text(if (isJa) "作成証明つきドキュメント" else "Write Doc with Provenance") }
                        )
                        FilterChip(
                            selected = captureMode == 1,
                            onClick = { captureMode = 1 },
                            leadingIcon = { Icon(Icons.Rounded.Mic, null, modifier = Modifier.size(16.dp)) },
                            label = { Text(if (isJa) "ライブ講義を録音" else "Record Live Lecture") }
                        )
                    }

                    OutlinedTextField(
                        value = courseTag,
                        onValueChange = { courseTag = it },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text(if (isJa) "科目フォルダ（例：COMP 204）" else "Course folder (e.g. COMP 204)") }
                    )

                    if (captureMode == 0) {
                        OutlinedTextField(
                            value = inputMaterial,
                            onValueChange = { inputMaterial = it },
                            modifier = Modifier.fillMaxWidth().height(150.dp),
                            placeholder = {
                                Text(
                                    if (isJa) "講義メモ、課題文、YouTubeリンクを貼り付け…"
                                    else "Paste lecture notes, assignment prompt, or YouTube URL…"
                                )
                            }
                        )
                        OutlinedButton(
                            onClick = { pdfPickerLauncher.launch(arrayOf("application/pdf", "text/plain", "text/markdown")) },
                            border = BorderStroke(1.dp, sensoryTheme.border),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Rounded.Description, null, modifier = Modifier.size(16.dp), tint = sensoryTheme.ink)
                            Spacer(Modifier.width(6.dp))
                            Text(
                                if (isJa) "PDF・スライドファイルを選択" else "Upload PDF / Lecture Slides",
                                color = sensoryTheme.ink
                            )
                        }
                        Button(
                            onClick = {
                                if (inputMaterial.isNotBlank()) {
                                    scope.launch {
                                        val note = LocalNoteEntity(
                                            id = "mob_${System.currentTimeMillis()}",
                                            title = inputMaterial.lineSequence().first().take(54),
                                            sourceType = if (inputMaterial.contains("youtu")) "youtube" else "text",
                                            courseTag = courseTag.ifBlank { "Study" },
                                            capturedOn = "android",
                                            transcriptText = inputMaterial.trim(),
                                            lastInferenceSource = "on_device"
                                        )
                                        vaultDb.noteDao().upsert(note)
                                        val synced = syncRepo.pushNote(note)
                                        activeNote = note
                                        aiOutput = ""
                                        inputMaterial = ""
                                        syncToast = if (synced) {
                                            if (isJa) "Webと同期しました" else "Synced to Pears Web"
                                        } else ""
                                        selectedTab = 1
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF111827))
                        ) {
                            Text(if (isJa) "ワークスペースで開く →" else "Open in Workspace →", color = Color.White)
                        }
                    } else {
                        // Calm Minimal Live Lecture Recorder + ADHD "I Lost Track"
                        Card(
                            colors = CardDefaults.cardColors(containerColor = sensoryTheme.surface),
                            border = BorderStroke(1.dp, sensoryTheme.border),
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(18.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(54.dp)
                                        .background(
                                            if (isRecording) Color(0xFFFEF2F2) else sensoryTheme.bg,
                                            CircleShape
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        Icons.Rounded.Mic,
                                        contentDescription = null,
                                        tint = if (isRecording) Color(0xFFDC2626) else sensoryTheme.ink
                                    )
                                }
                                Text(
                                    formatMmSs(elapsedSec),
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 26.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = sensoryTheme.ink
                                )

                                OutlinedTextField(
                                    value = liveNotesDraft,
                                    onValueChange = { liveNotesDraft = it },
                                    modifier = Modifier.fillMaxWidth().height(96.dp),
                                    placeholder = {
                                        Text(
                                            if (isJa) "講義中のキーワードやメモをここに入力…"
                                            else "Live transcript / quick lecture cues appear here…"
                                        )
                                    }
                                )

                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (!isRecording) {
                                        Button(
                                            onClick = {
                                                isRecording = true
                                                elapsedSec = 0
                                                lostTrackLog.clear()
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF111827))
                                        ) {
                                            Icon(Icons.Rounded.Mic, null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text(if (isJa) "録音開始" else "Start Recording", color = Color.White)
                                        }
                                    } else {
                                        OutlinedButton(
                                            onClick = {
                                                scope.launch {
                                                    busy = true
                                                    val recent = liveNotesDraft.takeLast(500).ifBlank {
                                                        if (isJa) "直前の講義トピックを要約してメモを残しました。"
                                                        else "Timestamp marked — lecturer moved to the next STEM concept."
                                                    }
                                                    val prompt = if (isJa) {
                                                        "学生が講義中に聞き逃しました。直前の内容を穏やかな日本語で1〜2文（60文字以内）に要約してください：\n$recent"
                                                    } else {
                                                        "A student lost track in a STEM lecture. Recap in 2 ultra-short calm sentences (under 24 words):\n$recent"
                                                    }
                                                    val res = runCatching {
                                                        aiEngine.generateAccessibleOutput(prompt, preferOnDevice = true).text
                                                    }.getOrDefault(recent.take(120))
                                                    lostTrackLog.add(0, elapsedSec to res)
                                                    busy = false
                                                }
                                            },
                                            border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                                            colors = ButtonDefaults.outlinedButtonColors(
                                                containerColor = Color(0xFFFFFBEB),
                                                contentColor = Color(0xFF92400E)
                                            )
                                        ) {
                                            Icon(Icons.Rounded.Bookmark, null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text(if (isJa) "聞き逃した" else "I Lost Track")
                                        }

                                        Button(
                                            onClick = {
                                                isRecording = false
                                                scope.launch {
                                                    val note = LocalNoteEntity(
                                                        id = "rec_${System.currentTimeMillis()}",
                                                        title = "${courseTag.ifBlank { "Lecture" }} — ${formatMmSs(elapsedSec)}",
                                                        sourceType = "live_recording",
                                                        courseTag = courseTag.ifBlank { "Lecture" },
                                                        capturedOn = "android",
                                                        transcriptText = liveNotesDraft.ifBlank {
                                                            "Live lecture captured on Android (${formatMmSs(elapsedSec)})."
                                                        },
                                                        lostTrackRecapsJoined = lostTrackLog.joinToString("\n") { "${it.first}|${it.second}" },
                                                        lostTrackCount = lostTrackLog.size,
                                                        durationSeconds = elapsedSec,
                                                        lastInferenceSource = "on_device"
                                                    )
                                                    vaultDb.noteDao().upsert(note)
                                                    val synced = syncRepo.pushNote(note)
                                                    activeNote = note
                                                    liveNotesDraft = ""
                                                    syncToast = if (synced) {
                                                        if (isJa) "講義と聞き逃し要約をWebへ同期しました"
                                                        else "Lecture & friction markers synced to Pears Web"
                                                    } else {
                                                        if (isJa) "端末内に保存しました" else "Saved privately on device"
                                                    }
                                                    selectedTab = 1
                                                }
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF111827))
                                        ) {
                                            Icon(Icons.Rounded.Stop, null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text(if (isJa) "保存" else "Save Note", color = Color.White)
                                        }
                                    }
                                }

                                if (lostTrackLog.isNotEmpty()) {
                                    Card(
                                        colors = CardDefaults.cardColors(containerColor = Color(0xFFFFFBEB)),
                                        border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Text(
                                                if (isJa) "直前のクイック要約" else "Quick Catch-Up (ADHD Focus Rescue)",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color(0xFF92400E)
                                            )
                                            lostTrackLog.take(2).forEach { (sec, recap) ->
                                                Text(
                                                    "${formatMmSs(sec)} · $recap",
                                                    fontSize = 12.sp,
                                                    color = Color(0xFF78350F)
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // =================================================================
                // TAB 1: MULTI-FORMAT HYBRID WORKSPACE + CALM WRITING & PROVENANCE
                // =================================================================
                1 -> {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = studyMode == 0,
                            onClick = { studyMode = 0 },
                            label = { Text(if (isJa) "教材を形式変換" else "Adapt & Study") }
                        )
                        FilterChip(
                            selected = studyMode == 1,
                            onClick = { studyMode = 1 },
                            leadingIcon = { Icon(Icons.Rounded.EditNote, null, modifier = Modifier.size(16.dp)) },
                            label = { Text(if (isJa) "ドキュメント作成・証明" else "Write Doc (Provenance)") }
                        )
                    }

                    if (studyMode == 1) {
                        val totalChars = (docTypedChars + docPastedChars).coerceAtLeast(1)
                        val typedPct = ((docTypedChars * 100) / totalChars).coerceIn(0, 100)

                        Card(
                            colors = CardDefaults.cardColors(
                                containerColor = if (docNoAiLocked) Color(0xFFECFDF5) else sensoryTheme.surface
                            ),
                            border = BorderStroke(
                                1.dp,
                                if (docNoAiLocked) Color(0xFFA7F3D0) else sensoryTheme.border
                            ),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(
                                    modifier = Modifier.weight(1f),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        if (docNoAiLocked) Icons.Rounded.Lock else Icons.Rounded.LockOpen,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp),
                                        tint = if (docNoAiLocked) Color(0xFF047857) else sensoryTheme.ink
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Column {
                                        Text(
                                            if (docNoAiLocked) {
                                                if (isJa) "独立作成ロック中（生成AIオフ）" else "Independent Mode · No Generative AI"
                                            } else {
                                                if (isJa) "通常ライティングモード" else "Standard Writing Mode"
                                            },
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = if (docNoAiLocked) Color(0xFF065F46) else sensoryTheme.ink
                                        )
                                        Text(
                                            "${formatMmSs(docActiveSec)} · $typedPct% ${if (isJa) "手入力" else "typed"} · ${docCheckpoints.size} ${if (isJa) "履歴" else "checkpoints"}",
                                            fontSize = 11.sp,
                                            fontFamily = FontFamily.Monospace,
                                            color = sensoryTheme.muted
                                        )
                                    }
                                }
                                TextButton(onClick = { docNoAiLocked = !docNoAiLocked }) {
                                    Text(
                                        if (docNoAiLocked) {
                                            if (isJa) "解除" else "Unlock"
                                        } else {
                                            if (isJa) "ロック" else "Lock No-AI"
                                        },
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = sensoryTheme.ink
                                    )
                                }
                            }
                        }

                        OutlinedTextField(
                            value = docTitle,
                            onValueChange = { docTitle = it },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text(if (isJa) "ドキュメントタイトル" else "Document Title") }
                        )

                        OutlinedTextField(
                            value = docBody,
                            onValueChange = { next ->
                                val delta = next.length - docBody.length
                                docLastEditMs = System.currentTimeMillis()
                                if (delta >= 40) {
                                    docPastedChars += delta
                                } else if (delta > 0) {
                                    docTypedChars += delta
                                }
                                docBody = next
                                if (next.isNotBlank() && (docCheckpoints.isEmpty() || kotlin.math.abs(next.length - docCheckpoints.last().second.length) >= 80)) {
                                    docCheckpoints.add(docActiveSec to next.take(1500))
                                }
                            },
                            modifier = Modifier.fillMaxWidth().height(210.dp),
                            placeholder = {
                                Text(
                                    if (isJa) "静かな画面でレポート・コード・数式メモを書き始めましょう…"
                                    else "Write your essay, lab report, or derivation calmly here…"
                                )
                            }
                        )

                        Text(
                            if (isJa) "教員に共有する作成プロセス証明項目（選択制）："
                            else "Choose granular provenance signals to attach:",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = sensoryTheme.ink
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            FilterChip(
                                selected = shareProvAi,
                                onClick = { shareProvAi = !shareProvAi },
                                label = { Text(if (isJa) "AI不使用ログ" else "AI Policy Log") }
                            )
                            FilterChip(
                                selected = shareProvTime,
                                onClick = { shareProvTime = !shareProvTime },
                                label = { Text(if (isJa) "作業時間" else "Active Time") }
                            )
                            FilterChip(
                                selected = shareProvTyping,
                                onClick = { shareProvTyping = !shareProvTyping },
                                label = { Text(if (isJa) "手入力比率" else "Typed Ratio") }
                            )
                            FilterChip(
                                selected = shareProvHistory,
                                onClick = { shareProvHistory = !shareProvHistory },
                                label = { Text(if (isJa) "履歴記録" else "Checkpoints") }
                            )
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            OutlinedButton(
                                onClick = {
                                    if (docBody.isNotBlank()) {
                                        docCheckpoints.add(docActiveSec to docBody.take(1500))
                                        syncToast = if (isJa) "作成チェックポイントを記録しました" else "Revision checkpoint saved"
                                    }
                                },
                                border = BorderStroke(1.dp, sensoryTheme.border),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(if (isJa) "履歴を記録" else "Checkpoint", color = sensoryTheme.ink, fontSize = 12.sp)
                            }
                            Button(
                                onClick = {
                                    if (docBody.isNotBlank()) {
                                        val shareText = buildDocShareTextWithProvenance()
                                        val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_SUBJECT, docTitle.ifBlank { "Pears Document + Provenance" })
                                            putExtra(Intent.EXTRA_TEXT, shareText)
                                        }
                                        context.startActivity(
                                            Intent.createChooser(
                                                sendIntent,
                                                if (isJa) "教員にドキュメントと作成証明を共有" else "Share Document & Provenance"
                                            )
                                        )
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF111827)),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1.4f)
                            ) {
                                Icon(Icons.Rounded.Share, null, modifier = Modifier.size(16.dp), tint = Color.White)
                                Spacer(Modifier.width(6.dp))
                                Text(if (isJa) "教員に証明共有" else "Share + Receipt", color = Color.White, fontSize = 12.sp)
                            }
                        }
                    } else {
                    val current = activeNote ?: savedNotes.firstOrNull()
                    if (current == null) {
                        Text(
                            if (isJa) "教材を追加するか、ノート一覧から選択してください。"
                            else "Capture material or pick a synced note from Notes Vault to begin.",
                            color = sensoryTheme.muted
                        )
                    } else {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(current.courseTag, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = sensoryTheme.muted)
                                Text(current.title, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = sensoryTheme.ink)
                            }
                            OutlinedButton(
                                onClick = {
                                    val langQuery = if (isJa) "?lang=ja" else ""
                                    val url = "$PEARS_WEB_BASE/app/workspace/${Uri.encode(current.id)}$langQuery"
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                },
                                border = BorderStroke(1.dp, sensoryTheme.border)
                            ) {
                                Icon(Icons.Rounded.OpenInBrowser, null, modifier = Modifier.size(15.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Web", fontSize = 11.sp, color = sensoryTheme.ink)
                            }
                        }

                        val understandFormats = if (isJa) {
                            listOf(
                                "箇条書き" to "やさしい日本語（専門漢字に括弧ふりがな付）で重要な要点を4点以内で簡潔にまとめてください：",
                                "手順解説" to "やさしい日本語で4〜5段階の番号付き手順と身近なたとえで説明してください：",
                                "比較表" to "やさしい日本語で3列の見やすい比較表（各セル15文字以内）に整理してください："
                            )
                        } else {
                            listOf(
                                "Bullets" to "Give 4 concise, non-verbose bullet points in plain English (max 14 words each):",
                                "Step-by-Step" to "Explain step by step in 4-5 short numbered steps with an everyday analogy:",
                                "Table" to "Create a clean 3-column comparison table (short cells <= 10 words):"
                            )
                        }

                        val stemFormats = if (isJa) {
                            listOf(
                                "タスク分解" to "5〜15分で取り組める小さなステップに分解し、最初の5分ステップを提示してください：",
                                "確認クイズ" to "スコアなしの穏やかな確認質問を3問と短いヒント・答えを作成してください：",
                                "数式・コード" to "重要な数式または短いコード例と各記号・行のわかりやすい説明を簡潔に示してください："
                            )
                        } else {
                            listOf(
                                "Tasks (5m)" to "Break into 5-15 minute micro-tasks with a First 5-Minute Starter Step:",
                                "Quick Check" to "Create 3 calm, low-stress active-recall prompts with a short hint and answer:",
                                "Equation / Code" to "Explain the key STEM equation or concise annotated code example in plain English:"
                            )
                        }

                        Text(
                            if (isJa) "1. 理解する・聴く" else "1. Understand & Listen",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = sensoryTheme.muted
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            understandFormats.forEach { (label, instruction) ->
                                FilterChip(
                                    selected = false,
                                    onClick = {
                                        scope.launch {
                                            busy = true
                                            val res = aiEngine.generateAccessibleOutput(
                                                prompt = "$instruction\n\n${current.transcriptText}",
                                                preferOnDevice = true
                                            )
                                            aiOutput = res.text
                                            executionBadge = if (res.source == ExecutionSource.ON_DEVICE_NANO) {
                                                if (isJa) "端末内 · ComprehensionAgent" else "On-Device · ComprehensionAgent"
                                            } else {
                                                "Cloud · ComprehensionAgent"
                                            }
                                            busy = false
                                        }
                                    },
                                    label = { Text(label, fontWeight = FontWeight.Medium) }
                                )
                            }

                            FilterChip(
                                selected = false,
                                onClick = {
                                    scope.launch {
                                        val spoken = aiOutput.ifBlank { current.transcriptText.take(600) }
                                        aiEngine.streamCalmAudioWalkthrough(
                                            verbatimText = spoken,
                                            languageCode = if (isJa) "ja-JP" else "en-US"
                                        )
                                    }
                                },
                                leadingIcon = { Icon(Icons.Rounded.VolumeUp, null, modifier = Modifier.size(16.dp)) },
                                label = { Text(if (isJa) "音声解説" else "Audio TTS", fontWeight = FontWeight.Medium) }
                            )
                        }

                        Text(
                            if (isJa) "2. 図解・インタラクティブ3D" else "2. Visualize & Interactive 3D",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = sensoryTheme.muted
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            FilterChip(
                                selected = false,
                                onClick = {
                                    scope.launch {
                                        syncRepo.pushNote(current)
                                        val langParam = if (isJa) "&lang=ja" else ""
                                        val url = "$PEARS_WEB_BASE/app/workspace/${Uri.encode(current.id)}?autoFormat=diagram$langParam"
                                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                    }
                                },
                                leadingIcon = { Icon(Icons.Rounded.OpenInBrowser, null, modifier = Modifier.size(16.dp)) },
                                label = { Text(if (isJa) "インタラクティブ図解" else "Interactive Diagram", fontWeight = FontWeight.Medium) }
                            )
                            FilterChip(
                                selected = false,
                                onClick = {
                                    scope.launch {
                                        syncRepo.pushNote(current)
                                        val langParam = if (isJa) "&lang=ja" else ""
                                        val url = "$PEARS_WEB_BASE/app/workspace/${Uri.encode(current.id)}?autoFormat=interactive_3d$langParam"
                                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                    }
                                },
                                leadingIcon = { Icon(Icons.Rounded.OpenInBrowser, null, modifier = Modifier.size(16.dp)) },
                                label = { Text(if (isJa) "インタラクティブ3D" else "Interactive 3D", fontWeight = FontWeight.Medium) }
                            )
                        }

                        Text(
                            if (isJa) "3. STEM演習・行動計画" else "3. STEM Tools & Action Plan",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = sensoryTheme.muted
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            stemFormats.forEach { (label, instruction) ->
                                FilterChip(
                                    selected = false,
                                    onClick = {
                                        scope.launch {
                                            busy = true
                                            val res = aiEngine.generateAccessibleOutput(
                                                prompt = "$instruction\n\n${current.transcriptText}",
                                                preferOnDevice = true
                                            )
                                            aiOutput = res.text
                                            executionBadge = if (res.source == ExecutionSource.ON_DEVICE_NANO) {
                                                if (isJa) "端末内 · StemTechnicalAgent" else "On-Device · StemTechnicalAgent"
                                            } else {
                                                "Cloud · StemTechnicalAgent"
                                            }
                                            busy = false
                                        }
                                    },
                                    label = { Text(label, fontWeight = FontWeight.Medium) }
                                )
                            }

                            FilterChip(
                                selected = false,
                                onClick = {
                                    scope.launch {
                                        busy = true
                                        val socraticPrompt = if (isJa) {
                                            "あなたは神経多様性学生・留学生向けの穏やかなソクラテス式STEMチューターです。答えをすぐ教えず、(1)この教材の重要サブスキルを4つ箇条書きで示し、(2)理解を深めるためのやさしい質問を1つだけ出し、(3)短いヒントを1行添えてください：\n\n${current.transcriptText}"
                                        } else {
                                            "You are a calm Socratic STEM tutor for neurodivergent learners. Do NOT lecture or give away full answers. (1) List 4 concise subskills from this material, (2) ask strictly ONE short guiding question to check intuition, and (3) include a 1-sentence Gentle Hint:\n\n${current.transcriptText}"
                                        }
                                        val res = aiEngine.generateAccessibleOutput(
                                            prompt = socraticPrompt,
                                            preferOnDevice = true
                                        )
                                        aiOutput = res.text
                                        executionBadge = if (res.source == ExecutionSource.ON_DEVICE_NANO) {
                                            if (isJa) "端末内 · SocraticTutorAgent" else "On-Device · SocraticTutorAgent"
                                        } else {
                                            "Cloud · SocraticTutorAgent"
                                        }
                                        busy = false
                                    }
                                },
                                label = { Text(if (isJa) "対話チューター" else "Socratic Tutor", fontWeight = FontWeight.Medium) }
                            )

                            FilterChip(
                                selected = false,
                                onClick = {
                                    scope.launch {
                                        syncRepo.pushNote(current)
                                        val langParam = if (isJa) "&lang=ja" else ""
                                        val url = "$PEARS_WEB_BASE/app/workspace/${Uri.encode(current.id)}?autoFormat=socratic_tutor$langParam"
                                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                    }
                                },
                                leadingIcon = { Icon(Icons.Rounded.OpenInBrowser, null, modifier = Modifier.size(16.dp)) },
                                label = { Text(if (isJa) "対話マップ (Web)" else "Subskill Map (Web)", fontWeight = FontWeight.Medium) }
                            )
                        }

                        if (busy) {
                            Text(
                                if (isJa) "わかりやすく整理しています…" else "Preparing a calm, concise view…",
                                fontSize = 13.sp,
                                color = sensoryTheme.muted
                            )
                        } else if (aiOutput.isNotBlank()) {
                            Card(
                                colors = CardDefaults.cardColors(containerColor = sensoryTheme.surface),
                                border = BorderStroke(1.dp, sensoryTheme.border),
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(16.dp)) {
                                    Surface(
                                        color = Color(0xFFECFDF5),
                                        shape = RoundedCornerShape(999.dp)
                                    ) {
                                        Text(
                                            executionBadge,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                            fontSize = 11.sp,
                                            color = Color(0xFF047857),
                                            fontWeight = FontWeight.Medium
                                        )
                                    }
                                    Spacer(Modifier.height(10.dp))
                                    Text(aiOutput, fontSize = 14.sp, lineHeight = 23.sp, color = sensoryTheme.ink)
                                }
                            }
                        }
                    }
                    }
                }

                // =================================================================
                // TAB 2: CONNECTED NOTES VAULT (ROOM OFFLINE + FIRESTORE SYNC)
                // =================================================================
                2 -> {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            if (isJa) "ノート一覧（Web連携）" else "Connected Notes Vault",
                            fontSize = 22.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = sensoryTheme.ink
                        )
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    if (!syncRepo.isSignedIn()) {
                                        showAuthDialog = true
                                    } else {
                                        val pulled = syncRepo.pullCloudNotes()
                                        syncToast = if (isJa) "クラウドから${pulled}件同期しました" else "Synced $pulled note(s) from Cloud"
                                    }
                                }
                            },
                            border = BorderStroke(1.dp, sensoryTheme.border)
                        ) {
                            Text(if (isJa) "同期" else "Sync", fontSize = 12.sp, color = sensoryTheme.ink)
                        }
                    }

                    if (savedNotes.isEmpty()) {
                        Text(
                            if (isJa) "まだノートがありません。講義を録音するかログインしてWebと同期してください。"
                            else "No notes stored yet. Record a lecture or sign in to pull notes from Pears Web.",
                            color = sensoryTheme.muted
                        )
                    } else {
                        savedNotes.forEach { note ->
                            Card(
                                colors = CardDefaults.cardColors(containerColor = sensoryTheme.surface),
                                border = BorderStroke(1.dp, sensoryTheme.border),
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Text(note.courseTag, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = sensoryTheme.muted)
                                            Text(
                                                if (note.capturedOn == "android") "Phone" else "Web",
                                                fontSize = 10.sp,
                                                color = Color(0xFF047857),
                                                fontWeight = FontWeight.SemiBold
                                            )
                                            if (note.lostTrackCount > 0) {
                                                Text(
                                                    "${note.lostTrackCount} recap",
                                                    fontSize = 10.sp,
                                                    color = Color(0xFFB45309),
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                            }
                                        }
                                        Text(note.title, fontWeight = FontWeight.SemiBold, color = sensoryTheme.ink)
                                        Text(note.transcriptText.take(90), fontSize = 12.sp, color = sensoryTheme.muted)
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    OutlinedButton(onClick = {
                                        activeNote = note
                                        aiOutput = ""
                                        selectedTab = 1
                                    }) {
                                        Text(if (isJa) "開く" else "Open", fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }
                }

                // =================================================================
                // TAB 3: AUTH-GATED 1-PAGE LEARNING PASSPORT + CUSTOMISE + COURSES
                // =================================================================
                else -> {
                    var editingPassport by remember { mutableStateOf(false) }

                    if (signedInEmail == null) {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = sensoryTheme.surface),
                            border = BorderStroke(1.dp, sensoryTheme.border),
                            shape = RoundedCornerShape(18.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(22.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Icon(Icons.Rounded.Badge, null, modifier = Modifier.size(34.dp), tint = sensoryTheme.ink)
                                Text(
                                    if (isJa) "ログインしてパスポートを作成・共有" else "Sign in to access your Learning Passport",
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = sensoryTheme.ink
                                )
                                Text(
                                    if (isJa) "診断名非開示の1枚カードをWebと同期し、コースの匿名質問や資料最適化に連携できます。"
                                    else "Your zero-diagnosis 1-page support card stays private to your account, syncs with Pears Web, and connects to course Q&A.",
                                    fontSize = 12.sp,
                                    color = sensoryTheme.muted,
                                    lineHeight = 18.sp
                                )
                                Button(
                                    onClick = { showAuthDialog = true },
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF111827))
                                ) {
                                    Text(if (isJa) "ログイン" else "Sign in →", color = Color.White)
                                }
                            }
                        }
                    } else {
                        // Main Hero: Clean Shareable 1-Page Passport Card
                        Card(
                            colors = CardDefaults.cardColors(containerColor = Color.White),
                            border = BorderStroke(1.dp, Color(0xFFE5E7EB)),
                            shape = RoundedCornerShape(18.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    PearsLogoMark(size = 28.dp)
                                    Spacer(Modifier.width(10.dp))
                                    Column {
                                        Text(
                                            if (isJa) "学習サポートパスポート" else "Learning Support Passport",
                                            fontWeight = FontWeight.SemiBold,
                                            fontSize = 16.sp,
                                            color = Color(0xFF111827)
                                        )
                                        Text(
                                            if (isJa) "診断名非開示 · UDL配慮カード" else "Zero-Diagnosis · Actionable STEM Preferences",
                                            fontSize = 11.sp,
                                            color = Color(0xFF6B7280)
                                        )
                                    }
                                }

                                Text(
                                    "${passportName.ifBlank { signedInEmail ?: "Student" }} · ${passportInst.ifBlank { "STEM" }} · $passportCourses",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = Color(0xFF374151)
                                )

                                PASSPORT_ADJUSTMENTS.filter { selectedAdjustments.contains(it.first) }.forEach { (_, enL, jaL) ->
                                    Text(
                                        "• ${if (isJa) jaL else enL}",
                                        fontSize = 12.5.sp,
                                        color = Color(0xFF111827)
                                    )
                                }

                                if (passportNote.isNotBlank()) {
                                    Text(
                                        passportNote,
                                        fontSize = 11.5.sp,
                                        color = Color(0xFF4B5563)
                                    )
                                }
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            OutlinedButton(
                                onClick = { editingPassport = !editingPassport },
                                modifier = Modifier.weight(1f),
                                border = BorderStroke(1.dp, sensoryTheme.border)
                            ) {
                                Text(
                                    if (editingPassport) (if (isJa) "閉じる" else "Done") else (if (isJa) "編集" else "Customise"),
                                    color = sensoryTheme.ink,
                                    fontSize = 12.sp
                                )
                            }
                            Button(
                                onClick = {
                                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                        type = "text/plain"
                                        putExtra(
                                            Intent.EXTRA_SUBJECT,
                                            if (isJa) "Pears 学習サポートパスポート" else "Pears Learning Support Passport"
                                        )
                                        putExtra(Intent.EXTRA_TEXT, buildPassportShareText())
                                    }
                                    context.startActivity(Intent.createChooser(sendIntent, null))
                                },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF111827))
                            ) {
                                Icon(Icons.Rounded.Share, null, modifier = Modifier.size(15.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (isJa) "教員へ共有" else "Share Card", color = Color.White, fontSize = 12.sp)
                            }
                        }

                        OutlinedButton(
                            onClick = {
                                val langQuery = if (isJa) "?lang=ja" else ""
                                context.startActivity(
                                    Intent(Intent.ACTION_VIEW, Uri.parse("$PEARS_WEB_BASE/app/courses$langQuery"))
                                )
                            },
                            modifier = Modifier.fillMaxWidth(),
                            border = BorderStroke(1.dp, sensoryTheme.border)
                        ) {
                            Icon(Icons.Rounded.OpenInBrowser, null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                if (isJa) "コース・匿名質問・課題提出を開く (Web)" else "Open Courses, Anonymous Q&A & Assignments",
                                color = sensoryTheme.ink,
                                fontSize = 12.sp
                            )
                        }

                        if (editingPassport) {
                            OutlinedTextField(
                                value = passportName,
                                onValueChange = { passportName = it },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text(if (isJa) "氏名またはイニシャル" else "Name or initials") }
                            )
                            OutlinedTextField(
                                value = passportInst,
                                onValueChange = { passportInst = it },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text(if (isJa) "大学・学部（例：琉球大学）" else "University / Department") }
                            )
                            OutlinedTextField(
                                value = passportCourses,
                                onValueChange = { passportCourses = it },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text(if (isJa) "履修科目（カンマ区切り）" else "Courses (comma-separated)") }
                            )
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                PASSPORT_ADJUSTMENTS.forEach { (id, enLabel, jaLabel) ->
                                    val selected = selectedAdjustments.contains(id)
                                    FilterChip(
                                        selected = selected,
                                        onClick = {
                                            if (selected) selectedAdjustments.remove(id)
                                            else selectedAdjustments.add(id)
                                        },
                                        label = { Text(if (isJa) jaLabel else enLabel, fontSize = 12.sp) }
                                    )
                                }
                            }
                            OutlinedTextField(
                                value = passportNote,
                                onValueChange = { passportNote = it },
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text(if (isJa) "教員への一言メモ（任意）" else "Optional note for lecturers") }
                            )
                            Button(
                                onClick = {
                                    scope.launch {
                                        val entity = LearningPassportEntity(
                                            id = "profile",
                                            studentLabel = passportName,
                                            institution = passportInst,
                                            coursesCsv = passportCourses,
                                            adjustmentsCsv = selectedAdjustments.joinToString(","),
                                            customNote = passportNote,
                                            updatedAtEpochMs = System.currentTimeMillis()
                                        )
                                        val synced = syncRepo.syncPassport(entity)
                                        editingPassport = false
                                        syncToast = if (synced) {
                                            if (isJa) "パスポートをWebと同期しました" else "Passport synced with Pears Web"
                                        } else {
                                            if (isJa) "端末に保存しました" else "Saved locally"
                                        }
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF111827))
                            ) {
                                Icon(Icons.Rounded.CloudSync, null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (isJa) "保存して同期" else "Save & Sync", color = Color.White)
                            }
                        }
                    }
                }
            }
        }
    }

    // Connected Firebase Auth Dialog (links Android <-> Web live!)
    if (showAuthDialog) {
        var emailDraft by remember { mutableStateOf(signedInEmail ?: "") }
        var passwordDraft by remember { mutableStateOf("") }
        var authErr by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showAuthDialog = false },
            title = {
                Text(
                    if (signedInEmail != null) {
                        if (isJa) "クラウド同期中" else "Connected to Pears Cloud"
                    } else {
                        if (isJa) "Webと同期するためログイン" else "Sign in to Sync with Pears Web"
                    }
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (signedInEmail != null) {
                        Text(
                            if (isJa) "アカウント: $signedInEmail" else "Signed in as $signedInEmail",
                            fontSize = 13.sp
                        )
                    } else {
                        OutlinedTextField(
                            value = emailDraft,
                            onValueChange = { emailDraft = it },
                            singleLine = true,
                            label = { Text("Email") }
                        )
                        OutlinedTextField(
                            value = passwordDraft,
                            onValueChange = { passwordDraft = it },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            label = { Text("Password") }
                        )
                        if (authErr.isNotBlank()) {
                            Text(authErr, color = Color(0xFFDC2626), fontSize = 12.sp)
                        }
                    }
                }
            },
            confirmButton = {
                if (signedInEmail != null) {
                    TextButton(onClick = {
                        syncRepo.signOut()
                        signedInEmail = null
                        showAuthDialog = false
                    }) {
                        Text(if (isJa) "ログアウト" else "Sign out")
                    }
                } else {
                    Button(onClick = {
                        scope.launch {
                            val res = syncRepo.signInWithEmail(emailDraft, passwordDraft)
                            res.onSuccess { mail ->
                                signedInEmail = mail
                                syncRepo.pullCloudNotes()
                                syncRepo.pullPassport()
                                showAuthDialog = false
                                syncToast = if (isJa) "Webと同期しました" else "Connected & synced with Web"
                            }.onFailure {
                                authErr = it.message ?: "Sign-in failed"
                            }
                        }
                    }) {
                        Text(if (isJa) "ログイン" else "Sign in")
                    }
                }
            },
            dismissButton = {
                TextButton(onClick = { showAuthDialog = false }) {
                    Text(if (isJa) "閉じる" else "Close")
                }
            }
        )
    }
    }
}
