# ASPEKT Social Core 2

Ausgangsbranch ist `feature/social-core-1` auf Commit
`88e8e7355ac2c68a761b3caa1547f2448d0f068e`. Die Änderungen liegen auf
`feature/social-core-2`.

## Ausgangslage und Änderungen

| Bereich | Verhalten |
| --- | --- |
| Feed | Der Conscious Feed in ASPEKT NEXT und die Beitragsansicht in ASPEKT ID verwenden denselben Editor. **Für dich** zeigt alle für das Konto sichtbaren veröffentlichten Beiträge. **Gefolgt** zeigt Beiträge von Profilen mit bestätigter Folgebeziehung. Beide Ansichten bleiben chronologisch und verwenden Veröffentlichungszeit und Beitrags-ID als gemeinsamen Cursor. |
| Text | Der Editor unterstützt private Entwürfe, Veröffentlichung, Bearbeitung und Löschung. Ein veröffentlichter Beitrag braucht Text oder freigegebene Medien. |
| Foto | Ein JPEG bis 5 MiB wird in den privaten Entwurfsbereich hochgeladen. Die vorhandene Bildverarbeitung prüft und bereinigt die Datei. Sobald der Status beim Aktualisieren als freigegeben erscheint, lässt sich ein Fotobeitrag auch ohne Bildunterschrift veröffentlichen. |
| Video | Ein Creator kann ein eigenes freigegebenes und veröffentlichtes Video aus seiner Bibliothek an einen Beitrag anhängen. Der Feed verwendet die vorhandenen Web- und Native-Player. Upload, Quarantäne, Transkodierung und Moderation erfolgen weiterhin im Creator Studio. Der Videokatalog hat einen eigenen Veröffentlichungsstatus. Ein privater Beitrag schützt seine Zuordnung zum Video und seinen Text. Das bereits veröffentlichte Video bleibt separat im Katalog verfügbar, bis es dort zurückgezogen wird. |
| Interaktionen | Der Client liest pro Seite eine Sammelantwort für Likes, Kommentare, Reposts, Lesezeichen, Medienstatus und Profilabzeichen. Nach Änderungen aktualisiert er den betroffenen Status gezielt. Beim Entfernen eines Lesezeichens bleibt die Sammlung geöffnet. Fotos und Videos lassen sich auch bei gespeicherten Beiträgen, Reposts und Beiträgen aus Benachrichtigungen öffnen. |
| Oberfläche | Die bestehenden Karten, Farben, Typografie, Sichtbarkeitsoptionen, Benachrichtigungen und Kommentarfunktionen werden weiterverwendet. |

## Zugriff und Kompatibilität

- Feed und Sammelantwort prüfen die bestehende Beitragsberechtigung auf dem
  Server. Sie berücksichtigt Beta-Onboarding, Beitrags- und Profilsichtbarkeit,
  bestätigte Follows und Blockierungen in beiden Richtungen. Der Client blendet
  den alten Feed bei Profil- oder Netzwerkänderungen in derselben App aus und
  lädt ihn neu. Änderungen aus anderen Sitzungen greifen bei der nächsten
  Serverabfrage.
- Supabase behält die bestehenden RLS-Grenzen für Tabellen und privaten Storage.
  Die neuen RPCs sind ausschließlich für `authenticated` ausführbar und
  verwenden einen fest gesetzten `search_path`. Rohbilder bleiben beim
  Eigentümer, der Client lädt bereinigte Bilder nur nach erfolgreicher
  serverseitiger Prüfung. Die Sammelantwort gibt für Videos ausschließlich die
  Kennung eines weiterhin freigegebenen Videos aus.
- Die Migration ergänzt eine nullable Videoverknüpfung. Bestehende Beitrags-IDs,
  Texte und Interaktionen werden übernommen. Die bisherigen RPC-Signaturen
  bleiben verfügbar. Der bisherige Speicher-RPC erhält vorhandene
  Videoanhänge bei Bearbeitung.
- Für lokale Integrationstests die Migration in einen frischen Supabase-Teststack
  laden. Für echte Medienwiedergabe gelten die bestehenden Opt-ins des lokalen
  Video-Workers und der Edge Function. Der Social-Bereich nutzt weiter die
  bestehende Staging-Freigabe.

## Prüfungen

- `social-core-quality.yml` und `identity-profile-integration.yml` prüfen jetzt
  auch `feature/social-core-2`. Die Integration verwendet einen temporären
  Supabase-Stack.
- `supabase/tests/identity_social_core_2.sql` prüft Feed-Filter, identische
  Veröffentlichungszeiten, private Beiträge, ausstehende Folgeanfragen,
  Blockierungen, gebündelte Interaktionen, Eigentümerschaft bei Videos,
  Widerruf, Medien ohne Text, alte Bearbeitungs-RPCs und anonyme Zugriffe.
- `scripts/test-identity-publishing-integration.mjs` prüft zusätzlich den
  Foto-ohne-Text-Ablauf und die Feed-Filter über die echten Supabase-APIs.
