import { requireNativeView } from 'expo';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { project, readExplored, type Period } from '../db/explored';
import { MorePage } from '../ui/MorePage';
import { ChoiceControl, ScreenMessage } from '../ui/layout';
import { colors, fonts } from '../ui/theme';

const MapView = requireNativeView<{points:number[][]; live:boolean; overviewRequest:number; style:ViewStyle}>(
  'StrideNative','StrideRouteMapView');
const periods = [{label:'All time',value:'all'},{label:'This year',value:'year'},{label:'This month',value:'month'}] as const;

export default function Explored() {
  const db = useSQLiteContext();
  const [data,setData] = useState<Awaited<ReturnType<typeof readExplored>>>();
  const [failed,setFailed] = useState(false);
  const [period,setPeriod] = useState<Period>('all');
  const [fit,setFit] = useState(0);
  useEffect(() => {
    let cancelled = false;
    readExplored(db,()=>cancelled).then(result=>{ if (!cancelled) setData(result); },
      ()=>{ if (!cancelled) setFailed(true); });
    return ()=>{ cancelled=true; };
  },[db]);
  const view = useMemo(()=>data && project(data,period),[data,period]);
  return <MorePage title="Explored map" map>
    <View style={{ paddingHorizontal:14, gap:6, paddingBottom:10 }}>
      <ChoiceControl label="Dates" choices={periods} value={period} onChange={setPeriod} />
    </View>
    {!view || !data ? <ScreenMessage>{failed ? 'Could not load routes. Reopen the map to retry.' : 'Gathering your routes…'}</ScreenMessage>
      : !view.points.length ? <ScreenMessage>{data.counts.all ? 'No GPS routes in this period.' : 'Complete a walk with GPS to start your map.'}</ScreenMessage>
      : <>
        <View style={{ flex:1 }}>
          <MapView key={period} points={view.points} live={false} overviewRequest={fit} style={{flex:1}} />
          <Pressable accessibilityRole="button" onPress={()=>setFit(n=>n+1)}
            style={{ position:'absolute', right:12, top:12, backgroundColor:colors.surface, borderRadius:14, padding:13 }}>
            <Text style={{color:colors.text,fontFamily:fonts.emphasis}}>Fit all</Text>
          </Pressable>
        </View>
        <View style={{padding:14, gap:12}}>
          <View style={{flexDirection:'row'}}>
            <Stat label="Mapped walks" value={view.walks} />
            <Stat label="Areas visited" value={view.areas} />
            <Stat label="New this month" value={data.newTiles} />
          </View>
          <Text style={{fontSize:12,textAlign:'center',color:colors.muted}}>Areas are roughly 100 m squares near Stockholm.</Text>
        </View>
      </>}
  </MorePage>;
}

function Stat({label,value}:{label:string;value:number}) {
  return <View style={{flex:1,alignItems:'center'}}>
    <Text style={{fontFamily:fonts.display,fontSize:30,color:colors.text}}>{value}</Text>
    <Text style={{fontFamily:fonts.body,fontSize:12,color:colors.muted,textAlign:'center'}}>{label}</Text>
  </View>;
}
