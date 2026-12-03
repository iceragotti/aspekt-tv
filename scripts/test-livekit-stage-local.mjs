import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

// This rehearsal exclusively targets LiveKit's disposable development server.
const apiUrl = 'http://127.0.0.1:7880';
const roomName = 'aspekt-rehearsal-' + randomUUID();
const { AccessToken, RoomServiceClient, TrackSource } =
  await import(pathToFileURL(process.env.ASPEKT_LIVEKIT_SERVER_MODULE));
const { chromium } = await import(pathToFileURL(process.env.ASPEKT_PLAYWRIGHT_MODULE));
const browserSdk = await readFile(process.env.ASPEKT_LIVEKIT_BROWSER_BUNDLE);
const rooms = new RoomServiceClient(apiUrl, 'devkey', 'secret');
const audience = { canSubscribe: true, canPublish: false, canPublishData: false };
const hostGrants = { ...audience, canPublish: true, canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE] };
const speakerGrants = { ...audience, canPublish: true, canPublishSources: [TrackSource.MICROPHONE] };
const server = createServer((request, response) => {
  if (request.url === '/livekit.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(browserSdk);
  } else {
    response.writeHead(200, { 'Content-Type': 'text/html' })
      .end('<!doctype html><meta charset="utf-8"><title>ASPEKT Stage Rehearsal</title><script src="/livekit.js"></script>');
  }
});
const browser = await chromium.launch({
  executablePath: process.env.ASPEKT_CHROMIUM_PATH,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'],
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

async function join(identity, permissions) {
  const token = new AccessToken('devkey', 'secret', { identity, ttl: '5m' });
  token.addGrant({ roomJoin: true, room: roomName, ...permissions });
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.evaluate(async ({ signal, jwt }) => {
    window.stage = new LivekitClient.Room();
    await window.stage.connect(signal, jwt);
  }, { signal: 'ws://127.0.0.1:7880', jwt: await token.toJwt() });
  return page;
}

async function canPublish(page, source) {
  return page.evaluate(async target => {
    try {
      const me = window.stage.localParticipant;
      return Boolean(await (target === 'microphone'
        ? me.setMicrophoneEnabled(true)
        : me.setCameraEnabled(true)));
    } catch {
      return false;
    }
  }, source);
}

async function expectMedia(page, identity, source) {
  await page.waitForFunction(async ({ name, target }) => {
    const participant = window.stage.remoteParticipants.get(name);
    const track = participant?.getTrackPublication(target)?.track;
    const stats = await track?.getRTCStatsReport();
    return stats && [...stats.values()].some(entry =>
      entry.type === 'inbound-rtp' && entry.bytesReceived > 0);
  }, { name: identity, target: source }, { timeout: 15000 });
}

try {
  const host = await join('host', hostGrants);
  const guest = await join('guest', audience);
  const viewer = await join('viewer', audience);
  assert.equal(await canPublish(host, 'camera'), true);
  await expectMedia(viewer, 'host', 'camera');
  assert.equal(await canPublish(guest, 'microphone'), false);
  assert.equal(await canPublish(viewer, 'microphone'), false);
  console.log('PASS: host video reaches the viewer and audience publishing is denied');

  await rooms.updateParticipant(roomName, 'guest', { permission: speakerGrants });
  await guest.waitForFunction(() => window.stage.localParticipant.permissions?.canPublish === true);
  assert.equal(await canPublish(guest, 'camera'), false);
  assert.equal(await canPublish(guest, 'microphone'), true);
  await expectMedia(viewer, 'guest', 'microphone');
  console.log('PASS: invited guest audio reaches the viewer and camera publishing remains denied');

  await rooms.updateParticipant(roomName, 'guest', { permission: audience });
  await guest.waitForFunction(() => window.stage.localParticipant.permissions?.canPublish === false);
  await viewer.waitForFunction(() => !window.stage.remoteParticipants.get('guest')
    ?.getTrackPublication('microphone')?.track);
  const revoked = await rooms.getParticipant(roomName, 'guest');
  assert.equal(revoked.permission?.canPublish, false);
  assert.equal(revoked.tracks.some(track => track.source === TrackSource.MICROPHONE), false);
  // A fresh track must be rejected even when the SDK still holds the old publication.
  await guest.evaluate(async () => {
    const me = window.stage.localParticipant;
    const track = me.getTrackPublication('microphone')?.track;
    if (track) await me.unpublishTrack(track);
  });
  assert.equal(await canPublish(guest, 'microphone'), false);
  assert.equal(await canPublish(viewer, 'camera'), false);
  console.log('PASS: withdrawing microphone permission removes the live track and denies republishing');
} finally {
  await browser.close();
  await rooms.deleteRoom(roomName).catch(() => undefined);
  server.close();
}
