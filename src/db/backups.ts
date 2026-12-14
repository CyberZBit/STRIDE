import type { SQLiteDatabase } from 'expo-sqlite';

// SQLite produces a consistent, standalone copy including any committed WAL pages.
export async function exportSnapshot(db: SQLiteDatabase, path: string) {
  await db.runAsync('VACUUM INTO ?', path);
}

const sessionFields = `id, started_at, ended_at, elapsed_duration, moving_duration, distance_meters,
  walking_distance_meters, steps, average_speed, maximum_speed, status`;
const routeFields = 'session_id, latitude, longitude, timestamp, accuracy, speed, transportation_flag, starts_segment';
const flagFields = 'session_id, start_timestamp, end_timestamp, distance_meters, classification, reviewed';

// Attach only the private temporary copy made by the Files picker. This connection
// closes at the end of the transaction. No schema or SQL from the backup is run.
export async function importSnapshot(db: SQLiteDatabase, path: string): Promise<number> {
  let added = 0;
  await db.withExclusiveTransactionAsync(async tx => {
    await tx.execAsync('PRAGMA trusted_schema = OFF');
    await tx.runAsync('ATTACH DATABASE ? AS saved', path);
    const schema = await tx.getFirstAsync<{user_version: number}>('PRAGMA saved.user_version');
    const tables = await tx.getFirstAsync<{count: number}>(`
      SELECT COUNT(*) AS count FROM pragma_table_list
      WHERE schema = 'saved' AND type = 'table'
        AND name IN ('sessions','gps_points','transport_flags','settings')`);
    if (schema?.user_version !== 2 || tables?.count !== 4) throw Error('Unsupported STRIDE backup');
    const integrity = await tx.getFirstAsync<{quick_check: string}>('PRAGMA saved.quick_check');
    if (integrity?.quick_check !== 'ok' || await tx.getFirstAsync('PRAGMA saved.foreign_key_check')) {
      throw Error('Incomplete backup');
    }
    const invalid = await tx.getFirstAsync(`SELECT 1 FROM saved.sessions
      WHERE status = 'completed' AND (
        typeof(id) <> 'text' OR length(id) NOT BETWEEN 1 AND 128 OR
        typeof(started_at) <> 'integer' OR started_at NOT BETWEEN 0 AND 8640000000000000 OR
        typeof(ended_at) <> 'integer' OR typeof(elapsed_duration) <> 'integer' OR
        typeof(moving_duration) <> 'integer' OR typeof(steps) NOT IN ('integer','null') OR
        typeof(distance_meters) NOT IN ('integer','real') OR
        typeof(walking_distance_meters) NOT IN ('integer','real') OR
        typeof(average_speed) NOT IN ('integer','real') OR typeof(maximum_speed) NOT IN ('integer','real')
      ) LIMIT 1`);
    if (invalid) throw Error('Invalid walk data');
    // Never overwrite an existing walk, even if the backup contains the same ID.
    await tx.execAsync(`
      CREATE TEMP TABLE missing (id TEXT PRIMARY KEY NOT NULL);
      INSERT INTO temp.missing SELECT id FROM saved.sessions
        WHERE status = 'completed' AND id NOT IN (SELECT id FROM main.sessions);
    `);
    const result = await tx.runAsync(`INSERT INTO main.sessions (${sessionFields})
      SELECT ${sessionFields} FROM saved.sessions WHERE id IN (SELECT id FROM temp.missing)`);
    added = result.changes;
    // Regenerate child row IDs to avoid collisions between separate installations.
    await tx.execAsync(`
      INSERT INTO main.gps_points (${routeFields})
        SELECT ${routeFields} FROM saved.gps_points
        WHERE session_id IN (SELECT id FROM temp.missing) ORDER BY id;
      INSERT INTO main.transport_flags (${flagFields})
        SELECT ${flagFields} FROM saved.transport_flags
        WHERE session_id IN (SELECT id FROM temp.missing) ORDER BY id;
    `);
  });
  return added;
}
