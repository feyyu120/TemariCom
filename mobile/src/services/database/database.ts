import * as SQLite from 'expo-sqlite';
import {
  CREATE_CHAT_INDEXES,
  CREATE_CONVERSATIONS_TABLE,
  CREATE_MESSAGES_TABLE,
} from './schema';

const DB_NAME = 'temaricom.db';

let databaseInstance: SQLite.SQLiteDatabase | null = null;
let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Ensures table structure and migrations are applied cleanly
 */
async function initializeSchemaAndMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  // 1. Check if conversations table exists
  const existingTables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='conversations';"
  );

  if (existingTables.length === 0) {
    // Fresh database: create conversations table directly with composite PK
    await db.execAsync(CREATE_CONVERSATIONS_TABLE);
  } else {
    // Existing database: inspect columns and primary key configuration
    const cols = await db.getAllAsync<{ name: string; pk: number }>(
      'PRAGMA table_info(conversations);'
    );
    const ownerCol = cols.find((c) => c.name === 'owner_user_id');
    const isCompositePK = ownerCol !== undefined && ownerCol.pk > 0;

    if (!isCompositePK) {
      // Migrate to composite PRIMARY KEY (owner_user_id, id) for robust multi-account isolation
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS conversations_migrated (
          id TEXT NOT NULL,
          owner_user_id TEXT NOT NULL DEFAULT '',
          type TEXT NOT NULL,
          title TEXT,
          avatar_key TEXT,
          avatar_url TEXT,
          last_message_id TEXT,
          last_message_preview TEXT,
          last_message_at TEXT,
          unread_count INTEGER DEFAULT 0,
          is_muted INTEGER DEFAULT 0,
          is_pinned INTEGER DEFAULT 0,
          peer_data TEXT,
          updated_at TEXT,
          PRIMARY KEY (owner_user_id, id)
        );
      `);

      if (ownerCol) {
        await db.execAsync(`
          INSERT OR IGNORE INTO conversations_migrated
          SELECT id, owner_user_id, type, title, avatar_key, avatar_url,
                 last_message_id, last_message_preview, last_message_at,
                 unread_count, is_muted, is_pinned, peer_data, updated_at
          FROM conversations;
        `);
      } else {
        await db.execAsync(`
          INSERT OR IGNORE INTO conversations_migrated
          SELECT id, '' as owner_user_id, type, title, avatar_key, avatar_url,
                 last_message_id, last_message_preview, last_message_at,
                 unread_count, is_muted, is_pinned, peer_data, updated_at
          FROM conversations;
        `);
      }

      await db.execAsync(`
        DROP TABLE conversations;
        ALTER TABLE conversations_migrated RENAME TO conversations;
      `);
    }
  }

  // 2. Ensure messages table exists
  await db.execAsync(CREATE_MESSAGES_TABLE);

  // 3. Inspect and migrate messages columns if table was created previously
  try {
    const msgCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(messages);');
    const existingColNames = new Set(msgCols.map((c) => c.name));

    if (!existingColNames.has('reply_to_content')) {
      await db.execAsync('ALTER TABLE messages ADD COLUMN reply_to_content TEXT;');
    }
    if (!existingColNames.has('reply_to_sender_name')) {
      await db.execAsync('ALTER TABLE messages ADD COLUMN reply_to_sender_name TEXT;');
    }
    if (!existingColNames.has('forwarded_from_content')) {
      await db.execAsync('ALTER TABLE messages ADD COLUMN forwarded_from_content TEXT;');
    }
    if (!existingColNames.has('forwarded_from_name')) {
      await db.execAsync('ALTER TABLE messages ADD COLUMN forwarded_from_name TEXT;');
    }
  } catch (colErr) {
    // Non-fatal if already migrated
  }

  // 4. Ensure all indexes exist
  await db.execAsync(CREATE_CHAT_INDEXES);
}

/**
 * Initializes and returns the central SQLite database instance.
 * Enables WAL mode for optimal mobile performance and concurrency.
 */
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (databaseInstance) {
    return databaseInstance;
  }

  if (databasePromise) {
    return databasePromise;
  }

  databasePromise = (async () => {
    try {
      const db = await SQLite.openDatabaseAsync(DB_NAME, { useNewConnection: true });

      // Configure SQLite performance and integrity
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
      `);

      // Run schema migrations and setup
      await initializeSchemaAndMigrations(db);

      databaseInstance = db;
      return db;
    } catch (error) {
      // Clear promise on failure so subsequent attempts can retry instead of caching rejection
      databasePromise = null;
      databaseInstance = null;
      console.error('[Database] Failed to initialize SQLite database:', error);
      throw error;
    }
  })();

  return databasePromise;
}

/**
 * Hook to run database initialization on app startup.
 */
export async function initDatabase(): Promise<void> {
  await getDatabase();
}
