# Live-Regie in ASPEKT NEXT

## Supabase und Veröffentlichung

1. Im Supabase-Projekt der Zielumgebung die Migration `20261206110000_live_broadcast.sql` anwenden. Sie legt eine leere Sendung, die Berechtigungen und die API an. Danach `20261206120000_live_chat.sql` für den Sendungs-Chat anwenden.
2. Im Supabase-Dashboard unter **Authentication → Users** ein Redaktionskonto mit E-Mail und Passwort anlegen oder ein bestehendes Konto verwenden. Die Benutzer-ID in der Tabelle `public.live_producers` hinterlegen.

   ```sql
   insert into public.live_producers (user_id)
   values ('HIER-DIE-BENUTZER-UUID-EINTRAGEN');
   ```

3. Vor dem Web-Build der Zielumgebung `EXPO_PUBLIC_SUPABASE_URL` und `EXPO_PUBLIC_SUPABASE_ANON_KEY` auf dasselbe Supabase-Projekt setzen. Hier gehört der öffentliche Anon-/Publishable-Key hinein. Die Berechtigungen gelten direkt in der Datenbank. Die Demo-Rollen im Redaktionsbereich ändern diese Berechtigungen nicht.
4. Die App aus dem Branch `aspekt-next` bereitstellen. Auf **Live TV** muss vor der ersten Sendung „Derzeit keine Livesendung“ erscheinen.

## OBS Studio und Mux

1. In Mux Video einen **Live Stream** mit öffentlicher Playback Policy einrichten. Die **Playback ID des Live-Streams** aus Mux kopieren.
2. In OBS unter **Einstellungen → Stream** den Dienst **Benutzerdefiniert** auswählen. Den RTMPS-Server und den Stream-Key aus Mux übernehmen. Den Stream-Key ausschließlich in OBS bzw. einem Passwortmanager hinterlegen.
3. In ASPEKT NEXT **Redaktion → Live-Regie** öffnen. Mit dem freigeschalteten Konto anmelden, den Sendungstitel und die öffentliche Mux Playback ID eintragen. Mit **Entwurf speichern** lässt sich die Konfiguration vorbereiten.
4. In OBS **Streaming starten** auswählen. Sobald Mux das Livebild liefert, in der Live-Regie **Livesendung freigeben** auswählen. In einem separaten Browserfenster unter **Live TV → Livestream ansehen** Bild und Ton kontrollieren.
5. In der Live-Regie **Livesendung beenden** und anschließend den Stream in OBS stoppen. Die App aktualisiert den Status automatisch. Das Beenden in der App nimmt den Player aus ASPEKT NEXT. OBS stoppt den Upload zu Mux. Eine öffentliche Mux Playback ID ist während einer Übertragung direkt beim Anbieter abspielbar.

[Mux-Anleitung für Livestreams](https://www.mux.com/docs/guides/start-live-streaming)

## Sendungs-Chat

Der öffentliche Chat erscheint unter **Live TV** zusammen mit der freigegebenen Sendung. Gäste können lesen und mit einem bestehenden ASPEKT-Konto schreiben. Die Anzeige verwendet pro Sendung ein öffentliches Zuschauerpseudonym. Freigeschaltete Produzenten können unter **Live TV** Nachrichten löschen und einzelne Zuschauer für die laufende Sendung stummschalten. Beim Ende der Freigabe schließt der Chat. Die nächste Freigabe eröffnet einen neuen Chat. Die Direktnachrichten bleiben im bisherigen Chat erreichbar.
