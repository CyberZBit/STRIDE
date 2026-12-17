const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { DatabaseSync } = require('node:sqlite');

require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);

const { migrateDatabase } = require('../src/db/migrate');
const { readWalkingOverview, readCompletedSessions } = require('../src/db/queries');
const { recordHighlights } = require('../src/domain/records');
const { exportSnapshot, importSnapshot } = require('../src/db/backups');
const OriginalDateTimeFormat = Intl.DateTimeFormat;
// Reproduce the iOS formatter that omits time parts with named-month dates.
Intl.DateTimeFormat = function(locale, options) {
  const formatter = new OriginalDateTimeFormat(locale, options);
  if (options?.month === 'short' && options?.hour) {
    const originalParts = formatter.formatToParts.bind(formatter);
    formatter.formatToParts = timestamp => originalParts(timestamp)
      .filter(part => part.type !== 'hour' && part.type !== 'minute');
  }
  return formatter;
};
const { getWalkingPeriods, formatWalkLabel } = require('../src/domain/calendar');
assert.equal(formatWalkLabel(Date.parse('2026-12-13T17:04:00Z')).start, '18:04');
assert.equal(formatWalkLabel(Date.parse('2026-12-13T17:04:00Z')).time, 'Evening');
assert.equal(formatWalkLabel(Date.parse('2026-07-13T04:05:00Z')).start, '06:05');
assert.equal(formatWalkLabel(Date.parse('2026-07-13T04:05:00Z')).time, 'Morning');

const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'stride-test-'));
const snapshot = path.join(dir,'sample.sqlite');
const file = path.join(dir, 'local.sqlite');

function connect() {
  const db = new DatabaseSync(file);
  return {
    close:()=>db.close(),
    execAsync: async sql=>db.exec(sql),
    runAsync: async (sql,...args)=>db.prepare(sql).run(...args),
    getFirstAsync: async (sql,...args)=>db.prepare(sql).get(...args),
    getAllAsync: async (sql,...args)=>db.prepare(sql).all(...args),
    async prepareAsync(sql) {
      const statement = db.prepare(sql);
      return {executeAsync: async (...args) => statement.run(...args), finalizeAsync: async () => {}};
    },
    async withExclusiveTransactionAsync(callback){
      const tx=connect();
      try {
        await tx.execAsync('BEGIN');
        await callback(tx);
        await tx.execAsync('COMMIT');
      } catch(error) {
        await tx.execAsync('ROLLBACK');
        throw error;
      } finally { tx.close(); }
    },
  };
}

async function test(db) {
  await migrateDatabase(db);
  const {today,week,tomorrow}=getWalkingPeriods(Date.parse('2026-04-06T12:00Z'));
  const overview=()=>readWalkingOverview(db,today,week,tomorrow);
  assert.deepEqual((await overview()).recent,[]);
  for(let i=1;i<=5;i++){
    const start=today-86400000*i;
    await db.runAsync(`INSERT INTO sessions(id,started_at,ended_at,distance_meters,walking_distance_meters,steps,status)
      VALUES (?,?,?,?,?,?,'completed')`, 'old'+i,start,start+300000,i*1000,i*1000,i===5?null:100*i);
  }
  const old=await overview();
  assert.equal(old.weekMeters,0);
  assert.equal(old.weekWalks,0);
  assert.deepEqual(old.recent.map(s=>s.id),['old1','old2','old3','old4']);
  const best=recordHighlights(await readCompletedSessions(db));
  assert.equal(best.session.distance.id,'old5');
  assert.equal(best.session.steps.id,'old4');
  assert.equal(best.week.distance.value,15000);
  assert.equal(best.lifetime.steps,1000);
  await db.runAsync("INSERT INTO gps_points(session_id,timestamp,latitude,longitude,starts_segment) VALUES ('old1',?,59,18,1)",today-86400000);
  await db.runAsync("INSERT INTO transport_flags(session_id,start_timestamp,end_timestamp,distance_meters) VALUES ('old1',1,2,0)");
  await exportSnapshot(db,snapshot);
  await db.execAsync(`
    DELETE FROM sessions WHERE id IN ('old1','old3');
    UPDATE sessions SET steps=999 WHERE id='old2';
    UPDATE settings SET value='mi' WHERE key='distance_unit';
    INSERT INTO sessions(id,started_at,ended_at,distance_meters,walking_distance_meters,status)
      VALUES ('new',${today},${today+1000},60,60,'completed');
    INSERT INTO gps_points(session_id,timestamp,latitude,longitude) VALUES ('new',1,58,18);
  `);
  assert.equal(await importSnapshot(db,snapshot),2);
  assert.equal(await importSnapshot(db,snapshot),0);
  assert.equal((await readCompletedSessions(db)).length,6);
  assert.equal((await overview()).todayMeters,60);
  assert.equal((await overview()).weekWalks,1);
  assert.equal((await db.getFirstAsync("SELECT steps FROM sessions WHERE id='old2'")).steps,999);
  assert.equal((await db.getFirstAsync("SELECT value FROM settings WHERE key='distance_unit'")).value,'mi');
  assert.equal((await db.getFirstAsync('SELECT COUNT(*) AS n FROM gps_points')).n,2);
  assert.equal((await db.getFirstAsync("SELECT starts_segment FROM gps_points WHERE session_id='old1'")).starts_segment,1);
  assert.equal((await db.getFirstAsync("SELECT COUNT(*) AS n FROM transport_flags")).n,1);
  const corrupt = new DatabaseSync(snapshot);
  corrupt.exec("PRAGMA ignore_check_constraints=ON; UPDATE gps_points SET latitude=200");
  corrupt.close();
  await db.execAsync("DELETE FROM sessions WHERE id='old1'");
  await assert.rejects(importSnapshot(db,snapshot));
  assert.equal((await readCompletedSessions(db)).length,5);
  console.log('Passed Home, records, snapshot, duplicate-safe merge, GPS segments, flags and invalid backup checks.');
}

const db=connect();
test(db).then(()=>require("./check-automatic.cjs")(db)).finally(()=>{
  db.close();
  for(const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,name));
  fs.rmdirSync(dir);
});
