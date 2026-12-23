import React, { useCallback, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { liveBroadcastQuery, muxStreamIsOnline, playbackUrl, type LiveBroadcast } from '../lib/liveBroadcast';
import { publicSupabase } from '../lib/supabase';
import LiveChat from './LiveChat';
import LivePlayer from './LivePlayer';
import { liveStyles as styles } from './liveStyles';

export default function LiveTV() {
  const [broadcast, setBroadcast] = useState<LiveBroadcast | null>(null);
  const [request, setRequest] = useState<'loading' | 'ready' | 'apiError' | 'providerError'>('loading');
  const [playingRevision, setPlayingRevision] = useState<number>();
  const [unavailable, setUnavailable] = useState(false);
  const onUnavailable = useCallback(() => setUnavailable(true), []);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController;
    async function refresh() {
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      let failure: 'apiError' | 'providerError' = 'apiError';
      try {
        const { data, error } = await liveBroadcastQuery(publicSupabase).eq('active', true)
          .abortSignal(controller.signal).maybeSingle();
        if (error) throw error;
        clearTimeout(timeout);
        if (!mounted) return;
        failure = 'providerError';
        const online = data && await muxStreamIsOnline(data.playback_id);
        if (!mounted) return;
        setBroadcast(online ? data : null);
        setRequest('ready');
        if (!online) {
          setPlayingRevision(undefined);
          setUnavailable(false);
        }
      } catch {
        if (!mounted) return;
        setBroadcast(null);
        setPlayingRevision(undefined);
        setUnavailable(false);
        setRequest(failure);
      } finally {
        clearTimeout(timeout);
        if (mounted) timer = setTimeout(refresh, 5000);
      }
    }
    void refresh();
    return () => {
      mounted = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const playing = !!broadcast && playingRevision === broadcast.revision && !unavailable;

  return <View style={styles.panel}>
    <Text style={styles.heading}>Live TV</Text>
    {request === 'loading' && <Text style={styles.text}>Live-Status wird geladen …</Text>}
    {request === 'apiError' && <Text style={styles.text} accessibilityLiveRegion="polite">
      Die Live-Freigabe konnte nicht abgerufen werden. Der Abruf wird wiederholt.
    </Text>}
    {request === 'providerError' && <Text style={styles.text} accessibilityLiveRegion="polite">
      Der Streaming-Anbieter ist derzeit nicht erreichbar. Der Abruf wird wiederholt.
    </Text>}
    {request === 'ready' && !broadcast && <Text style={styles.text} accessibilityLiveRegion="polite">
      Derzeit keine Livesendung
    </Text>}
    {broadcast && <>
      <Text style={styles.text}>{broadcast.title}</Text>
      {unavailable && <Text style={styles.text} accessibilityLiveRegion="polite">
        Der Livestream ist derzeit nicht verfügbar.
      </Text>}
      <LiveChat key={broadcast.revision} revision={broadcast.revision} playing={playing}>
      {playing
        ? <LivePlayer key={broadcast.revision} url={playbackUrl(broadcast.playback_id)} onUnavailable={onUnavailable} />
        : <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={() => {
          setUnavailable(false);
          setPlayingRevision(broadcast.revision);
        }}>
          <Text style={styles.primaryText}>{unavailable ? 'Erneut versuchen' : 'Livestream ansehen'}</Text>
        </TouchableOpacity>}
      </LiveChat>
    </>}
    <LiveGifts />
  </View>;
}

const gifts = [
  { icon: '👏', name: 'Applaus', coins: 5 },
  { icon: '💜', name: 'Herz', coins: 15 },
  { icon: '🌠', name: 'Sternschnuppe', coins: 30 },
  { icon: '🚀', name: 'Rakete', coins: 50 },
];
const budget = 100;
type GiftState = { selected: number | null; history: number[] };
const emptyGifts: GiftState = { selected: null, history: [] };
const totalCoins = (history: number[]) => history.reduce((sum, i) => sum + gifts[i].coins, 0);
function giftReducer(state: GiftState, action: number | 'confirm' | 'cancel' | 'reset'): GiftState {
  if (action === 'reset') return emptyGifts;
  if (action === 'cancel') return { ...state, selected: null };
  const id = action === 'confirm' ? state.selected : action;
  if (id === null || !gifts[id] || gifts[id].coins + totalCoins(state.history) > budget) return state;
  if (action === 'confirm') return { selected: null, history: [id, ...state.history] };
  return { ...state, selected: id };
}

function LiveGifts() {
  const [state, dispatch] = React.useReducer(giftReducer, emptyGifts);
  const [open, setOpen] = useState(false);
  const received = totalCoins(state.history);
  const balance = budget - received;
  const choice = state.selected === null ? null : gifts[state.selected];
  const last = gifts[state.history[0]];
  return <View style={{ marginTop: 16, padding: 16, backgroundColor: '#191622', borderColor: '#51405D', borderWidth: 1, borderRadius: 16, gap: 12 }}>
    <Text style={{ color: '#FDA4AF', fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>ASPEKT LIVE · SIMULATION</Text>
    <Text style={styles.heading}>Live-Geschenke</Text>
    <Text style={styles.text}>Probiere aus, wie du einen Creator unterstützen kannst. Nur auf diesem Gerät, ohne Geldwert, Kauf oder Auszahlung. Beim Verlassen von Live TV endet der Test.</Text>
    <Text style={{ color: '#FDE68A', fontSize: 18, fontWeight: '700' }}>{balance} Testmünzen verfügbar</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {gifts.map((g, i) => <TouchableOpacity key={g.name} accessibilityRole="button"
        accessibilityLabel={g.name + ', ' + g.coins + ' Testmünzen'}
        accessibilityState={{ selected: i === state.selected, disabled: g.coins > balance }}
        disabled={g.coins > balance} onPress={() => dispatch(i)}
        style={{ flexGrow: 1, flexBasis: 115, padding: 10, borderRadius: 12, alignItems: 'center', opacity: g.coins > balance ? 0.45 : 1, borderWidth: 1, borderColor: i === state.selected ? '#FDA4AF' : '#50495C', backgroundColor: i === state.selected ? '#502337' : '#262332' }}>
        <Text style={{ fontSize: 28 }}>{g.icon}</Text>
        <Text style={{ color: 'white', fontWeight: '700' }}>{g.name}</Text>
        <Text style={{ color: '#FDE68A' }}>{g.coins} Münzen</Text>
      </TouchableOpacity>)}
    </View>
    {choice && <>
      <Text style={styles.text}>{choice.icon} {choice.name} für {choice.coins} Testmünzen senden? Danach bleiben {balance - choice.coins}.</Text>
      <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={() => dispatch('confirm')}>
        <Text style={styles.primaryText}>Testgeschenk senden</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" style={{padding: 12}} onPress={() => dispatch('cancel')}><Text style={styles.text}>Abbrechen</Text></TouchableOpacity>
    </>}
    <Text accessibilityLiveRegion="polite" style={styles.text}>{last ? last.icon + ' ' + last.name + ' simuliert · ' + state.history.length + ' insgesamt' : 'Wähle ein Geschenk für die Testsendung.'}</Text>
    <Text style={{ color: '#E9D5FF', fontWeight: '700' }}>Creator-Ansicht · {received} Testmünzen erhalten</Text>
    {last && <>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:open}} style={{paddingVertical:12}} onPress={() => setOpen(!open)}><Text style={styles.text}>{open ? 'Verlauf schließen' : 'Verlauf anzeigen'}</Text></TouchableOpacity>
      {open && state.history.map((id,i) => <Text key={state.history.length-i} style={styles.text}>{gifts[id].icon} {gifts[id].name} · +{gifts[id].coins}</Text>)}
      <TouchableOpacity accessibilityRole="button" style={{paddingVertical:12}} onPress={() => {dispatch('reset');setOpen(false);}}><Text style={{color:'#FDA4AF'}}>Simulation zurücksetzen</Text></TouchableOpacity>
    </>}
  </View>;
}
