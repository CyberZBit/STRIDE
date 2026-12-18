import { BackupProvider } from '../../src/state/backups';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Router } from './adapter';
import { reset } from './fixtures';
import { PreferencesProvider } from '../../src/state/preferences';
import { WalkSessionProvider } from '../../src/state/walkSession';
import Tabs from '../../src/app/(tabs)/_layout';
import index from '../../src/app/(tabs)/index';
import history from '../../src/app/(tabs)/history';
import records from '../../src/app/(tabs)/records';
import settings from '../../src/app/(tabs)/settings';
import WalkDetails from '../../src/app/walk/[id]';
import Milestones from '../../src/app/milestones';

import Preferences from '../../src/app/preferences/[section]';
import Explored from '../../src/app/explored';

const screens = {index,history,records,settings};
function App(){
  const [stack,setStack]=React.useState(['/']);
  const route=stack.at(-1);
  const path=route.pathname??route;
  const router={path,screens,params:route.params??{section:path.split('/')[2]},
    push:next=>setStack(old=>[...old,next]),replace:next=>setStack([next]),
    back:()=>setStack(old=>old.slice(0,-1)),canGoBack:()=>stack.length>1,setParams(){}};
  return <Router.Provider value={router}><BackupProvider><PreferencesProvider><WalkSessionProvider>
    {path.startsWith('/preferences/')?<Preferences key={path}/>:path==='/explored'?<Explored/>:path==='/walk/[id]'?<WalkDetails/>:path==='/milestones'?<Milestones/>:<Tabs/>}
  </WalkSessionProvider></PreferencesProvider></BackupProvider></Router.Provider>;
}
const root=createRoot(document.querySelector('#root'));
let iteration=0;
function restart(){
  reset(document.querySelector('#data').value);
  root.render(<App key={++iteration}/>);
}
document.querySelector('#reset').onclick=restart;
document.querySelector('#data').onchange=restart;
restart();
