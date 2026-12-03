import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';

export type Debate = {
  post_id: string;
  host_id: string;
  question: string;
  summary: string | null;
  finished_at: string | null;
};
type Candidate = { id: string; body: string; state: string; visibility: string };

export function DebateCard({ debate, onOpenLive }: { debate?: Debate; onOpenLive?: () => void }) {
  if (!debate) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Frage zur Livesendung</Text>
      <Text style={styles.text}>{debate.question}</Text>
      {debate.finished_at ? (
        <>
          <Text style={styles.title}>Zusammenfassung</Text>
          <Text style={styles.text}>{debate.summary}</Text>
        </>
      ) : (
        <>
          <Text style={styles.text}>Weitere Fragen kannst du in den Kommentaren des Beitrags einreichen.</Text>
          {onOpenLive && <Action label="Zur Livesendung" onPress={onOpenLive} />}
        </>
      )}
    </View>
  );
}

function Action({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={[styles.button, disabled && styles.disabled]}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

export default function LiveDebate({ ownerId, staff }: { ownerId: string; staff: boolean }) {
  const [debate, setDebate] = useState<Debate | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [posts, setPosts] = useState<Candidate[] | null>(null);
  const [postId, setPostId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const alive = useRef(false);
  const lock = useRef(false);
  const generation = useRef(0);

  const load = useCallback(() => {
    const current = ++generation.current;
    return Promise.resolve(supabase.rpc('aspekt_live_debates')).then(result => {
      if (!alive.current || current !== generation.current) return;
      if (result.error || !Array.isArray(result.data)) {
        setDebate(null);
        setLoaded(false);
        return;
      }
      setDebate(result.data[0] ?? null);
      setLoaded(true);
    });
  }, []);

  const stopLoading = useCallback(() => {
    alive.current = false;
    generation.current++;
  }, []);

  useEffect(() => {
    alive.current = true;
    void load();
    const timer = setInterval(() => void load(), 10000);
    return () => {
      stopLoading();
      clearInterval(timer);
    };
  }, [load, ownerId, stopLoading]);

  async function change(action: 'select' | 'open' | 'finish') {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    try {
      if (action === 'select') {
        const result = await supabase.rpc('identity_social_post_mine');
        if (result.error || !Array.isArray(result.data)) throw new Error('posts');
        const candidates = result.data as Candidate[];
        setPosts(candidates.filter(post =>
          post.state === 'published' && post.visibility !== 'private' && post.body.trim()));
      } else {
        const result = action === 'open'
          ? await supabase.rpc('aspekt_live_debate_open', { p_post: postId, p_question: question.trim() })
          : await supabase.rpc('aspekt_live_debate_finish', { p_post: debate?.post_id, p_summary: summary.trim() });
        if (result.error) throw result.error;
        setPosts(null);
        setPostId(null);
        setQuestion('');
        setSummary('');
        setNotice(action === 'open' ? 'Livesendung mit Beitrag verknüpft.' : 'Zusammenfassung im Feed veröffentlicht.');
        await load();
      }
    } catch {
      setNotice('Die Aktion konnte gerade nicht ausgeführt werden.');
      await load();
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }

  return (
    <View style={styles.group}>
      {debate && <DebateCard debate={debate} />}
      {staff && loaded && !debate && (
        <View style={styles.group}>
          <Action label="Beitrag zur Livesendung auswählen" disabled={busy} onPress={() => void change('select')} />
          {posts?.length === 0 && <Text style={styles.text}>Veröffentliche zuerst einen Beitrag für Follower oder die Beta-Community.</Text>}
          {posts?.map(post => (
            <Pressable key={post.id} accessibilityRole="radio" aria-checked={postId === post.id}
              onPress={() => setPostId(post.id)} disabled={busy}
              style={[styles.card, postId === post.id && styles.selected]}>
              <Text style={styles.text} numberOfLines={2}>{post.body}</Text>
            </Pressable>
          ))}
          {postId && <>
            <TextInput accessibilityLabel="Frage zur Livesendung" style={styles.input} maxLength={300}
              value={question} onChangeText={setQuestion} editable={!busy} />
            <Action label="Livesendung verknüpfen" disabled={busy || !question.trim()} onPress={() => void change('open')} />
          </>}
        </View>
      )}
      {staff && debate?.host_id === ownerId && (
        <View style={styles.group}>
          <TextInput accessibilityLabel="Zusammenfassung zur Livesendung" style={styles.input} multiline maxLength={2000}
            value={summary} onChangeText={setSummary} editable={!busy} />
          <Action label="Sendung abschließen und Zusammenfassung veröffentlichen" disabled={busy || !summary.trim()}
            onPress={() => void change('finish')} />
        </View>
      )}
      {!!notice && <Text style={styles.text} accessibilityLiveRegion="polite">{notice}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  card: { backgroundColor: '#1c1c25', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#52525b', gap: 6 },
  selected: { borderColor: '#ff9ab0' },
  title: { color: '#ff9ab0', fontSize: 15, fontWeight: '700' },
  text: { color: '#e4e4e7', fontSize: 15 },
  input: { padding: 12, minHeight: 44, color: '#fff', borderWidth: 1, borderColor: '#52525b', borderRadius: 10 },
  button: { minHeight: 44, padding: 12, alignSelf: 'flex-start', borderRadius: 10, backgroundColor: '#881337' },
  disabled: { opacity: 0.4 },
});
