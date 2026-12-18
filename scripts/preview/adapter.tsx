import React from 'react';
import { storage, sensors, backup, backupDB, maps } from './fixtures';

// Translate the small set of native layout primitives STRIDE uses into DOM elements.
function css(style) {
  const values = Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
  for (const prop of ['padding','margin']) for (const axis of ['Horizontal','Vertical']) {
    const key = prop + axis;
    if (key in values) {
      for (const side of axis === 'Horizontal' ? ['Left','Right'] : ['Top','Bottom'])
        values[prop+side] ??= values[key];
      delete values[key];
    }
  }
  if (typeof values.lineHeight === 'number') values.lineHeight += 'px';
  if (Array.isArray(values.transform)) values.transform = values.transform.map(item => {
    const [key, val] = Object.entries(item)[0];
    return key + '(' + val + (key.startsWith('translate') ? 'px' : '') + ')';
  }).join(' ');
  return values;
}
const flex = { display:'flex', position:'relative', flexDirection:'column', minWidth:0, minHeight:0, flexShrink:0 };
export function View({style,children,accessibilityLabel}) {
  return <div aria-label={accessibilityLabel} style={{...flex,...css(style)}}>{children}</div>;
}
function Text({style,children,numberOfLines}) {
  return <span style={{flexShrink:0,whiteSpace:numberOfLines === 1 ? 'nowrap' : undefined,...css(style)}}>{children}</span>;
}
export function Pressable({style,disabled,onPress,children,accessibilityLabel,accessibilityState}) {
  return <button aria-label={accessibilityLabel} aria-expanded={accessibilityState?.expanded}
    style={{...flex,...css(typeof style === 'function' ? style({pressed:false}) : style)}}
    disabled={disabled} onClick={onPress}>{children}</button>;
}
function ScrollView({children,contentContainerStyle}) {
  return <div style={{...flex,flex:1,overflowY:'auto'}}><View style={contentContainerStyle}>{children}</View></div>;
}
function FlatList({data,renderItem,keyExtractor,ListHeaderComponent,ListEmptyComponent,...props}) {
  return <ScrollView {...props}>{ListHeaderComponent}{data.length ?
    data.map((item,index)=><React.Fragment key={keyExtractor(item)}>{renderItem({item,index})}</React.Fragment>) :
    ListEmptyComponent}</ScrollView>;
}
const Alert = {alert(title,message,buttons) {
  const answer = window.confirm(title + '\n\n' + message);
  buttons?.find(b=>answer ? b.style !== 'cancel' : b.style === 'cancel')?.onPress?.();
}};
function Switch({value, disabled, onValueChange, accessibilityLabel, trackColor}) {
  return <Pressable accessibilityLabel={accessibilityLabel} disabled={disabled}
    onPress={()=>onValueChange(!value)} style={{width:51,height:31,borderRadius:16,padding:2,
      backgroundColor:value ? trackColor.true : '#39393D',alignItems:value?'flex-end':'flex-start'}}>
    <View style={{width:27,height:27,borderRadius:14,backgroundColor:'#fff'}} />
  </Pressable>;
}
const native = {
  Switch,
  Text, View, Pressable, ScrollView, FlatList, Alert, StyleSheet:{create:s=>s,hairlineWidth:0.5},
  Animated:{View,Value:class { interpolate(){return 0} stopAnimation(){} setValue(){} valueOf(){return 1} }},
  AccessibilityInfo:{isReduceMotionEnabled:async()=>true},
  AppState:{currentState:'active',addEventListener:()=>({remove(){}})},
  Modal:({children})=><View style={{position:'absolute',inset:0,zIndex:2,backgroundColor:'#0d0d0f',paddingBottom:30}}>{children}</View>,
};
const paths = {
  ellipsis:'M4 12h.2M12 12h.2M20 12h.2',
  'map.fill':'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',
  'ruler.fill':'M2 7h20v10H2zM6 7v5m4-5v3m4-3v5m4-5v3',
  'info.circle':'M12 2a10 10 0 1 0 .1 0M12 11v6m0-10v.5',
  'bell.fill':'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0',
  'arrow.counterclockwise':'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  'house.fill':'M2 11L12 2l10 9M5 10v11h5v-6h4v6h5V10',
  'clock.arrow.circlepath':'M3 11a9 9 0 1 1 2 7M1 7l2 5 5-2M12 6v6l4 2',
  'trophy.fill':'M6 3h12v5c0 10-12 10-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 4v5m-5 0h10',
  'gearshape.fill':'M12 4a8 8 0 1 0 .1 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M12 9a3 3 0 1 0 .1 0',
  calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
  'figure.walk':'M14 4a1.4 1.4 0 1 0 0-.1M5 13l2-4 5-2 3 5 4 1m-7-6-2 7 5 3 1 5m-6-8-2 5-4 2',
  'arrow.right':'M3 12h18m-7-7 7 7-7 7','chevron.right':'M9 5l7 7-7 7','chevron.down':'M5 9l7 7 7-7',
  'medal.fill':'M3 2h6l6 9M21 2h-6l-4 7M12 10a6 6 0 1 0 .1 0M12 14v4m-2-2h4',
  'shoeprints.fill':'M7 4q-5 2-3 10h6q1-10-3-10M5 18h4m8-16q5 2 3 10h-6q-1-10 3-10m-2 14h4',
  stopwatch:'M12 6a8 8 0 1 0 .1 0M10 2h4m-2 4V2m0 12 3-4',
  speedometer:'M3 17a10 10 0 1 1 18 0H3m9 0 4-8',
  icloud:'M6 19a5 5 0 0 1-1-10 7 7 0 0 1 14 1 4.5 4.5 0 0 1 0 9Z',
};
function SymbolView({name,size,tintColor}) {
  return <svg style={{flexShrink:0}} width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke={tintColor} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
    <path d={paths[name] || 'M5 16a3 3 0 1 0 .1 0M19 3a3 3 0 1 0 .1 0M5 16V9q0-3 4-3h7'}/>
  </svg>;
}
export const Router = React.createContext(null);
const useRouter = () => React.useContext(Router);
function Link({children,href}) {
  const router = useRouter();
  // Expo Router's native Slot merges style objects. A callback style cannot
  // survive that merge. Match this behavior so the preview exposes lost styles.
  return React.cloneElement(children, {onPress:()=>router.push(href),
    style: Object.assign({}, children.props.style)});
}
function Tabs({children,screenOptions}) {
  const router = useRouter();
  const active = router.path.slice(1) || 'index';
  const Screen = router.screens[active];
  return <>
    <Screen key={active}/>
    <View style={[screenOptions.tabBarStyle,{flexDirection:'row',borderTopWidth:1,paddingBottom:30}]}>
      {React.Children.map(children,({props:{name,options}})=>{
        const color = name===active ? screenOptions.tabBarActiveTintColor : screenOptions.tabBarInactiveTintColor;
        return <Pressable onPress={()=>router.replace(name==='index'?'/':'/'+name)}
          style={{flex:1,height:54,alignItems:'center',justifyContent:'center',gap:2}}>
          {options.tabBarIcon({color,size:23})}
          <Text style={{...screenOptions.tabBarLabelStyle,color}}>{options.title}</Text>
        </Pressable>;
      })}
    </View>
  </>;
}
Tabs.Screen=()=>null;
export const adapters = {
  'react-native':native, 'react-native-safe-area-context':{SafeAreaView:View,SafeAreaProvider:({children})=>children},
  'expo-router':{Tabs,Link,useRouter,useLocalSearchParams:()=>useRouter().params,useFocusEffect:cb=>React.useEffect(cb,[cb])},
  'expo-symbols':{SymbolView},'expo-sqlite':{useSQLiteContext:()=>storage.db},
  'expo-location':{requestMotionActivityPermissionsAsync:async()=>({granted:true}),
    requestBackgroundPermissionsAsync:async()=>({granted:true}),Accuracy:{High:4},
    getCurrentPositionAsync:async()=>({coords:{latitude:59.31,longitude:18.07,accuracy:5}}),
    requestForegroundPermissionsAsync:async()=>({granted:true}),hasServicesEnabledAsync:async()=>true},
  'expo-constants':{expoConfig:{version:'Preview'}},
  expo:{requireOptionalNativeModule:()=>({...sensors,...backup}),requireNativeView:()=>props=>maps(props,css)},
  'src/db/walks':storage.walks,'src/db/backups':backupDB,
};
