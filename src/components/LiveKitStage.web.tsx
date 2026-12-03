import React, { useEffect, useState } from 'react';
import { type Room, RoomEvent, Track } from 'livekit-client';
import { supabase } from '../lib/supabase';

const hand = 'aspekt.hand';
const accountId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function stageState(room: Room) {
  const local = room.localParticipant;
  return {
    raised: local.attributes[hand] === 'raised',
    invited: local.permissions?.canPublish === true,
    mic: local.isMicrophoneEnabled,
    guests: [...room.remoteParticipants.values()]
      .filter(peer => accountId.test(peer.identity)
        && (peer.attributes[hand] === 'raised' || peer.permissions?.canPublish))
      .map(peer => ({
        id: peer.identity,
        name: peer.name || 'ASPEKT Gast',
        invited: peer.permissions?.canPublish === true,
      })),
  };
}

export default function LiveKitStage({ room, moderator }: { room: Room; moderator: boolean }) {
  const [stage, setStage] = useState(() => stageState(room));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const refresh = () => setStage(stageState(room));
    const permissionsChanged = () => {
      refresh();
      const local = room.localParticipant;
      if (local.permissions?.canPublish) return;
      const microphone = local.getTrackPublication(Track.Source.Microphone)?.track;
      if (microphone) void local.unpublishTrack(microphone, true).catch(() => microphone.stop());
    };
    room.on(RoomEvent.ParticipantConnected, refresh)
      .on(RoomEvent.ParticipantDisconnected, refresh)
      .on(RoomEvent.ParticipantAttributesChanged, refresh)
      .on(RoomEvent.ParticipantPermissionsChanged, permissionsChanged)
      .on(RoomEvent.LocalTrackPublished, refresh)
      .on(RoomEvent.LocalTrackUnpublished, refresh)
      .on(RoomEvent.TrackMuted, refresh)
      .on(RoomEvent.TrackUnmuted, refresh);
    return () => {
      room.off(RoomEvent.ParticipantConnected, refresh)
        .off(RoomEvent.ParticipantDisconnected, refresh)
        .off(RoomEvent.ParticipantAttributesChanged, refresh)
        .off(RoomEvent.ParticipantPermissionsChanged, permissionsChanged)
        .off(RoomEvent.LocalTrackPublished, refresh)
        .off(RoomEvent.LocalTrackUnpublished, refresh)
        .off(RoomEvent.TrackMuted, refresh)
        .off(RoomEvent.TrackUnmuted, refresh);
    };
  }, [room]);

  async function change(operation: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await operation();
      setStage(stageState(room));
    } catch {
      setNotice('Die Aktion konnte gerade nicht ausgeführt werden.');
    } finally {
      setBusy(false);
    }
  }

  async function moderate(action: 'invite' | 'revoke', identity: string) {
    const result = await supabase.functions.invoke('aspekt-live-token', { body: { action, identity } });
    if (result.error) throw result.error;
  }

  return (
    <section aria-label="Sprecherbühne" style={{ color: '#e4e4e7', marginTop: 16 }}>
      <h3>Sprecherbühne</h3>
      {stage.invited ? (
        <>
          <p>Du bist ans Mikrofon eingeladen.</p>
          <button type="button" disabled={busy} onClick={() => void change(
            () => room.localParticipant.setMicrophoneEnabled(!stage.mic)
          )}>{stage.mic ? 'Mikrofon ausschalten' : 'Mikrofon einschalten'}</button>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={() => void change(
          () => room.localParticipant.setAttributes({ [hand]: stage.raised ? '' : 'raised' })
        )}>{stage.raised ? 'Hand senken' : 'Hand heben'}</button>
      )}
      {moderator && (
        <ul aria-label="Wortmeldungen">
          {stage.guests.map(guest => (
            <li key={guest.id}>
              {guest.name}{' '}
              <button type="button" disabled={busy} onClick={() => void change(
                () => moderate(guest.invited ? 'revoke' : 'invite', guest.id)
              )}>{guest.invited ? 'Freigabe entziehen' : 'Ans Mikrofon einladen'}</button>
            </li>
          ))}
        </ul>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
