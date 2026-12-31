#!/usr/bin/env node
/**
 * Lets tests send any Streamer.bot event (e.g. Twitch.ChatMessage) through a real instance.
 *
 *   node relay.mjs [listenPort=18090] [upstream=ws://127.0.0.1:18080/]
 *
 * CPH.WebsocketBroadcastJson always wraps its payload in a General.Custom event. Clients
 * connect to this relay instead; it unwraps payloads shaped like `{ event, data }` and
 * passes everything else through untouched. To send an event, run the "Test: Broadcast"
 * action with a `payload` argument holding the event as a JSON string.
 */
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

export async function startRelay({ port = 0, upstream = 'ws://127.0.0.1:18080/' } = {}) {
  const server = new WebSocketServer({ host: '127.0.0.1', port });
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));

  server.on('connection', (client) => {
    const up = new WebSocket(upstream);
    const pending = [];
    const toUpstream = (text) => (up.readyState === WebSocket.OPEN ? up.send(text) : pending.push(text));
    let subscribed = false;

    client.on('message', (raw) => {
      const message = JSON.parse(raw);
      if (message.request === 'Subscribe') {
        subscribed ||= !!message.events?.General?.includes('Custom');
        message.events = { ...message.events, General: [...new Set([...(message.events?.General ?? []), 'Custom'])] };
      }
      toUpstream(JSON.stringify(message));
    });

    up.on('open', () => pending.splice(0).forEach((text) => up.send(text)));
    up.on('message', (raw) => {
      const message = JSON.parse(raw);
      const isCustom = message.event?.source === 'General' && message.event.type === 'Custom';
      if (isCustom && message.data?.event?.source) {
        client.send(JSON.stringify({ timeStamp: message.timeStamp, ...message.data }));
      } else if (!isCustom || subscribed) {
        client.send(String(raw));
      }
    });

    up.on('error', (error) => client.close(1011, error.message.slice(0, 100)));
    up.on('close', () => client.close());
    client.on('close', () => up.close());
  });

  return { port: server.address().port, close: () => server.close() };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const upstream = process.argv[3] ?? 'ws://127.0.0.1:18080/';
  const { port } = await startRelay({ port: Number(process.argv[2] ?? 18090), upstream });
  console.log(`Relaying ws://127.0.0.1:${port}/ -> ${upstream}`);
}
