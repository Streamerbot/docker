#!/usr/bin/env node
// Sends one Twitch chat message through Streamer.bot and checks that it comes back out.
import { WebSocket } from 'ws';
import { startRelay } from './relay.mjs';

const upstream = process.argv[2] ?? 'ws://127.0.0.1:18080/';
const relay = await startRelay({ upstream });
const ws = new WebSocket(`ws://127.0.0.1:${relay.port}/`);
const text = `hello ${Date.now()}`;
const finish = (ok, message) => {
  console.log(`${ok ? 'ok' : 'FAILED'}: ${message}`);
  process.exit(ok ? 0 : 1);
};
setTimeout(() => finish(false, 'timed out'), 10_000);

ws.on('close', (_code, reason) => finish(false, `connection closed ${reason}`));
ws.on('message', (raw) => {
  const message = JSON.parse(raw);
  if (message.request === 'Hello') {
    console.log(`Streamer.bot ${message.info.version} (${message.info.mode})`);
    ws.send(JSON.stringify({ request: 'Subscribe', id: 'sub', events: { Twitch: ['ChatMessage'] } }));
  } else if (message.id === 'sub') {
    const payload = JSON.stringify({ event: { source: 'Twitch', type: 'ChatMessage' }, data: { text } });
    ws.send(JSON.stringify({ request: 'DoAction', id: 'do', action: { name: 'Test: Broadcast' }, args: { payload } }));
  } else if (message.event?.source === 'Twitch') {
    finish(message.data.text === text, 'Twitch.ChatMessage round trip');
  }
});
