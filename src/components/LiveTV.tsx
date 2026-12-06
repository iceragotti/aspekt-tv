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
  </View>;
}
