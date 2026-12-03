import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const url = 'http://127.0.0.1:54321';
const app = 'http://127.0.0.1:4173';
assert.equal(process.env.SUPABASE_URL, url);
const { chromium, expect } = await import(pathToFileURL(process.env.ASPEKT_PLAYWRIGHT_MODULE));
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const sql = input => execFileSync('docker', [
  'exec', '-i', 'supabase_db_identity-profile-ci', 'psql', '-X', '-U',
  'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1',
], { input, stdio: ['pipe', 'pipe', 'pipe'] });

async function ok(request) {
  const { data, error } = await request;
  assert.equal(error, null, error?.message);
  return data;
}

const suffix = randomUUID().slice(0, 8);
const password = 'Disposable-social-ui-92!';
async function seed(label, visibility) {
  const username = `ui_${label}_${suffix}`;
  const email = username + '@example.invalid';
  const { user } = await ok(admin.auth.admin.createUser({ email, password, email_confirm: true }));
  assert.match(user.id, /^[0-9a-f-]{36}$/);
  sql(`
    insert into beta_security.members(user_id,state,approved_at,approved_by)
      values ('${user.id}','approved',now(),'${user.id}');
    insert into public.identity_profiles(owner_id,username,display_name,visibility)
      values ('${user.id}','${username}','${username}','${visibility}');
  `);
  return { id: user.id, username, email };
}

const author = await seed('author', 'private');
const reader = await seed('reader', 'beta');
sql(`insert into public.trust_staff(user_id) values ('${author.id}');`);
const videoId = randomUUID();
const asset = videoId + '/' + randomUUID() + '.mp4';
const videoTitle = 'Freigegebenes Browsertestvideo';
await ok(admin.storage.from('aspekt-video-processed').upload(
  asset, readFileSync(process.env.ASPEKT_VIDEO_FIXTURE), { contentType: 'video/mp4' },
));
sql(`
  insert into public.video_channels(owner_id,handle,display_name)
    values ('${author.id}','${author.username}','Testkanal');
  insert into public.video_review(id,owner_id,object_path,validated_at,state,processed_path)
    values ('${videoId}','${author.id}','${author.id}/${randomUUID()}.mp4',now(),'approved','${asset}');
  insert into public.video_metadata(review_id,owner_id,title,kind)
    values ('${videoId}','${author.id}','${videoTitle}','video');
  insert into public.video_publications(review_id,published_by) values ('${videoId}','${reader.id}');
`);

const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--allow-loopback-in-peer-connection'],
});
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page, name) => page.getByRole('tab', { name, exact: true });
const text = (page, value) => page.getByText(value, { exact: true });
const card = (page, value) => text(page, value).locator('..');
const authorPost = 'ASPEKT · nur für bestätigte Follower';
const privatePost = 'ASPEKT · privater Kontrollbeitrag';
const readerPost = 'ASPEKT · sichtbarer Communitybeitrag';
const comment = 'Browser-Kommentar von Konto B';
const quote = 'Browser-Zitat von Konto B';
async function refresh(page) {
  const update = button(page, 'Aktualisieren');
  const response = page.waitForResponse(r => r.url() === url + '/rest/v1/rpc/identity_social_feed');
  await update.click();
  assert.ok((await response).ok());
  await expect(update).toBeEnabled();
}
const composer = page => button(page, /^Was bewegt dich gerade\?/).click();
const chooseVisibility = (page, name) => page.getByRole('radio', { name }).click();

async function login(account) {
  const page = await browser.newPage();
  await page.goto(app);
  await expect(page.getByRole('heading', { name: 'ASPEKT Social' })).toBeVisible();
  await button(page, 'ASPEKT ID').click();
  await page.getByLabel('E-Mail', { exact: true }).fill(account.email);
  await page.getByLabel('Passwort', { exact: true }).fill(password);
  await button(page, 'Anmelden').click();
  await expect(page.getByText('E-Mail-Adresse bestätigt.', { exact: true })).toBeVisible();
  await button(page, 'Schließen / als Gast weiter').click();
  await expect(tab(page, 'Für dich')).toHaveAttribute('aria-selected', 'true');
  await expect(button(page, 'Reposts und Zitate entdecken')).toBeEnabled();
  return page;
}

