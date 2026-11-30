package app.pears.android.data

import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.tasks.await

private const val SYNC_TAG = "PearsCloudSync"

/**
 * Bidirectional Cloud Firestore sync matching Pears Web's exact owner-isolated schema:
 * - /users/{uid}/notes/{noteId}
 * - /users/{uid}/passport/profile
 *
 * Ensures lectures recorded on Android appear immediately in Pears Web, and Learning Passport
 * preferences stay synchronized across phone and laptop.
 */
class PearsCloudSyncRepository(private val db: PearsVaultDatabase) {

    private val auth get() = Firebase.auth
    private val firestore get() = Firebase.firestore

    fun currentUserEmail(): String? = auth.currentUser?.email
    fun isSignedIn(): Boolean = auth.currentUser != null

    suspend fun signInWithEmail(email: String, password: String): Result<String> = runCatching {
        val res = auth.signInWithEmailAndPassword(email.trim(), password).await()
        res.user?.email ?: email
    }

    suspend fun createAccountWithEmail(email: String, password: String): Result<String> = runCatching {
        val res = auth.createUserWithEmailAndPassword(email.trim(), password).await()
        res.user?.email ?: email
    }

    fun signOut() {
        auth.signOut()
    }

    suspend fun pushNote(note: LocalNoteEntity): Boolean {
        val uid = auth.currentUser?.uid ?: return false
        return try {
            val bullets = note.summaryBulletsJoined
                .split("\n")
                .map { it.trim() }
                .filter { it.isNotEmpty() }
                .take(50)

            val markers = note.lostTrackRecapsJoined
                .split("\n")
                .map { it.trim() }
                .filter { it.isNotEmpty() }
                .mapIndexed { idx, line ->
                    val parts = line.split("|", limit = 2)
                    val sec = parts.firstOrNull()?.toIntOrNull() ?: 0
                    val summary = parts.getOrNull(1)?.trim() ?: line
                    mapOf(
                        "id" to "lt_${note.id}_$idx",
                        "timestampSec" to sec,
                        "snippet" to summary.take(160),
                        "catchUpSummary" to summary,
                        "createdAt" to java.time.Instant.now().toString()
                    )
                }

            val payload = hashMapOf(
                "uid" to uid,
                "title" to note.title.take(200),
                "sourceType" to note.sourceType,
                "courseTag" to note.courseTag.take(60),
                "capturedOn" to note.capturedOn,
                "sourceUrl" to "",
                "durationSeconds" to note.durationSeconds,
                "transcriptText" to note.transcriptText.take(200000),
                "summaryHeadline" to note.title.take(500),
                "summaryBullets" to bullets,
                "lostTrackMarkers" to markers,
                "tokenCountEstimate" to (note.transcriptText.length / 4),
                "lastInferenceSource" to note.lastInferenceSource,
                "createdAt" to Timestamp(note.createdAtEpochMs / 1000, 0),
                "updatedAt" to FieldValue.serverTimestamp()
            )

            firestore.collection("users").document(uid)
                .collection("notes").document(note.id)
                .set(payload, SetOptions.merge())
                .await()

            db.noteDao().upsert(note.copy(syncStatus = "synced", updatedAtEpochMs = System.currentTimeMillis()))
            true
        } catch (e: Exception) {
            Log.w(SYNC_TAG, "Push note failed (kept locally): ${e.message}")
            false
        }
    }

