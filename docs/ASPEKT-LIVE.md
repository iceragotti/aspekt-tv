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
