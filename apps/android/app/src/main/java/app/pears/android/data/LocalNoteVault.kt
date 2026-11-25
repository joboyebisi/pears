package app.pears.android.data

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "local_notes")
data class LocalNoteEntity(
    @PrimaryKey val id: String,
    val title: String,
    val sourceType: String, // live_recording, youtube, pdf, text, assignment
    val courseTag: String = "Lecture",
    val transcriptText: String,
    val summaryBulletsJoined: String = "",
    val lostTrackRecapsJoined: String = "",
    val localAudioFilePath: String? = null,
    val durationSeconds: Int = 0,
    val lastInferenceSource: String = "on_device",
    val syncStatus: String = "local_only",
    val createdAtEpochMs: Long = System.currentTimeMillis(),
    val updatedAtEpochMs: Long = System.currentTimeMillis()
)

@Dao
interface LocalNoteDao {
    @Query("SELECT * FROM local_notes ORDER BY updatedAtEpochMs DESC")
    fun observeAllNotes(): Flow<List<LocalNoteEntity>>

    @Query("SELECT * FROM local_notes WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): LocalNoteEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(note: LocalNoteEntity)

    @Query("DELETE FROM local_notes WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Database(entities = [LocalNoteEntity::class], version = 1, exportSchema = false)
abstract class PearsVaultDatabase : RoomDatabase() {
    abstract fun noteDao(): LocalNoteDao
}
