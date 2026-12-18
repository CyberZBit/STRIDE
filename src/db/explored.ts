import type { SQLiteDatabase } from 'expo-sqlite';
import { explorationDates } from '../domain/calendar';

type Fix = { latitude:number; longitude:number; starts_segment:number; transportation_flag:number };
type Visits = { last:string; all:number; year:number; month:number };
type Edge = { a:Fix; b:Fix; visits:Visits; latest:number };
export type Period = 'all' | 'year' | 'month';

// Fixed Mercator grid scaled for Stockholm. Nearby tracks share a heat bin,
// while the visible lines retain their original GPS coordinates.
function cell(p:Fix, metres:number) {
  const scale = 6371000 * Math.cos(59.3 * Math.PI / 180) / metres;
  const x = p.longitude * Math.PI / 180;
  const y = Math.asinh(Math.tan(p.latitude * Math.PI / 180));
  return Math.floor(x * scale) + ',' + Math.floor(y * scale);
}

export async function readExplored(db:SQLiteDatabase, cancelled = () => false) {
  const dates = explorationDates(Date.now());
  const walks = await db.getAllAsync<{id:string; started_at:number}>(
    "SELECT id, started_at FROM sessions WHERE status='completed' ORDER BY started_at, id");
  const tiles = new Map<string,number>();
  const heat = new Map<string,Visits>();
  const edges = new Map<string,Edge>();
  const counts = { all:0, year:0, month:0 };
  // Read one indexed session at a time to bound memory and allow cancellation.
  for (const walk of walks) {
    if (cancelled()) return;
    const fixes = await db.getAllAsync<Fix>(
      'SELECT latitude, longitude, starts_segment, transportation_flag FROM gps_points WHERE session_id=? ORDER BY timestamp,id', walk.id);
    let prev:Fix | undefined;
    let key = '';
    let mapped = false;
    const date = walk.started_at;
    for (const p of fixes) {
      if (p.transportation_flag || !(Math.abs(p.latitude)<90 && Math.abs(p.longitude)<=180)) {
        prev = undefined;
        continue;
      }
      const next = cell(p, 6);
      if (!prev || p.starts_segment) { prev=p; key=next; continue; }
      if (key === next) continue;
      mapped = true;
      for (const point of [prev,p]) {
        const tile = cell(point,100);
        if (!tiles.has(tile)) tiles.set(tile,date);
      }
      const bin = cell({ ...p, latitude:(prev.latitude+p.latitude)/2, longitude:(prev.longitude+p.longitude)/2 },20);
      let visits = heat.get(bin);
      if (!visits) {
        visits = { last:'', all:0, year:0, month:0 };
        heat.set(bin,visits);
      }
      if (visits.last !== walk.id) {
        visits.last = walk.id;
        visits.all++;
        if (date >= dates.year) visits.year++;
        if (date >= dates.month) visits.month++;
      }
      const edge = key < next ? key+'|'+next : next+'|'+key;
      edges.set(edge,{ a:prev, b:p, visits, latest:date });
      prev=p;
      key=next;
    }
    if (mapped) {
      counts.all++;
      if (date >= dates.year) counts.year++;
      if (date >= dates.month) counts.month++;
    }
  }
  return { dates, edges, counts, newTiles:[...tiles.values()].filter(t=>t>=dates.month).length };
}

export function project(data:NonNullable<Awaited<ReturnType<typeof readExplored>>>, period:Period, heat:boolean) {
  const points:number[][] = [];
  const tiles = new Set<string>();
  let last:Fix | undefined;
  let previousBand = -1;
  for (const {a,b,visits,latest} of data.edges.values()) {
    if (period !== 'all' && latest < data.dates[period]) continue;
    tiles.add(cell(a,100));
    tiles.add(cell(b,100));
    const n = visits[period];
    const band = !heat ? 0 : n >= 10 ? 4 : n >= 5 ? 3 : n >= 2 ? 2 : 1;
    if (a !== last || previousBand !== band) points.push([a.latitude,a.longitude,1,band]);
    points.push([b.latitude,b.longitude,0,band]);
    last=b;
    previousBand=band;
  }
  return { points, areas:tiles.size, walks:data.counts[period] };
}
