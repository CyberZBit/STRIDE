import React from 'react';
import { getWalkingPeriods } from '../../src/domain/calendar';

let sessions = [], points = {}, unit = 'km', snapshot = null, folder = false;
let start = 0, index = 0, since = 0;
const settings = new Map();
const day = 86400000;
function coordinates(i) {
  return {latitude:59.31 + Math.sin(i/17)*.001, longitude:18.07 + (Math.cos(i/17)+Math.sin(i/6)*.18)*.002};
}
export function reset(mode) {
  unit = 'km';
  since = mode==='automatic' ? Date.now()-20*60000 : 0;
  settings.clear();
  snapshot = null;
  folder = false;
  points = {};
  sessions = [];
  if (mode === 'empty' || mode === 'automatic') return;
  const {today} = getWalkingPeriods(Date.now());
  [3840, 2560, 6830, 1290, 5020, 8160, 4710, 9760, 5830, 4200, 2310, 7440, 2860, 4610].forEach((distance,i)=>{
    const id = 'sample'+i;
    const time = i===0 ? Date.now()-3600000 : today-i*day+(i%2 ? 18 : 10)*3600000;
    const started_at = time - (mode==='old' ? 21*day : 0);
    const moving_duration = Math.round(distance/(1.32+(i%5)*.045)*1000);
    sessions.push({id,started_at,walking_distance_meters:distance,moving_duration,
      elapsed_duration:moving_duration+51000,steps:i===3?null:Math.round(distance*1.29),
      average_speed:distance*1000/moving_duration,maximum_speed:2.2+i*.02});
    points[id]=Array.from({length:90},(_,j)=>({...coordinates(j+i),startsSegment:j===0}));
  });
}
export const storage = {
  db:{
    async getFirstAsync(sql,today,week,tomorrow) {
      if (sql.includes('FROM settings')) return {value:today==='distance_unit'?unit:settings.get(today)};
      if(sql.includes('SELECT 1 FROM sessions')) return sessions.find(s=>s.started_at<today && s.ended_at>week)??null;
      const current=sessions.filter(s=>s.started_at>=week && s.started_at<tomorrow);
      const total = rows => rows.reduce((a,s)=>a+s.walking_distance_meters,0);
      return {todayMeters:total(current.filter(s=>s.started_at>=today)),weekMeters:total(current),weekWalks:current.length};
    },
    async getAllAsync(sql,id){
      if(sql.includes('FROM gps_points')) return (points[id]??[]).map(p=>({...p,starts_segment:Number(p.startsSegment)}));
      return sql.includes('LIMIT 4')?sessions.slice(0,4):sessions.slice()},
    async runAsync(sql,key,value){if(key==='distance_unit') unit=value; else if(key) settings.set(key,value); else if(sql.includes('manual.pending')) settings.delete('manual.pending')},
  },
  walks:{
    async newWalkId(){index=0;return String(Date.now())},
    async readWalkDetails(db,id){return {session:sessions.find(s=>s.id===id),route:points[id]}},
    async deleteWalk(db,id){sessions=sessions.filter(s=>s.id!==id);delete points[id]},
    async saveWalk(db,walk){
      const {id,progress,route,steps,startedAt,clock}=walk;
      points[id]=route;
      sessions.unshift({id,started_at:startedAt,ended_at:walk.endedAt,walking_distance_meters:progress.distanceMeters,
        elapsed_duration:clock.activeMs,moving_duration:progress.movingMs,steps,
        average_speed:progress.movingMs?1000*progress.distanceMeters/progress.movingMs:0,maximum_speed:progress.maximumSpeed});
    },
  },
};
export const sensors = {
  async autoStatus(){return {since,running:since>0,storageError:false}},
  async enableAuto(on){since=on?Date.now():0},
  async autoActivities(){return since && Date.now()-since>=1200000 ? [{time:since,kind:'walk'}] : []},
  async autoSample(from,to){
    return {steps:1800, meters:1320, fixes:Array.from({length:121},(_,i)=>({
      latitude:59.31+i*.0001,longitude:18.07,accuracy:3,timestamp:from+i*10000,speed:1.1,
    }))};
  },
  async pruneAuto(){},
  async allowWalkAlerts(){return true},
  async setWalkActivity(id,time,distance,paused){window.previewActivity={id,time,distance,paused}},
  async clearWalkActivities(){window.previewActivity=null},
  async startWalkSensors(){start=Date.now();return true},
  async drainWalkLocations(){
    const fixes=[];
    while(start<=Date.now()){
      fixes.push({...coordinates(index++),accuracy:3,timestamp:start});
      start+=3000;
    }
    return {fixes,interrupted:false};
  },
  async queryWalkSteps(from,to){return Math.floor((to-from)*.0019)},
};
export const backup = {
  async backupStatus(){return {folder:folder?'Demo folder':null,last:snapshot?.date??null}},
  async chooseBackupFolder(){folder=true;return true},
  async disableBackup(){folder=false},
  async backupTempPath(){return 'demo'},
  async commitBackup(){snapshot={date:Date.now(),sessions:[...sessions],points:{...points}};return true},
  async pickRestore(){return snapshot?'demo':null},
  async clearBackupTemp(){},
};
export const backupDB = {
  async exportSnapshot(){},
  async importSnapshot(){
    const missing=snapshot.sessions.filter(s=>!sessions.some(old=>old.id===s.id));
    sessions=[...sessions,...missing].sort((a,b)=>b.started_at-a.started_at);
    points={...snapshot.points,...points};
    return missing.length;
  },
};
export function maps({style,points,overviewRequest},css) {
  const offset = overviewRequest%2?0.86:1;
  const route=points.map(([lat,lon,newLine],i)=>
    (newLine||!i?'M':'L')+(180+(lon-18.07)*64000*offset)+' '+(160-(lat-59.31)*110000*offset)).join(' ');
  return <svg style={css(style)} viewBox="0 0 360 310" width="100%" height="100%">
    <defs><pattern id="grid" width="54" height="78" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
      <rect width="54" height="78" fill="#192b3a"/><path d="M0 78V0H54" stroke="#394857" strokeWidth="5" fill="none"/>
      <rect x="7" y="6" width="36" height="22" fill="#233746"/></pattern></defs>
    <rect x="-300" y="-300" width="1050" height="1000" fill="url(#grid)"/>
    <path d="M-50 54L50 -5L147 60L86 162L-50 110Z" fill="#154343"/>
    <path d="M-50 249Q183 180 235 299T470 380" fill="none" stroke="#12335d" strokeWidth="65"/>
    <path d={route} fill="none" stroke="#FF7938" strokeWidth={points[0]?.length===4?3:4} strokeLinecap="round"/>
    {points.length>0&&points[0].length===3&&<circle cx={180+(points.at(-1)[1]-18.07)*64000*offset} cy={160-(points.at(-1)[0]-59.31)*110000*offset} r="7" fill="#ff7938" stroke="white" strokeWidth="2"/>}
  </svg>;
}
