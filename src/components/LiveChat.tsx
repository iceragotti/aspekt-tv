import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { aspectTheme } from '../aspectTheme';
import { publicSupabase, supabase } from '../lib/supabase';
import { liveStyles } from './liveStyles';

type Message = { id: string; author_label: string; body: string };
type Moderation = 'delete' | 'mute';

export default function LiveChat({ revision, playing, children }: {
  revision: number;
  playing: boolean;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatError, setChatError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [viewer, setViewer] = useState<string | null>(null);
  const [producer, setProducer] = useState<string | null>(null);
  const canModerate = viewer !== null && viewer === producer;
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setViewer(session?.user.id ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!viewer) return;
    const controller = new AbortController();
    void supabase.from('live_producers').select('user_id').eq('user_id', viewer)
      .abortSignal(controller.signal).maybeSingle().then(({ data }) => {
        if (!controller.signal.aborted) setProducer(data?.user_id ?? null);
      });
    return () => controller.abort();
  }, [viewer]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController;
    async function read() {
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      try {
        const { data, error } = await publicSupabase.rpc('read_live_chat', { send_revision: revision })
          .abortSignal(controller.signal);
        if (!mounted) return;
        if (error) {
          setChatError(true);
        } else {
          setChatError(false);
          setMessages((data as Message[]).slice().reverse());
        }
      } catch {
        if (mounted) setChatError(true);
      } finally {
        clearTimeout(timeout);
        if (mounted) timer = setTimeout(read, 1500);
      }
    }
    let mounted = true;
    void read();
    return () => {
      mounted = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [revision, refresh]);

  async function submit() {
    const text = message.trim();
    if (!viewer || busy || !text) return;
    setBusy(true);
    setNotice('');
    try {
      const { error } = await supabase.rpc('send_live_chat', { send_revision: revision, message_text: text });
      if (error) {
        setNotice({
          PT403: 'Du wurdest für diese Sendung stummgeschaltet.',
          PT409: 'Diese Sendung ist beendet.',
          PT429: 'Warte kurz, bevor du erneut schreibst.',
        }[error.code] ?? 'Die Nachricht konnte nicht gesendet werden.');
        return;
      }
      setMessage('');
      setRefresh((value) => value + 1);
    } catch {
      setNotice('Die Nachricht konnte nicht gesendet werden.');
    } finally {
      setBusy(false);
    }
  }

  async function moderate(id: string, action: Moderation) {
    if (!canModerate || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const { error } = await supabase.rpc('moderate_live_chat', {
        send_revision: revision, message_id: id, action,
      });
      if (error) throw error;
      setNotice(action === 'mute' ? 'Zuschauer für diese Sendung stummgeschaltet.' : 'Nachricht gelöscht.');
      setRefresh((value) => value + 1);
    } catch {
      setNotice('Die Moderationsaktion konnte nicht ausgeführt werden.');
    } finally {
      setBusy(false);
    }
  }

  async function signIn() {
    setBusy(true);
    setNotice('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      setLogin(false);
      setPassword('');
    } catch {
      setNotice('Anmeldung fehlgeschlagen. Prüfe deine Zugangsdaten.');
    } finally {
      setBusy(false);
    }
  }

  const overlay = compact && playing;
  return <View style={[styles.layout, !compact && styles.desktop]}>
    <View style={styles.player}>
      {children}
      {overlay && <View pointerEvents="none" style={styles.overlay}>
        {messages.slice(-3).map((item) => <Text key={item.id} numberOfLines={2} style={styles.bubble}>
          <Text style={styles.author}>{item.author_label} </Text>{item.body}
        </Text>)}
      </View>}
    </View>
    <View style={[styles.chat, !compact && styles.desktopChat]}>
      <Text style={liveStyles.heading}>Live-Chat</Text>
      {chatError && <Text style={liveStyles.text} accessibilityLiveRegion="polite">
        Der Live-Chat konnte nicht geladen werden. Der Abruf wird wiederholt.
      </Text>}
      {!messages.length && !chatError && <Text style={liveStyles.text}>Noch keine Nachrichten</Text>}
      {(!overlay || canModerate) && !!messages.length && <ScrollView
        ref={list} nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.list}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
        {messages.map((item) => <View key={item.id} style={styles.entry}>
          <Text style={styles.bubble}><Text style={styles.author}>{item.author_label} </Text>{item.body}</Text>
          {canModerate && <View style={liveStyles.actions}>
            <TouchableOpacity disabled={busy} accessibilityRole="button"
              accessibilityLabel={`Nachricht von ${item.author_label} löschen`}
              onPress={() => void moderate(item.id, 'delete')} style={styles.moderation}>
              <Text style={liveStyles.primaryText}>Löschen</Text>
            </TouchableOpacity>
            <TouchableOpacity disabled={busy} accessibilityRole="button"
              accessibilityLabel={`${item.author_label} stummschalten`}
              onPress={() => void moderate(item.id, 'mute')} style={styles.moderation}>
              <Text style={liveStyles.primaryText}>Stummschalten</Text>
            </TouchableOpacity>
          </View>}
        </View>)}
      </ScrollView>}
      {viewer ? <>
        <TextInput value={message} onChangeText={setMessage} maxLength={300} editable={!busy}
          accessibilityLabel="Chatnachricht" placeholder="Nachricht schreiben"
          placeholderTextColor={aspectTheme.colors.textMuted} style={liveStyles.input} />
        <TouchableOpacity accessibilityRole="button" disabled={busy || !message.trim()}
          style={[liveStyles.primaryButton, (busy || !message.trim()) && liveStyles.disabled]}
          onPress={() => void submit()}>
          <Text style={liveStyles.primaryText}>Senden</Text>
        </TouchableOpacity>
      </> : login ? <>
        <TextInput accessibilityLabel="E-Mail" placeholder="E-Mail" value={email} onChangeText={setEmail}
          keyboardType="email-address" autoComplete="email" autoCapitalize="none"
          placeholderTextColor={aspectTheme.colors.textMuted} style={liveStyles.input} />
        <TextInput accessibilityLabel="Passwort" placeholder="Passwort" value={password}
          onChangeText={setPassword} secureTextEntry autoComplete="current-password"
          placeholderTextColor={aspectTheme.colors.textMuted} style={liveStyles.input} />
        <TouchableOpacity accessibilityRole="button" disabled={busy || !email.trim() || !password}
          onPress={() => void signIn()} style={liveStyles.primaryButton}>
          <Text style={liveStyles.primaryText}>Anmelden</Text>
        </TouchableOpacity>
      </> : <TouchableOpacity accessibilityRole="button" onPress={() => setLogin(true)} style={liveStyles.primaryButton}>
        <Text style={liveStyles.primaryText}>Zum Schreiben anmelden</Text>
      </TouchableOpacity>}
      {!!notice && <Text style={liveStyles.text} accessibilityLiveRegion="polite">{notice}</Text>}
    </View>
  </View>;
}

const { colors, radius, spacing } = aspectTheme;
const styles = StyleSheet.create({
  layout: { gap: spacing.md },
  desktop: { flexDirection: 'row', alignItems: 'flex-start' },
  player: { flex: 1, minWidth: 0 },
  chat: { gap: spacing.sm },
  desktopChat: { width: '35%', maxWidth: 380 },
  overlay: { position: 'absolute', bottom: 42, left: spacing.sm, right: spacing.md, gap: spacing.xxs },
  list: { maxHeight: 290 },
  entry: { marginBottom: spacing.xxs },
  bubble: {
    color: colors.textPrimary, backgroundColor: 'rgba(0, 0, 0, 0.78)', alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs, borderRadius: radius.sm,
  },
  author: { color: colors.accentText, fontWeight: '700' },
  moderation: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
});
