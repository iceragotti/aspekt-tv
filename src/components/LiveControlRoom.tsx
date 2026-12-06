import type { Session } from '@supabase/supabase-js';
import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { aspectTheme } from '../aspectTheme';
import { liveBroadcastQuery, muxStreamIsOnline, type LiveBroadcast } from '../lib/liveBroadcast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { liveStyles as styles } from './liveStyles';

type Action = 'save' | 'publish' | 'end';

export default function LiveControlRoom() {
  const [session, setSession] = useState<Session | null>();
  const userId = session?.user.id;
  const [broadcast, setBroadcast] = useState<LiveBroadcast | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [title, setTitle] = useState('');
  const [playbackId, setPlaybackId] = useState('');
  const [reload, setReload] = useState(0);
  const requestKey = userId ? `${userId}:${reload}` : null;
  const [result, setResult] = useState<{ key: string; access: 'denied' | 'granted' | 'error' }>();
  const access = result && result.key === requestKey ? result.access : 'loading';
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId || !requestKey) return;
    let mounted = true;
    async function load(id: string, key: string) {
      try {
        const { data: producer, error: roleError } = await supabase.from('live_producers')
          .select('user_id').eq('user_id', id).maybeSingle();
        if (roleError) throw roleError;
        if (!mounted) return;
        if (!producer) {
          setResult({ key, access: 'denied' });
          return;
        }
        const { data, error } = await liveBroadcastQuery().single();
        if (error) throw error;
        if (!mounted) return;
        setBroadcast(data);
        setTitle(data.title);
        setPlaybackId(data.playback_id);
        setResult({ key, access: 'granted' });
      } catch {
        if (mounted) setResult({ key, access: 'error' });
      }
    }
    void load(userId, requestKey);
    return () => { mounted = false; };
  }, [userId, requestKey]);

  async function signIn() {
    setBusy(true);
    setNotice('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      setPassword('');
    } catch {
      setNotice('Die Anmeldung hat nicht geklappt. Prüfe deine Zugangsdaten und die Verbindung.');
    } finally {
      setBusy(false);
    }
  }

  async function update(action: Action) {
    if (!broadcast || busy) return;
    const cleanTitle = title.trim();
    const cleanId = playbackId.trim();
    if (action !== 'end' && (!cleanTitle || !/^[A-Za-z0-9]{1,128}$/.test(cleanId))) {
      setNotice('Gib einen Sendungstitel und die öffentliche Mux Playback ID ein.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      if (action === 'publish' && !(await muxStreamIsOnline(cleanId))) {
        setNotice('Mux liefert noch kein Livebild. Starte die Übertragung in OBS und prüfe die Playback ID.');
        return;
      }
      const { data, error } = await supabase.rpc('update_live_broadcast', {
        action,
        expected_revision: broadcast.revision,
        ...(action === 'end' ? {} : { new_title: cleanTitle, new_playback_id: cleanId }),
      });
      if (error?.code === 'PT409') {
        setNotice('Der Sendungsstatus wurde zwischenzeitlich geändert und wird neu geladen.');
        setReload((value) => value + 1);
        return;
      }
      if (error) throw error;
      setBroadcast(data);
      setTitle(data.title);
      setPlaybackId(data.playback_id);
      setNotice({
        save: 'Entwurf gespeichert.',
        publish: 'Livesendung freigegeben.',
        end: 'Freigabe beendet. Beende jetzt auch die Übertragung in OBS.',
      }[action]);
    } catch {
      setNotice('Die Aktion konnte nicht abgeschlossen werden. Prüfe die Verbindung und lade den Status neu.');
    } finally {
      setBusy(false);
    }
  }

  const button = (label: string, onPress: () => void, secondary = false, disabled = busy) => (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      style={[styles.primaryButton, secondary && styles.secondaryButton, disabled && styles.disabled]}
      onPress={onPress}>
      <Text style={styles.primaryText}>{label}</Text>
    </TouchableOpacity>
  );

  return <View style={styles.panel}>
    <Text style={styles.heading}>Live-Regie</Text>
    {!isSupabaseConfigured ? <Text style={styles.text}>Für die Live-Regie fehlt die Supabase-Konfiguration.</Text>
      : session === undefined ? <Text style={styles.text}>Anmeldung wird geprüft …</Text>
      : !session ? <>
        <Text style={styles.text}>Melde dich mit deinem freigeschalteten Redaktionskonto an.</Text>
        <TextInput style={styles.input} accessibilityLabel="E-Mail" placeholder="E-Mail"
          placeholderTextColor={aspectTheme.colors.textMuted} autoCapitalize="none" autoComplete="email"
          keyboardType="email-address" value={email} onChangeText={setEmail} />
        <TextInput style={styles.input} accessibilityLabel="Passwort" placeholder="Passwort"
          placeholderTextColor={aspectTheme.colors.textMuted} secureTextEntry autoComplete="current-password"
          value={password} onChangeText={setPassword} />
        {button('Bei der Live-Regie anmelden', () => void signIn(), false, busy || !email.trim() || !password)}
      </> : <>
        {access === 'loading' && <Text style={styles.text}>Live-Regie wird geladen …</Text>}
        {access === 'denied' && <Text style={styles.text}>Für dieses Konto ist die Live-Regie nicht freigeschaltet.</Text>}
        {access === 'error' && <Text style={styles.text}>Die Live-Regie konnte nicht geladen werden.</Text>}
        {access === 'granted' && broadcast && <>
          <Text style={styles.text}>In OBS unter Stream den Mux-RTMPS-Server und den Stream-Key aus dem Mux-Dashboard eintragen.</Text>
          <Text style={styles.text}>{broadcast.active ? 'Öffentlich freigegeben' : 'Entwurf · nicht öffentlich'}</Text>
          <Text style={styles.text}>Sendungstitel</Text>
          <TextInput style={styles.input} accessibilityLabel="Sendungstitel" value={title}
            maxLength={120} editable={!busy && !broadcast.active} onChangeText={setTitle} />
          <Text style={styles.text}>Öffentliche Mux Playback ID des Live-Streams</Text>
          <TextInput style={styles.input} accessibilityLabel="Mux Playback ID" value={playbackId}
            autoCapitalize="none" autoCorrect={false} maxLength={128}
            editable={!busy && !broadcast.active} onChangeText={setPlaybackId} />
          <View style={styles.actions}>
            {broadcast.active ? button('Livesendung beenden', () => void update('end')) : <>
              {button('Entwurf speichern', () => void update('save'), true)}
              {button('Livesendung freigeben', () => void update('publish'))}
            </>}
          </View>
        </>}
        <View style={styles.actions}>
          {button('Status neu laden', () => {
            setNotice('');
            setReload((value) => value + 1);
          }, true)}
          {button('Abmelden', () => {
            setNotice('');
            setBusy(true);
            void supabase.auth.signOut().then(({ error }) => {
              if (error) setNotice('Die Abmeldung ist fehlgeschlagen.');
            }).catch(() => setNotice('Die Abmeldung ist fehlgeschlagen.')).finally(() => setBusy(false));
          }, true)}
        </View>
      </>}
    {!!notice && <Text style={styles.text} accessibilityLiveRegion="polite">{notice}</Text>}
  </View>;
}
