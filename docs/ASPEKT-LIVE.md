# ASPEKT Live

ASPEKT Live ist über „Live TV“ in ASPEKT.TV und über „ASPEKT Live öffnen“
in der separaten Social-Web-App erreichbar, wenn der Staging-Zugang aktiviert
ist. Den Zuschauerchat können freigeschaltete Beta-Konten lesen. Zum Schreiben
ist ein Profil erforderlich. Pro Konto ist eine Nachricht alle zwei Sekunden
möglich.

Supabase Realtime aktualisiert den Chat nach neuen oder moderierten Nachrichten.
Die Leseregel berücksichtigt Beta-Status und beidseitige Blockierungen. Der
Client lädt den aktuellen Stand zusätzlich regelmäßig per RLS-geschützter
Abfrage. Freigeschaltete Mitglieder des Moderationsteams können den Text einer
Nachricht entfernen. Der Browsertest verwendet zwei getrennte Konten und prüft
Versand, Empfang und Entfernung.

## Videostream

`EXPO_PUBLIC_ASPEKT_LIVE_EMBED_URL` bezeichnet den öffentlichen HTTPS-Einbettungslink
des gewählten Videodienstes. Der Webplayer unterstützt Anbieter, die die
Einbettung im Browser zulassen. Der Wert gehört zur Build-Konfiguration und ist
öffentlich einsehbar. Streaming-Schlüssel oder Zugangstokens gehören daher
ausschließlich in die serverseitige Konfiguration des Anbieters.

Der Feature-Branch enthält die Zuschaueransicht. Ein Streaming-Konto, eine
Sendestrecke für Hosts und die Sprecherbühne sind offene Ausbauschritte. Die
Sprecherbühne benötigt einen Medienserver, der Mikrofonrechte pro Teilnehmer
erteilt und bei Entzug tatsächlich widerruft. Ein eingetragener Player-Link
allein stellt diese Funktion nicht bereit.

## Isolierte Probe der Sprecherbühne

`scripts/test-livekit-stage-local.mjs` verbindet drei getrennte
Chromium-Sitzungen mit einem lokalen LiveKit-Testserver. Es überprüft
Medienempfang anhand eingehender WebRTC-Pakete und ändert Teilnehmerrechte
über die Room-Service-API. Das Publikum erhält reine Leserechte. Der Gast
wird für das Mikrofon freigeschaltet und die Kamera bleibt gesperrt.
Beim Entzug verschwinden die Tonspur beim Zuschauer und die
Veröffentlichungsberechtigung auf dem Server. Ein neuer Sendeversuch
wird geprüft.

Für die isolierte Wiederholung verwendet der Test LiveKit Server 1.13.11,
`livekit-client` 2.26.2, `livekit-server-sdk` 2.20.1 und Playwright 1.58.2.
Den LiveKit-Entwicklungsserver an `127.0.0.1:7880` binden und
`rtc.enable_loopback_candidate: true` in seiner lokalen YAML setzen.
Diese lokale Entwicklungsinstanz ist ausschließlich für den Test gedacht.
Der Test bezieht die temporär installierten Module über folgende Variablen.

- `ASPEKT_LIVEKIT_SERVER_MODULE` zeigt auf `livekit-server-sdk/dist/index.js`.
- `ASPEKT_LIVEKIT_BROWSER_BUNDLE` zeigt auf `livekit-client/dist/livekit-client.umd.js`.
- `ASPEKT_PLAYWRIGHT_MODULE` zeigt auf `playwright/index.mjs`.
- `ASPEKT_CHROMIUM_PATH` kann einen lokalen Chromium-Browser angeben.

Dann `node scripts/test-livekit-stage-local.mjs` ausführen. Die Probe
verwendet synthetische Kamera und Mikrofon. Im angeschlossenen ASPEKT-Test
folgen OBS-Ingress, die Bedienung der Mikrofon-Einladungen über ASPEKT ID
und ein gemeinsamer Durchlauf mit dem Zuschauerchat. Der Chat hat bereits
einen separaten Browsertest.

## Direkter LiveKit-Zuschauerplayer im lokalen Test

Der Web-Build aktiviert den LiveKit-Player mit
`EXPO_PUBLIC_ASPEKT_LOCAL_LIVEKIT=true` am Browser-Origin
`http://127.0.0.1:4173`. Der bestehende Einbettungsplayer bleibt der
Standard für andere Builds. Die Supabase Edge Function
`aspekt-live-token` benötigt eine lokale Supabase-Instanz und die
expliziten Flags `ASPEKT_DISPOSABLE_LOCAL_CI=true` und
`ASPEKT_LOCAL_LIVEKIT_ENABLED=true`. Der Player verbindet sich
ausschließlich mit dem lokalen LiveKit-Entwicklungsserver auf Port 7880.