async function publishText(page, body, visibility) {
  await composer(page);
  await page.getByLabel('Beitragstext').fill(body);
  await chooseVisibility(page, visibility);
  await button(page, 'Veröffentlichen').click();
  await expect(text(page, body)).toBeVisible();
}

async function network(page, account) {
  await button(page, 'Mein Konto').click();
  await expect(page.getByText(/^\d+ Follower · \d+ Gefolgt$/)).toBeVisible();
  const search = page.getByLabel('Benutzername suchen');
  await search.click();
  await search.pressSequentially(account.username);
  await expect(search).toHaveValue(account.username);
  await expect(button(page, 'Suchen')).toBeEnabled();
  await button(page, 'Suchen').click();
}

try {
  const a = await login(author);
  const b = await login(reader);
  await publishText(a, authorPost, /Bestätigte Follower/);
  await publishText(a, privatePost, /Nur ich/);
  await publishText(b, readerPost, /Beta-Community/);
  await refresh(b);
  await expect(text(b, readerPost)).toBeVisible();
  await expect(text(b, authorPost)).toHaveCount(0);
  await network(b, author);
  await button(b, 'Folgeanfrage senden').click();
  await expect(button(b, 'Anfrage zurückziehen')).toBeVisible();
  await button(b, 'Schließen / als Gast weiter').click();
  await tab(b, 'Gefolgt').click();
  await expect(tab(b, 'Gefolgt')).toHaveAttribute('aria-selected', 'true');
  await expect(tab(b, 'Für dich')).toHaveAttribute('aria-selected', 'false');
  await expect(b.getByText(/Noch keine sichtbaren Beiträge von Profilen/)).toBeVisible();

  await button(a, 'Mein Konto').click();
  await button(a, 'Netzwerk aktualisieren').click();
  await button(a, 'Annehmen').click();
  await expect(button(a, 'Annehmen')).toHaveCount(0);
  await button(a, 'Schließen / als Gast weiter').click();
  await refresh(b);
  await expect(text(b, authorPost)).toBeVisible();
  await expect(text(b, privatePost)).toHaveCount(0);
  await expect(text(b, readerPost)).toHaveCount(0);
  await tab(b, 'Für dich').click();
  await expect(text(b, readerPost)).toBeVisible();
  console.log('PASS: Texte, beide Feeds, ausstehende/bestätigte Anfragen und private Beiträge');

  await composer(a);
  await chooseVisibility(a, /Bestätigte Follower/);
  const chooser = a.waitForEvent('filechooser');
  await button(a, 'JPEG auswählen und privat hochladen').click();
  await (await chooser).setFiles(process.env.AVATAR_FIXTURE);
  await expect(text(a, 'Bild privat gespeichert. Serverseitige Prüfung steht aus.')).toBeVisible();
  await expect(button(a, 'Veröffentlichen')).toBeDisabled();
  execFileSync(process.execPath, ['scripts/image-worker.mjs'], { stdio: 'inherit' });
  await refresh(a);
  await expect(button(a, 'Veröffentlichen')).toBeEnabled();
  await button(a, 'Veröffentlichen').click();
  await refresh(b);
  await button(b, 'Bild anzeigen').click();
  const image = b.getByLabel('Validiertes Beitragsbild');
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate(node =>
    node instanceof HTMLImageElement ? node.complete && node.naturalWidth > 0
      : [...node.querySelectorAll('img')].some(img => img.complete && img.naturalWidth > 0),
  )).toBe(true);
  console.log('PASS: JPEG-Dateiauswahl, Serverprüfung, Publikation ohne Text und Bildanzeige');

  await composer(a);
  await chooseVisibility(a, /Bestätigte Follower/);
  await button(a, 'Eigenes freigegebenes Video auswählen').click();
  await a.getByRole('radio', { name: videoTitle, exact: true }).click();
  await button(a, 'Veröffentlichen').click();
  await expect(button(a, 'Video anzeigen')).toBeVisible();
  await refresh(b);
  await button(b, 'Video anzeigen').click();
  await button(b, '▶ Video laden').click();
  const player = b.locator('video');
  await expect(player).toBeVisible();
  await expect.poll(() => player.evaluate(video => video.readyState)).toBeGreaterThanOrEqual(2);
  await player.evaluate(video => video.play());
  await expect.poll(() => player.evaluate(video => video.currentTime)).toBeGreaterThan(0);
  console.log('PASS: Freigegebenes Video anhängen, ohne Text veröffentlichen und abspielen');

  const target = card(b, authorPost);
  await button(target, 'Gefällt mir').click();
  await expect(button(target, 'Like zurücknehmen')).toBeVisible();
  await button(target, 'Like zurücknehmen').click();
  await expect(button(target, 'Gefällt mir')).toBeVisible();
  await button(target, /Kommentare öffnen/).click();
  await target.getByLabel('Kommentartext').fill(comment);
  await button(target, 'Absenden').click();
  await expect(text(target, comment)).toBeVisible();
  await button(target, 'Repost-Optionen').click();
  await target.getByLabel('Eigene Meinung zum Beitrag').fill(quote);
  await button(target, 'Zitatbeitrag speichern').click();
  await button(b, 'Reposts und Zitate entdecken').click();
  await expect(text(b, quote)).toBeVisible();
  await button(b, 'Reposts ausblenden').click();

  await button(target, 'Privat speichern').click();
  await button(b, 'ASPEKT Saved · Meine Sammlung').click();
  await expect(text(b, authorPost)).toHaveCount(2);
  await button(a, 'ASPEKT Saved · Meine Sammlung').click();
  await expect(text(a, 'Noch keine sichtbaren gespeicherten Beiträge.')).toBeVisible();
  const collection = text(b, 'Deine Sammlung').locator('..');
  await button(collection, 'Lesezeichen entfernen').click();
  await expect(text(collection, 'Noch keine sichtbaren gespeicherten Beiträge.')).toBeVisible();
  await button(b, 'Sammlung ausblenden').click();
  await expect(button(target, 'Privat speichern')).toBeVisible();
  await button(target, 'Privat speichern').click();
  console.log('PASS: Like und Rücknahme, Kommentar, Zitat-Repost und private Sammlung');

  const liveMessage = 'Nachricht im Zuschauerchat';
  const debateQuestion = 'Welche Themen soll ASPEKT live besprechen?';
  const debateSummary = 'Die Community wünscht sich eine Sendung zur lokalen Kultur.';
  await button(a, 'ASPEKT Live öffnen').click();
  await button(a, 'Beitrag zur Livesendung auswählen').click();
  await expect(a.getByRole('radio', { name: privatePost, exact: true })).toHaveCount(0);
  await a.getByRole('radio', { name: authorPost, exact: true }).click();
  await a.getByLabel('Frage zur Livesendung').fill(debateQuestion);
  const created = a.waitForResponse(r => r.url() === url + '/rest/v1/rpc/aspekt_live_debate_open');
  await button(a, 'Livesendung verknüpfen').click();
  const creation = await created;
  assert.ok(creation.ok());
  const debatePostId = creation.request().postDataJSON().p_post;
  await expect(text(a, debateQuestion)).toBeVisible();
  await refresh(b);
  await expect(text(card(b, authorPost), debateQuestion)).toBeVisible();
  await button(card(b, authorPost), 'Zur Livesendung').click();
  await expect(text(b, debateQuestion)).toBeVisible();
  await expect(button(b, 'Beitrag zur Livesendung auswählen')).toHaveCount(0);
  await expect(text(a, 'Echtzeit verbunden')).toBeVisible({ timeout: 15000 });
  await expect(text(b, 'Echtzeit verbunden')).toBeVisible({ timeout: 15000 });
  const tokenUrl = url + '/functions/v1/aspekt-live-token';
  assert.equal((await fetch(tokenUrl, { method: 'POST' })).status, 401);
  const pendingEmail = 'pending_' + suffix + '@example.invalid';
  await ok(admin.auth.admin.createUser({ email: pendingEmail, password, email_confirm: true }));
  const pending = createClient(url, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { session } = await ok(pending.auth.signInWithPassword({ email: pendingEmail, password }));
  assert.equal((await fetch(tokenUrl, {
    method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token },
  })).status, 403);

  const host = await browser.newPage();
  await host.goto(app + '/livekit-test.html');
  const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = enc({ alg: 'HS256', typ: 'JWT' }) + '.' + enc({
    iss: 'devkey', sub: 'synthetic-host', nbf: now, exp: now + 300,
    video: { room: 'aspekt-beta-rehearsal', roomJoin: true, canPublish: true },
  });
  const hostToken = unsigned + '.' + createHmac('sha256', 'secret').update(unsigned).digest('base64url');
  await host.evaluate(async token => {
    window.hostRoom = new window.LivekitClient.Room();
    await window.hostRoom.connect('ws://127.0.0.1:7880', token);
    await window.hostRoom.localParticipant.setCameraEnabled(true);
    await window.hostRoom.localParticipant.setMicrophoneEnabled(true);
  }, hostToken);
  const joined = b.waitForResponse(r => r.url() === tokenUrl);
  await button(b, 'Livestream ansehen').click();
  const joinResponse = await joined;
  assert.ok(joinResponse.ok(), 'Could not obtain a local viewer token');
  const { token } = await joinResponse.json();
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  assert.equal(claims.sub, reader.id);
  assert.deepEqual(claims.video, {
    room: 'aspekt-beta-rehearsal', roomJoin: true, canSubscribe: true, canPublish: false, canPublishData: false, canUpdateOwnMetadata: true,
  });
  await expect(text(b, 'Mit dem Livestream verbunden.')).toBeVisible({ timeout: 15000 });
  await expect.poll(() => b.getByLabel('Livebild').evaluate(video => video.videoWidth), { timeout: 15000 }).toBeGreaterThan(0);
  await expect.poll(async () => await button(b, 'Ton aktivieren').isVisible()
    || await b.locator('section[aria-label="ASPEKT Live-Player"] audio').evaluate(audio => audio.currentTime > 0),
  { timeout: 15000 }).toBe(true);
  if (await button(b, 'Ton aktivieren').isVisible()) await button(b, 'Ton aktivieren').click();
  await expect.poll(() => b.locator('section[aria-label="ASPEKT Live-Player"] audio').evaluate(audio => audio.currentTime),
    { timeout: 15000 }).toBeGreaterThan(0);
  console.log('PASS: local LiveKit playback delivers picture and sound to an approved ASPEKT viewer');

  const moderatorJoin = a.waitForResponse(r => r.url() === tokenUrl);
  await button(a, 'Livestream ansehen').click();
  const moderatorResponse = await moderatorJoin;
  assert.ok(moderatorResponse.ok());
  await expect(text(a, 'Mit dem Livestream verbunden.')).toBeVisible();
  const viewerAuth = await joinResponse.request().headerValue('authorization');
  const moderatorAuth = await moderatorResponse.request().headerValue('authorization');
  const unauthorizedSummary = await fetch(url + '/rest/v1/rpc/aspekt_live_debate_finish', {
    method: 'POST',
    headers: {
      apikey: process.env.SUPABASE_ANON_KEY,
      Authorization: viewerAuth,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_post: debatePostId, p_summary: 'Unbefugt' }),
  });
  assert.equal(unauthorizedSummary.status, 403);
  async function tryInvite(authorization) {
    return fetch(tokenUrl, {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'invite', identity: reader.id }),
    });
  }
  assert.equal((await tryInvite(viewerAuth)).status, 403);
  assert.equal((await tryInvite(moderatorAuth)).status, 409);
  await expect(button(b, 'Mikrofon einschalten')).toHaveCount(0);
  await button(b, 'Hand heben').click();
  await expect(button(b, 'Hand senken')).toBeVisible();
  await button(a, 'Ans Mikrofon einladen').click();
  await expect(text(b, 'Du bist ans Mikrofon eingeladen.')).toBeVisible();
  const listening = a.locator('section[aria-label="ASPEKT Live-Player"] audio');
  await expect(listening).toHaveCount(1);
  await button(b, 'Mikrofon einschalten').click();
  await expect(button(b, 'Mikrofon ausschalten')).toBeVisible();
  await expect(listening).toHaveCount(2);
  if (await button(a, 'Ton aktivieren').isVisible()) await button(a, 'Ton aktivieren').click();
  await expect.poll(() => listening.evaluateAll(tracks => tracks.length === 2
    && tracks.every(audio => audio.currentTime > 0))).toBe(true);
  await button(a, 'Freigabe entziehen').click();
  await expect(button(b, 'Hand heben')).toBeVisible();
  await expect(button(b, 'Mikrofon einschalten')).toHaveCount(0);
  await expect(listening).toHaveCount(1);
  console.log('PASS: ASPEKT hand raise, moderator invitation, guest microphone consent and revocation');

  await b.getByLabel('Chatnachricht').fill(liveMessage);
  const sent = b.waitForResponse(r => r.url() === url + '/rest/v1/rpc/aspekt_live_chat_send');
  await button(b, 'Nachricht senden').click();
  const sendResponse = await sent;
  assert.ok(sendResponse.ok(), 'Chat send failed: ' + await sendResponse.text());
  await expect(text(a, liveMessage)).toBeVisible();
  await expect(text(b, liveMessage)).toBeVisible();
  await expect(button(b, 'Nachricht entfernen')).toHaveCount(0);
  await button(a, 'Nachricht entfernen').click();
  await expect(text(b, liveMessage)).toHaveCount(0);
  await button(b, 'Livestream verlassen').click();
  await expect(b.getByLabel('Livebild')).toHaveCount(0);
  await host.close();
  console.log('PASS: Zuschauerchat in Echtzeit und Moderation in zwei Browser-Sitzungen');
  await a.getByLabel('Zusammenfassung zur Livesendung').fill(debateSummary);
  await button(a, 'Sendung abschließen und Zusammenfassung veröffentlichen').click();
  await expect(text(a, 'Zusammenfassung im Feed veröffentlicht.')).toBeVisible();
  await button(a, 'Zum Feed').click();
  await button(b, 'Zum Feed').click();
  await expect(text(card(b, authorPost), debateSummary)).toBeVisible();
  await expect(button(card(b, authorPost), 'Zur Livesendung')).toHaveCount(0);
  console.log('PASS: live debate links to the original post and preserves its summary in the feed');

  await network(a, reader);
  await button(a, 'Blockieren').click();
  await button(a, 'Blockierung bestätigen').click();
  await expect(button(a, 'Entblockieren')).toBeVisible();
  await button(a, 'Schließen / als Gast weiter').click();
  await expect(text(a, privatePost)).toBeVisible();
  await expect(text(a, readerPost)).toHaveCount(0);
  await refresh(b);
  await expect(text(b, readerPost)).toBeVisible();
  await expect(text(b, authorPost)).toHaveCount(0);
  const blockedDebate = await fetch(url + '/rest/v1/rpc/aspekt_live_debates', {
    method: 'POST',
    headers: {
      apikey: process.env.SUPABASE_ANON_KEY,
      Authorization: viewerAuth,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_posts: [debatePostId] }),
  });
  assert.ok(blockedDebate.ok, `Debate visibility returned HTTP ${blockedDebate.status}`);
  assert.deepEqual(await blockedDebate.json(), []);
  await expect(button(b, 'Bild anzeigen')).toHaveCount(0);
  await expect(button(b, 'Video anzeigen')).toHaveCount(0);
  await button(b, 'ASPEKT Saved · Meine Sammlung').click();
  await expect(text(b, 'Noch keine sichtbaren gespeicherten Beiträge.')).toBeVisible();
  await button(b, 'Reposts und Zitate entdecken').click();
  await expect(text(b, quote)).toHaveCount(0);
  console.log('PASS: Blockierung in beide Richtungen, einschließlich Medien, Lesezeichen und Reposts');
} finally {
  await browser.close();
}
