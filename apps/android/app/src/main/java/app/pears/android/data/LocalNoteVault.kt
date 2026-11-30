package app.pears.android.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "local_notes")
data class LocalNoteEntity(
    @PrimaryKey val id: String,
    val title: String,
    val sourceType: String, // live_recording, youtube, pdf, text, assignment
    val courseTag: String = "Lecture",
    val capturedOn: String = "android", // android, web, extension
    val transcriptText: String,
    val summaryBulletsJoined: String = "",
    val lostTrackRecapsJoined: String = "",
    val lostTrackCount: Int = 0,
    val localAudioFilePath: String? = null,
    val durationSeconds: Int = 0,
    val lastInferenceSource: String = "on_device",
    val syncStatus: String = "local_only",
    val createdAtEpochMs: Long = System.currentTimeMillis(),
    val updatedAtEpochMs: Long = System.currentTimeMillis()
)

@Entity(tableName = "learning_passport")
data class LearningPassportEntity(
    @PrimaryKey val id: String = "profile",
    val studentLabel: String = "",
    val institution: String = "",
    val coursesCsv: String = "",
    val preferredFormatsCsv: String = "steps,table,bullets",
    val adjustmentsCsv: String = "slides_ahead,private_audio_recording,structured_lab_steps,concise_written_instructions",
    val customNote: String = "",
    val shareAnonymizedInsights: Boolean = true,
    val updatedAtEpochMs: Long = System.currentTimeMillis()
)

@Dao
interface LocalNoteDao {
    @Query("SELECT * FROM local_notes ORDER BY updatedAtEpochMs DESC")
    fun observeAllNotes(): Flow<List<LocalNoteEntity>>

    @Query("SELECT * FROM local_notes ORDER BY updatedAtEpochMs DESC")
    suspend fun getAllNotes(): List<LocalNoteEntity>

    @Query("SELECT * FROM local_notes WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): LocalNoteEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(note: LocalNoteEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(notes: List<LocalNoteEntity>)

    @Query("DELETE FROM local_notes WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface LearningPassportDao {
    @Query("SELECT * FROM learning_passport WHERE id = 'profile' LIMIT 1")
    fun observePassport(): Flow<LearningPassportEntity?>

    @Query("SELECT * FROM learning_passport WHERE id = 'profile' LIMIT 1")
    suspend fun getPassport(): LearningPassportEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(passport: LearningPassportEntity)
}

@Database(
    entities = [LocalNoteEntity::class, LearningPassportEntity::class],
    version = 2,
    exportSchema = false
)
abstract class PearsVaultDatabase : RoomDatabase() {
    abstract fun noteDao(): LocalNoteDao
    abstract fun passportDao(): LearningPassportDao

    companion object {
        @Volatile
        private var INSTANCE: PearsVaultDatabase? = null

        fun getInstance(context: Context): PearsVaultDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    PearsVaultDatabase::class.java,
                    "pears_vault_v2.db"
                )
                    .fallbackToDestructiveMigration(dropAllTables = true)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
