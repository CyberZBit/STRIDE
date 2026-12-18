import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts } from './theme';

export function MorePage({ title, children, root, map }: PropsWithChildren<{
  title: string; root?: boolean; map?: boolean;
}>) {
  const router = useRouter();
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}
    edges={root ? ['top','left','right'] : ['top','left','right','bottom']}>
    <View style={{ flexDirection:'row', alignItems:'center', minHeight:52 }}>
      <View style={{ width:74 }}>
        {!root && <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/settings')}
          style={{ minHeight:44, justifyContent:'center', paddingLeft:14 }}>
          <Text style={{ color:colors.accent, fontSize:17 }}>‹ Back</Text>
        </Pressable>}
      </View>
      <Text accessibilityRole="header" style={{ flex:1, color:colors.text, textAlign:'center',
        fontFamily:fonts.emphasis, fontSize:20 }}>{title}</Text>
      <View style={{ width:74 }} />
    </View>
    {map ? children : <ScrollView contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ width:'100%', maxWidth:560, alignSelf:'center', padding:16, gap:20, paddingBottom:32 }}>
      {children}
    </ScrollView>}
  </SafeAreaView>;
}
