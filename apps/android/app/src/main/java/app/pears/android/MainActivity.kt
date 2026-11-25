package app.pears.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.pears.android.ai.ExecutionSource
import app.pears.android.ai.NanoAvailability
import app.pears.android.ai.PearsHybridAiEngine
import kotlinx.coroutines.launch

enum class PearsSensoryTheme(val label: String, val bg: Color, val surface: Color, val ink: Color) {
    CRISP_LIGHT("Crisp Light", Color(0xFFFFFFFF), Color(0xFFF9FAFB), Color(0xFF111827)),
    WARM_PAPER("Warm Paper", Color(0xFFFAF6EE), Color(0xFFF3ECDF), Color(0xFF1F1B16)),
    CALM_DARK("Calm Dark", Color(0xFF16181D), Color(0xFF1E2128), Color(0xFFF3F4F6))
}

data class QuickLocalNote(
    val id: String,
    val title: String,
    val content: String,
    val source: String
)

class MainActivity : ComponentActivity() {
    private val aiEngine by lazy { PearsHybridAiEngine() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                PearsAndroidApp(aiEngine = aiEngine)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun PearsAndroidApp(aiEngine: PearsHybridAiEngine) {
    val scope = rememberCoroutineScope()
    var sensoryTheme by remember { mutableStateOf(PearsSensoryTheme.CRISP_LIGHT) }
    var selectedTab by remember { mutableStateOf(0) } // 0=Capture, 1=Workspace, 2=Vault
    var nanoStatus by remember { mutableStateOf(NanoAvailability.UNAVAILABLE) }
    var inputMaterial by remember { mutableStateOf("") }
    var activeNote by remember { mutableStateOf<QuickLocalNote?>(null) }
    var aiOutput by remember { mutableStateOf("") }
    var executionBadge by remember { mutableStateOf("Ready") }
    var busy by remember { mutableStateOf(false) }
    val localNotes = remember { mutableStateListOf<QuickLocalNote>() }

    LaunchedEffect(Unit) {
        nanoStatus = aiEngine.checkNanoAvailability()
    }

    Scaffold(
        containerColor = sensoryTheme.bg,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = sensoryTheme.bg,
                    titleContentColor = sensoryTheme.ink
                ),
                title = {
                    Column {
                        Text("pears", fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
                        Text(
                            text = when (nanoStatus) {
                                NanoAvailability.AVAILABLE -> "Gemini Nano 4 Ready (On-Device)"
                                NanoAvailability.DOWNLOADABLE -> "Gemini Nano Downloadable · Cloud Ready"
                                else -> "Firebase AI Logic Hybrid Ready"
                            },
                            fontSize = 11.sp,
                            color = sensoryTheme.ink.copy(alpha = 0.6f)
                        )
                    }
                },
                actions = {
                    OutlinedButton(
                        onClick = {
                            val nextIdx = (sensoryTheme.ordinal + 1) % PearsSensoryTheme.entries.size
                            sensoryTheme = PearsSensoryTheme.entries[nextIdx]
                        },
                        modifier = Modifier.padding(end = 8.dp)
                    ) {
                        Text(sensoryTheme.label, fontSize = 11.sp, color = sensoryTheme.ink)
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = sensoryTheme.surface) {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Text("+", fontWeight = FontWeight.Bold) },
                    label = { Text("Capture") }
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Text("✦") },
                    label = { Text("Workspace") }
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = { Text("▤") },
                    label = { Text("Notes (${localNotes.size})") }
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(sensoryTheme.bg)
                .padding(padding)
                .padding(16.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (selectedTab == 0) {
                Text(
                    "What are we learning today?",
                    fontSize = 24.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = sensoryTheme.ink
                )
                Text(
                    "Paste a lecture transcript, reading, YouTube URL, or capture live lecture notes. Pears will ask how you want to study it.",
                    fontSize = 13.sp,
                    color = sensoryTheme.ink.copy(alpha = 0.7f),
                    lineHeight = 20.sp
                )

                OutlinedTextField(
                    value = inputMaterial,
                    onValueChange = { inputMaterial = it },
                    modifier = Modifier.fillMaxWidth().height(150.dp),
                    placeholder = { Text("Paste study notes, assignment prompt, or YouTube link…") }
                )

                Button(
                    onClick = {
                        if (inputMaterial.isNotBlank()) {
                            val note = QuickLocalNote(
                                id = "note_${System.currentTimeMillis()}",
                                title = inputMaterial.lineSequence().first().take(48),
                                content = inputMaterial.trim(),
                                source = "local_note"
                            )
                            localNotes.add(0, note)
                            activeNote = note
                            aiOutput = ""
                            selectedTab = 1
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF111827))
                ) {
                    Text("Open in Workspace →", color = Color.White)
                }
            } else if (selectedTab == 1) {
                val current = activeNote
                if (current == null) {
                    Text(
                        "Capture material or pick a note from your Notes Vault to start.",
                        color = sensoryTheme.ink.copy(alpha = 0.7f)
                    )
                } else {
                    Text(
                        current.title,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = sensoryTheme.ink
                    )
                    Text(
                        "How would you like to see this first?",
                        fontSize = 13.sp,
                        color = sensoryTheme.ink.copy(alpha = 0.7f)
                    )

                    val formats = listOf(
                        "Bullets" to "Give 4 concise, non-verbose bullet points in plain English for a neurodivergent student:",
                        "Table" to "Create a clean 3-column comparison table (short cells only):",
                        "Steps" to "Explain step by step in 4-5 short numbered steps with an everyday analogy:",
                        "Tasks" to "Break this into 5-15 minute manageable tasks with a First 5-Minute Starter Step:"
                    )

                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        formats.forEach { (label, instruction) ->
                            FilterChip(
                                selected = false,
                                onClick = {
                                    scope.launch {
                                        busy = true
                                        val res = aiEngine.generateAccessibleOutput(
                                            prompt = "$instruction\n\n${current.content}",
                                            preferOnDevice = true
                                        )
                                        aiOutput = res.text
                                        executionBadge = if (res.source == ExecutionSource.ON_DEVICE_NANO) {
                                            "On-Device · Gemini Nano 4"
                                        } else {
                                            "Cloud · ${res.modelUsed}"
                                        }
                                        busy = false
                                    }
                                },
                                label = { Text(label) }
                            )
                        }

                        FilterChip(
                            selected = false,
                            onClick = {
                                scope.launch {
                                    val spoken = aiOutput.ifBlank { current.content.take(600) }
                                    aiEngine.streamCalmAudioWalkthrough(verbatimText = spoken)
                                }
                            },
                            label = { Text("Listen (Gemini 3.8 TTS)") }
                        )
                    }

                    if (busy) {
                        Text("Preparing a calm, concise view…", fontSize = 13.sp, color = sensoryTheme.ink)
                    } else if (aiOutput.isNotBlank()) {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = sensoryTheme.surface),
                            border = BorderStroke(1.dp, Color(0xFFE5E7EB)),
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
                                Text(
                                    aiOutput,
                                    fontSize = 14.sp,
                                    lineHeight = 23.sp,
                                    color = sensoryTheme.ink
                                )
                            }
                        }
                    }
                }
            } else {
                Text(
                    "Local Notes Vault",
                    fontSize = 22.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = sensoryTheme.ink
                )
                if (localNotes.isEmpty()) {
                    Text("No notes stored locally yet.", color = sensoryTheme.ink.copy(alpha = 0.65f))
                } else {
                    localNotes.forEach { note ->
                        Card(
                            colors = CardDefaults.cardColors(containerColor = sensoryTheme.surface),
                            border = BorderStroke(1.dp, Color(0xFFE5E7EB)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(note.title, fontWeight = FontWeight.SemiBold, color = sensoryTheme.ink)
                                    Text(
                                        note.content.take(90),
                                        fontSize = 12.sp,
                                        color = sensoryTheme.ink.copy(alpha = 0.7f)
                                    )
                                }
                                OutlinedButton(onClick = {
                                    activeNote = note
                                    selectedTab = 1
                                }) {
                                    Text("Open", fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
