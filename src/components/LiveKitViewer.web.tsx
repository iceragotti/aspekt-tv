import React, { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, type RemoteTrack } from 'livekit-client';
import { supabase } from '../lib/supabase';
import LiveKitStage from './LiveKitStage.web';

export default function LiveKitViewer() {
  const room = useRef<Room | null>(null);
  const media = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'idle' | 'connecting' | 'watching' | 'error'>('idle');
  const [stage, setStage] = useState<{ room: Room; moderator: boolean } | null>(null);
  const [soundBlocked, setSoundBlocked] = useState(false);

  useEffect(() => () => {
    const current = room.current;
    room.current = null;
    if (current) void current.disconnect();
  }, []);

  async function watch() {
    if (room.current) return;
    const player = new Room();
    room.current = player;
    setState('connecting');
    setSoundBlocked(false);
    const attached = new Map<RemoteTrack, HTMLMediaElement>();
    function detach(track: RemoteTrack) {
      const element = attached.get(track);
      if (element) {
        track.detach(element);
        element.remove();
        attached.delete(track);
      }
    }
    player.on(RoomEvent.TrackSubscribed, track => {
      if (room.current !== player || !media.current || attached.has(track)) return;
      const element = track.attach();
      element.autoplay = true;
      if (element instanceof HTMLVideoElement) {
        element.playsInline = true;
        element.style.width = '100%';
        element.style.maxHeight = '480px';
        element.setAttribute('aria-label', 'Livebild');
      }
      attached.set(track, element);
      media.current.append(element);
    });
    player.on(RoomEvent.TrackUnsubscribed, detach);
    player.on(RoomEvent.AudioPlaybackStatusChanged, () => {
      if (room.current === player) setSoundBlocked(!player.canPlaybackAudio);
    });
    player.on(RoomEvent.Disconnected, () => {
      for (const track of attached.keys()) detach(track);
      if (room.current === player) {
        room.current = null;
        setStage(null);
        setState('idle');
      }
    });
    try {
      const result = await supabase.functions.invoke<{ url: string; token: string; moderator: boolean }>('aspekt-live-token', { body: { action: 'join' } });
      if (room.current !== player) return;
      if (result.error || result.data?.url !== 'ws://127.0.0.1:7880' || !result.data.token) {
        throw new Error('Live access unavailable');
      }
      await player.connect(result.data.url, result.data.token);
      if (room.current !== player) {
        await player.disconnect();
        return;
      }
      setStage({ room: player, moderator: result.data.moderator === true });
      setState('watching');
    } catch {
      if (room.current === player) {
        room.current = null;
        setState('error');
      }
      await player.disconnect();
    }
  }

  return (
    <section aria-label="ASPEKT Live-Player">
      <div ref={media} />
      {state === 'watching' ? <>
        <button onClick={() => void room.current?.disconnect()}>Livestream verlassen</button>
        {soundBlocked && (
          <button onClick={() => void room.current?.startAudio().catch(() => setSoundBlocked(true))}>
            Ton aktivieren
          </button>
        )}
      </> : (
        <button onClick={() => void watch()} disabled={state === 'connecting'}>Livestream ansehen</button>
      )}
      {stage && <LiveKitStage room={stage.room} moderator={stage.moderator} />}
      <p role="status" style={{ color: '#e4e4e7' }}>
        {state === 'watching' ? 'Mit dem Livestream verbunden.'
          : state === 'connecting' ? 'Verbindung wird aufgebaut …'
          : state === 'error' ? 'Livestream derzeit nicht verfügbar.' : ''}
      </p>
    </section>
  );
}
