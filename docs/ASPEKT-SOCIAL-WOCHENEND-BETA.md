# ASPEKT Social · geschlossene Web-Beta

**Zieltermin:** 5.–6. Dezember 2026. **Vorgesehene Adresse:** `social.aspekt.tv`.

## Umfang

Die mobile Web-App enthält ASPEKT ID, den Beitragseditor und die beiden
Feed-Ansichten aus Social Core 2. Dazu gehören Text, geprüfte JPEGs,
freigegebene Videoanhänge, Folgen, Likes, Kommentare, Reposts, Lesezeichen
und Blockierungen. Kurzvideo-Feed, Stories und private Nachrichten gehören
zur späteren Plattform-Erweiterung.

## Separater Web-Build

`EXPO_PUBLIC_SOCIAL_BETA=true` wählt den eigenständigen Einstieg.
Der Standard-Build von ASPEKT.TV verwendet weiterhin den bisherigen Einstieg.
Für den isolierten Test gelten die vorhandenen Staging-Variablen
`EXPO_PUBLIC_VIDEO_STAGING=true`, `EXPO_PUBLIC_SUPABASE_URL` und
`EXPO_PUBLIC_SUPABASE_ANON_KEY`. Die neue App verwendet die gleichen
Konten innerhalb des jeweils konfigurierten Supabase-Projekts.
Staging-Konten müssen im Staging-Projekt angelegt und freigeschaltet werden.
Admin- und Datenbankzugänge gehören in den serverseitigen Betrieb.

Der Workflow für die isolierte Integration baut die eigenständige Variante
und prüft sie mit zwei Testkonten in Chromium. Die Testdienste laufen auf
Loopback und werden nach dem Test heruntergefahren.

## Übergang zur eingeladenen Beta

1. Das Web-Hosting für `social.aspekt.tv` und das separat betriebene
   Supabase-Staging-Projekt eindeutig zuordnen. Den Web-Build ausschließlich
   an dieses Projekt binden.
2. Auf Staging mit zwei Testkonten Anmeldung, Freischaltung, Sichtbarkeit,
   Uploads und Kontosperren prüfen. Für Fotos muss der Bild-Worker in der
   Zielumgebung tatsächlich laufen. Der vorhandene Video-Playback-Endpunkt ist
   auf eine lokale Testumgebung begrenzt. Die Videoanzeige im gehosteten
   Testbetrieb erst nach einer separaten Freigabe und Prüfung zusagen.
3. Das Web-Angebot per HTTPS prüfen und den zugelassenen Testkreis
   freischalten. Für die erste Runde einen Kontakt für Fehlermeldungen nennen.
   Bei Bedarf die betroffenen Testkonten in Staging sperren oder den separaten
   Web-Build zurückziehen.

Der Branch ist die Grundlage für den Start. Der Build allein schaltet die
Subdomain und die Beta-Konten nicht frei.