    suspend fun pullCloudNotes(): Int {
        val uid = auth.currentUser?.uid ?: return 0
        return try {
            val snap = firestore.collection("users").document(uid)
                .collection("notes")
                .orderBy("updatedAt", Query.Direction.DESCENDING)
                .limit(40)
                .get()
                .await()

            val mapped = snap.documents.map { doc ->
                val bullets = (doc.get("summaryBullets") as? List<*>)
                    ?.mapNotNull { it as? String }
                    ?.joinToString("\n")
                    .orEmpty()

                val markersRaw = (doc.get("lostTrackMarkers") as? List<*>)
                    ?.mapNotNull { it as? Map<*, *> }
                    .orEmpty()
                val markersJoined = markersRaw.joinToString("\n") { m ->
                    val sec = (m["timestampSec"] as? Number)?.toInt() ?: 0
                    val summary = (m["catchUpSummary"] as? String) ?: (m["snippet"] as? String) ?: ""
                    "$sec|$summary"
                }

                LocalNoteEntity(
                    id = doc.id,
                    title = doc.getString("title") ?: "Synced Note",
                    sourceType = doc.getString("sourceType") ?: "text",
                    courseTag = doc.getString("courseTag") ?: "Study",
                    capturedOn = doc.getString("capturedOn") ?: "web",
                    transcriptText = doc.getString("transcriptText") ?: "",
                    summaryBulletsJoined = bullets,
                    lostTrackRecapsJoined = markersJoined,
                    lostTrackCount = markersRaw.size,
                    durationSeconds = doc.getLong("durationSeconds")?.toInt() ?: 0,
                    lastInferenceSource = doc.getString("lastInferenceSource") ?: "cloud",
                    syncStatus = "synced",
                    createdAtEpochMs = doc.getTimestamp("createdAt")?.toDate()?.time ?: System.currentTimeMillis(),
                    updatedAtEpochMs = doc.getTimestamp("updatedAt")?.toDate()?.time ?: System.currentTimeMillis()
                )
            }
            if (mapped.isNotEmpty()) db.noteDao().upsertAll(mapped)
            mapped.size
        } catch (e: Exception) {
            Log.w(SYNC_TAG, "Pull cloud notes failed: ${e.message}")
            0
        }
    }

    suspend fun syncPassport(local: LearningPassportEntity): Boolean {
        db.passportDao().upsert(local)
        val uid = auth.currentUser?.uid ?: return false
        return try {
            val payload = hashMapOf(
                "uid" to uid,
                "studentLabel" to local.studentLabel.take(80),
                "institution" to local.institution.take(120),
                "courses" to local.coursesCsv.split(",").map { it.trim() }.filter { it.isNotEmpty() }.take(12),
                "preferredFormats" to local.preferredFormatsCsv.split(",").map { it.trim() }.filter { it.isNotEmpty() }.take(6),
                "adjustments" to local.adjustmentsCsv.split(",").map { it.trim() }.filter { it.isNotEmpty() }.take(12),
                "preferredCommunication" to "written_concise",
                "customNote" to local.customNote.take(400),
                "shareAnonymizedInsights" to local.shareAnonymizedInsights,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            firestore.collection("users").document(uid)
                .collection("passport").document("profile")
                .set(payload, SetOptions.merge())
                .await()
            true
        } catch (e: Exception) {
            Log.w(SYNC_TAG, "Passport push failed (kept locally): ${e.message}")
            false
        }
    }

    suspend fun pullPassport(): LearningPassportEntity? {
        val uid = auth.currentUser?.uid ?: return db.passportDao().getPassport()
        return try {
            val doc = firestore.collection("users").document(uid)
                .collection("passport").document("profile")
                .get()
                .await()
            if (!doc.exists()) return db.passportDao().getPassport()

            val entity = LearningPassportEntity(
                id = "profile",
                studentLabel = doc.getString("studentLabel") ?: "",
                institution = doc.getString("institution") ?: "",
                coursesCsv = (doc.get("courses") as? List<*>)?.mapNotNull { it as? String }?.joinToString(",") ?: "",
                preferredFormatsCsv = (doc.get("preferredFormats") as? List<*>)?.mapNotNull { it as? String }?.joinToString(",") ?: "steps,table,bullets",
                adjustmentsCsv = (doc.get("adjustments") as? List<*>)?.mapNotNull { it as? String }?.joinToString(",") ?: "slides_ahead,private_audio_recording,structured_lab_steps",
                customNote = doc.getString("customNote") ?: "",
                shareAnonymizedInsights = doc.getBoolean("shareAnonymizedInsights") ?: true,
                updatedAtEpochMs = doc.getTimestamp("updatedAt")?.toDate()?.time ?: System.currentTimeMillis()
            )
            db.passportDao().upsert(entity)
            entity
        } catch (e: Exception) {
            Log.w(SYNC_TAG, "Pull passport failed: ${e.message}")
            db.passportDao().getPassport()
        }
    }
}
