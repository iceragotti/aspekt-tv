import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import LiveStreamPlayer from './LiveStreamPlayer';
import LiveDebate from './LiveDebate';
import LiveGift from './LiveGift';
import { supabase } from '../lib/supabase';

type Message = { id: number; author_name: string; body: string };

export default function AspektLive({ ownerId }: { ownerId: string | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [staff, setStaff] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [connected, setConnected] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const mutating = useRef(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!ownerId) return;
    let active = true;
    let newestRequest = 0;
    async function refresh() {
      const current = ++newestRequest;
      const gate = await supabase.rpc('beta_is_onboarded');
      if (!active || current !== newestRequest) return;
      if (gate.error || gate.data !== true) {
        setAllowed(false);
        setMessages([]);
        return;
      }
      const result = await supabase.from('aspekt_live_messages')
        .select('id,author_name,body').neq('body', '').order('id', { ascending: false }).limit(50);
      if (!active || current !== newestRequest) return;
      setAllowed(!result.error);
      setMessages(result.error ? [] : [...result.data].reverse());
    }
    const channel = supabase.channel('aspekt-live-chat', { config: { private: true } })
      .on('broadcast', { event: 'changed' }, () => void refresh())
      .subscribe(status => {
        if (!active) return;
        setConnected(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') void refresh();
      });
    void refresh();
    void supabase.rpc('trust_is_staff').then(result => {
      if (active) setStaff(!result.error && result.data === true);
    });
    const timer = setInterval(() => void refresh(), 10000);
    return () => {
      active = false;
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [ownerId]);

  async function mutate(removeId?: number) {
    if (!allowed || mutating.current || (removeId === undefined && !text.trim())) return;
    mutating.current = true;
    setBusy(true);
    setNotice('');
    try {
      const result = removeId === undefined
        ? await supabase.rpc('aspekt_live_chat_send', { p_body: text.trim() })
        : await supabase.rpc('aspekt_live_chat_remove', { p_id: removeId });
      if (result.error) {
        setNotice(result.error.code === 'P0001'
          ? 'Bitte warte einen Moment bis zur nächsten Nachricht.'
          : 'Die Änderung konnte nicht gespeichert werden.');
        return;
      }
      if (removeId === undefined) setText('');
      else setMessages(old => old.filter(message => message.id !== removeId));
    } catch {
      setNotice('Die Änderung konnte nicht gespeichert werden.');
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>ASPEKT Live</Text>
      {allowed && ownerId && <LiveDebate key={ownerId} ownerId={ownerId} staff={staff} />}
      {allowed && <LiveStreamPlayer />}
      {allowed && process.env.EXPO_PUBLIC_ASPEKT_GIFT_TEST === 'true' && <LiveGift />}
      <Text accessibilityRole="header" style={styles.title}>Zuschauerchat</Text>
      {!ownerId ? <Text style={styles.text}>Melde dich für den Chat mit deiner ASPEKT ID an.</Text>
        : !allowed ? <Text style={styles.text}>Der Chat ist derzeit für dein Konto nicht verfügbar.</Text>
        : <>
          <Text style={styles.text}>{connected ? 'Echtzeit verbunden' : 'Verbindung wird aufgebaut · Chat aktualisiert sich automatisch'}</Text>
          {messages.map(message => (
            <View key={message.id} style={styles.message}>
              <Text style={styles.author}>{message.author_name}</Text>
              <Text style={styles.text}>{message.body}</Text>
              {staff && (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void mutate(message.id)} style={styles.button}>
                  <Text style={styles.text}>Nachricht entfernen</Text>
                </Pressable>
              )}
            </View>
          ))}
          <TextInput
            accessibilityLabel="Chatnachricht"
            value={text}
            onChangeText={setText}
            editable={!busy}
            maxLength={500}
            placeholder="Nachricht schreiben"
            placeholderTextColor="#a1a1aa"
            style={styles.input}
          />
          <Pressable accessibilityRole="button" disabled={busy || !text.trim()} onPress={() => void mutate()} style={styles.button}>
            <Text style={styles.text}>Nachricht senden</Text>
          </Pressable>
        </>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={styles.text}>{notice}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 16, gap: 12, borderRadius: 18, backgroundColor: '#17171d' },
  title: { color: '#fff', fontSize: 20, fontWeight: '700' },
  text: { color: '#e4e4e7', fontSize: 15 },
  author: { color: '#ff9ab0', fontWeight: '700' },
  message: { borderBottomWidth: 1, borderColor: '#303039', paddingVertical: 8, gap: 5 },
  input: { padding: 12, minHeight: 44, color: '#fff', borderWidth: 1, borderColor: '#52525b', borderRadius: 10 },
  button: { minHeight: 44, padding: 12, alignSelf: 'flex-start', borderRadius: 10, backgroundColor: '#881337' },
});
