const assert = require('node:assert/strict');
const { reconcile } = require('../src/db/automatic');
const { minute, walkingSpans, defaults, atHome, composeWalk } = require('../src/domain/automatic');
const { readWalkDetails, deleteWalk } = require('../src/db/walks');

module.exports = async function checkAutomatic(db) {
  const base = Date.parse('2026-07-01T10:00:00Z');
  const at = n => base + n * minute;
  const event = (n, kind) => ({time:at(n), kind});
  const walk = n => event(n,'walk');
  const idle = n => event(n,'idle');
  const car = n => event(n,'transport');
  const route = Array.from({length:121}, (_,i) => ({
    timestamp: at(i/6), latitude: 59 + i * 0.0001, longitude: 18, accuracy: 3, speed: 1.1,
  }));
  const span = {start:at(0),end:at(20),moving:20*minute,closed:false};
  const gps = {steps:1800, meters:1400, fixes:route};
  assert.deepEqual(walkingSpans([walk(0),idle(10),walk(11),car(21),walk(30)],base,at(50)),
    [{...span,end:at(21),closed:true},{...span,start:at(30),end:at(50)}]);
  assert.deepEqual(walkingSpans([car(0),idle(30)],base,at(50)),[]);
  assert.equal(composeWalk(span,{...gps,steps:30},defaults),null);
  assert.equal(composeWalk(span,{...gps,fixes:[]},{...defaults,recover:false}),null);
  assert.equal(composeWalk(span,{...gps,fixes:route.slice(40)},defaults).progress.distanceMeters,1400);
  assert(!atHome(span,at(21),route,route.at(-1)));
  assert(atHome(span,at(22),route,route.at(-1)));
  assert(!atHome(span,at(22),route,route[0]));
  let events = [walk(0)];
  let sample = gps;
  const sensor = {autoActivities:async()=>events, autoSample:async()=>sample, pruneAuto:async()=>{}};
  const sync = (n,finish=false) => reconcile(db,sensor,defaults,base,at(n),()=>false,finish);
  assert.equal((await sync(14)).current,null);
  assert.equal((await sync(20)).current.startedAt,base);
  events = [walk(0),idle(20)];
  assert.equal((await sync(23)).saved.length,0);
  const first = (await sync(26)).saved[0];
  assert(first.id.startsWith('auto-gps-'));
  assert.equal((await readWalkDetails(db,first.id)).route.length,121);
  assert.equal((await sync(27)).saved.length,0);
  await deleteWalk(db,first.id);
  assert.equal((await sync(28)).saved.length,0);
  events = [...events,walk(30),idle(40),car(45),walk(50),idle(70)];
  sample = {steps:1800,meters:1400,fixes:[]};
  const recovered = await sync(80);
  assert.deepEqual(recovered.saved.map(w=>w.id),['auto-estimated-'+at(50)]);
  await db.runAsync("INSERT INTO sessions(id,started_at,ended_at,status) VALUES (?,?,?,'completed')",'manual',at(91),at(112));
  events.push(walk(90),idle(110));
  assert.equal((await sync(120)).saved.length,0);
  events.push(walk(130));
  sample = null;
  await assert.rejects(sync(150));
  sample = {steps:1800,meters:1400,fixes:[]};
  assert.equal((await sync(151,true)).saved.length,1);
  assert.equal((await sync(152)).current,null);
  console.log('Passed automatic detection, early GPS, stops, transport, home, recovery, retry and deduplication checks.');
};
