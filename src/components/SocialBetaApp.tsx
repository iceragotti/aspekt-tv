import React, { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AspektLive from './AspektLive';
import IdentityCenter from './IdentityCenter';
import IdentityPostComposer from './IdentityPostComposer';
import NativeAuthCallbackBridge from '../lib/NativeAuthCallbackBridge';
import { aspectTheme } from '../aspectTheme';
import { privateVideoEnabled } from '../lib/privateVideo';

const { colors } = aspectTheme;

export default function SocialBetaApp() {
  const [showLive, setShowLive] = useState(false);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [feedRevision, setFeedRevision] = useState(0);

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <NativeAuthCallbackBridge />
      <View style={styles.topbar}>
        <Text accessibilityRole="header" style={styles.brand}>
          ASPEKT <Text style={styles.accent}>Social</Text>
        </Text>
        {privateVideoEnabled && (
          <IdentityCenter
            onOwnerChange={setOwnerId}
            onSocialChanged={() => setFeedRevision(value => value + 1)}
            showPosts={false}
          />
        )}
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.content}>
          {privateVideoEnabled && (
            <Pressable accessibilityRole="button" onPress={() => setShowLive(value => !value)} style={styles.navigation}>
              <Text style={styles.text}>{showLive ? 'Zum Feed' : 'ASPEKT Live öffnen'}</Text>
            </Pressable>
          )}
          {showLive && privateVideoEnabled ? (
            <AspektLive key={ownerId ?? 'guest'} ownerId={ownerId} />
          ) : privateVideoEnabled && ownerId ? (
            <IdentityPostComposer key={ownerId} ownerId={ownerId} feedRevision={feedRevision} onOpenLive={() => setShowLive(true)} />
          ) : (
            <View style={styles.panel}>
              <Text accessibilityRole="header" style={styles.heading}>Geschlossene Beta</Text>
              <Text style={styles.text}>
                {privateVideoEnabled
                  ? 'Melde dich mit deiner freigeschalteten ASPEKT ID an.'
                  : 'Der Beta-Zugang ist für diese Umgebung noch nicht eingerichtet.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#111114' },
  topbar: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  brand: { color: colors.textPrimary, fontSize: 24, fontWeight: '800' },
  accent: { color: colors.accentText },
  scroll: { paddingHorizontal: 16, paddingBottom: 32, alignItems: 'center' },
  content: { width: '100%', maxWidth: 720, gap: 12 },
  navigation: { alignSelf: 'flex-start', padding: 12, minHeight: 44, borderRadius: 10, backgroundColor: colors.accentSoft },
  panel: {
    gap: 8,
    backgroundColor: '#17171d',
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
  },
  heading: { color: colors.textPrimary, fontSize: 20, fontWeight: '700' },
  text: { color: colors.textSecondary, fontSize: 16, lineHeight: 24 },
});