Die Function prüft den Supabase-Benutzer und seine Beta-Freigabe. Das für
fünf Minuten gültige Token bindet die ASPEKT-ID an
`aspekt-beta-rehearsal` und erlaubt das Empfangen von Bild und Ton.
Publizieren von Medien und Daten ist für Zuschauer gesperrt.

Der Chromium-Workflow startet eine synthetische Kamera und ein
synthetisches Mikrofon als Quelle. Er prüft die Ablehnung von Gästen und
noch nicht freigeschalteten Konten, Bild und Ton im ASPEKT-Player sowie
das Senden und Moderieren von Chatnachrichten während der Wiedergabe.
Beim Verlassen wird die Medienverbindung getrennt. Das LiveKit-Cloud-Projekt,
der OBS-Eingang und die Einladung ans Mikrofon sind außerhalb dieses
Player-Tests.

Der erste vollständige Durchlauf mit dem direkten Player war erfolgreich.
Das Testkonto empfing dekodiertes Video und abspielbares Audio, während der
Zuschauerchat weiterlief. Nach dem Verlassen verschwand die Videospur aus der
Ansicht. [Browsertest](https://github.com/iceragotti/aspekt-tv/actions/runs/47165918639)

## Sprecherbühne im lokalen ASPEKT-Player

Beim Beitritt startet jedes ASPEKT-Konto als Zuschauer. „Hand heben“ setzt
ein flüchtiges Attribut am eigenen LiveKit-Teilnehmer. Moderatoren sehen
die verbundenen Wortmeldungen und können eine Einladung aussprechen.
Der Server prüft Beta-Zugang und Moderationsrecht bei jeder Änderung.
Für eine Einladung prüft er zusätzlich, ob die Wortmeldung noch vorliegt
und das Konto für den Moderator sichtbar ist.

Eine Einladung erlaubt ausschließlich das Senden der Mikrofonspur und
schaltet das Mikrofon nicht automatisch ein. Der Gast startet es über
„Mikrofon einschalten“. „Freigabe entziehen“ nimmt das Senderecht am
LiveKit-Server zurück. Der Player räumt auch die lokale Spur auf.
Wortmeldungen gehören zur laufenden Raumverbindung und werden beim
Verlassen nicht gespeichert.

Für den lokalen CI-Test erreicht die Edge Function die Room-Service-API
über die private Docker-Bridge. Die Option
`ASPEKT_LOCAL_LIVEKIT_CONTROL_URL` akzeptiert ausschließlich lokale oder
private IPv4-Adressen auf Port 7880. Der Zuschauerplayer verbindet sich
weiterhin über Loopback. Die Rollen werden erst im laufenden Raum geändert.
Das beim Eintritt ausgegebene Zuschauertoken erhält keine Senderechte.

Der Browsertest deckt den Ablauf mit synthetischem Audio und getrennten
ASPEKT-Konten ab. Er prüft zusätzlich die Ablehnung einer Freigabe durch
Zuschauer und einer Einladung ohne Wortmeldung. Für den Einsatz in LiveKit
Cloud sind ein separater serverseitiger Schlüssel und ein Test im
bestätigten Staging erforderlich.

## Leitfrage und Zusammenfassung am Feed-Beitrag

Ein Moderator wählt unter ASPEKT Live einen eigenen veröffentlichten
Textbeitrag für bestätigte Follower oder die Beta-Community und gibt eine
Leitfrage ein. Der Feed zeigt die Frage am Beitrag und verlinkt auf die
Livesendung. Weitere Fragen lassen sich in der bestehenden Diskussion
einreichen.

Beim Abschluss veröffentlicht der Moderator eine kurze Zusammenfassung.
Sie bleibt am ursprünglichen Beitrag. Der Link zur laufenden Sendung
verschwindet. Es kann jeweils eine Sendung für die Beta geöffnet sein.

Frage und Zusammenfassung übernehmen serverseitig die aktuelle
Sichtbarkeit des Beitrags einschließlich Benutzerblockierungen. Beim
Löschen des Beitrags wird auch die Verknüpfung entfernt. Ein privater
Beitrag oder Entwurf kann beim Anlegen nicht ausgewählt werden.
Die Verknüpfung zeigt keine Aufzeichnung und startet den Medienserver
nicht. Start und Ende der OBS-Übertragung bleiben beim Gastgeber.

## Geschenk-Vorschau

Für eine eigenständige Web-Vorschau am Projektstart
`EXPO_PUBLIC_ASPEKT_GIFT_PREVIEW=true` setzen. Mit
`EXPO_PUBLIC_ASPEKT_GIFT_TEST=true` erscheint das Testgeschenk stattdessen
unter dem Player im regulären ASPEKT-Livebereich.

Die Vorschau in zwei Tabs desselben Browserprofils mit identischer URL öffnen.
In einem Tab **Geschenk senden** und dann **Testgeschenk senden** wählen. Die
Einblendung erscheint in beiden Tabs. Der Test synchronisiert nur Tabs desselben
Browserprofils und derselben Origin. Die 5,00 € sind ein Beispielpreis.
