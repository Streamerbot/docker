# Streamer.bot for Docker

Run [Streamer.bot](https://streamer.bot) on Linux, or any other x86-64 Docker host, using Wine.

> [!IMPORTANT]
> Streamer.bot on Linux is **experimental** and not officially supported.

## Quick start

```bash
mkdir streamerbot && cd streamerbot
curl -fsSLO https://raw.githubusercontent.com/Streamerbot/docker/main/compose.yml
docker compose up -d
docker compose logs -f
```

The first start installs .NET Framework 4.8 from Microsoft, which takes a few minutes. By using the
image, you accept [Microsoft's license terms](#license) for it.

When the log says `Starting Streamer.bot`, open
<http://localhost:6080/vnc.html?autoconnect=1&resize=scale> and enter the browser password from the
log. The WebSocket server is at `ws://127.0.0.1:8080/`, with the WebSocket password from the log.

## Modes

Set `STREAMERBOT_MODE` in a file named `.env` next to `compose.yml`:

| Mode                | What you get                                                      |
| ------------------- | ----------------------------------------------------------------- |
| `browser` (default) | The full UI in a web browser. Works on remote and headless hosts. |
| `headless`          | No UI. Set things up in `browser` mode first, then switch.        |
| `x11`               | A normal window, through WSLg or a Linux desktop.                 |

`x11` mode also needs [compose.x11.yml](compose.x11.yml):

```bash
docker compose -f compose.yml -f compose.x11.yml up -d
```

On a Linux desktop you may also need to allow the connection with `xhost +si:localuser:$USER`. If
your user ID is not 1000, [build the image](docs/development.md#building) with your `PUID`.

## Logging in to Twitch, YouTube and Kick

In `browser` mode, links that Streamer.bot opens, including **Log In**, open in a new tab of the
browser you are viewing it with. If your browser blocks the tab, a banner with an **Open** button
appears instead. Every link is also written to `docker compose logs`, which is where to find it in
`x11` mode.

After you sign in, the site sends your browser to a fixed port on `localhost`, which is why
`compose.yml` publishes a list of extra ports.

If Docker runs on a different machine from your browser, also behind a reverse proxy, that last page
does not load. Copy its address and paste it into the box at the bottom of the browser view. The
address contains a login code, so do not share it.

To let the last page load instead, tunnel the port before you log in. For your Streamer.bot account
that is 7121, for Twitch 8013, for YouTube 8919 and for Kick 8934:

```bash
ssh -L 8013:127.0.0.1:8013 your-server
```

With plain `docker run`, publish each of these ports to the same number plus 10000, for example
`-p 127.0.0.1:8013:18013`.

## Settings

Put these in `.env` (see [.env.example](.env.example)), then run `docker compose up -d`.

| Variable              | Default     | Purpose                                                            |
| --------------------- | ----------- | ------------------------------------------------------------------ |
| `STREAMERBOT_VERSION` | `stable`    | Image tag. See [Updating](#updating).                              |
| `STREAMERBOT_MODE`    | `browser`   | `browser`, `headless` or `x11`                                     |
| `VNC_PASSWORD`        | generated   | Browser UI password. Use 8 random characters; more are ignored.    |
| `WEBSOCKET_PASSWORD`  | generated   | WebSocket server password. See [Security](#security).              |
| `WEBSOCKET_AUTH`      | `true`      | `false`: do not generate a WebSocket password                      |
| `MANAGE_WEBSOCKET`    | `true`      | Keeps the WebSocket server on and reachable on container port 8080 |
| `BIND_ADDRESS`        | `127.0.0.1` | Host address for the UI and WebSocket ports                        |
| `WEBSOCKET_PORT`      | `8080`      | Host port for the WebSocket server                                 |
| `BROWSER_PORT`        | `6080`      | Host port for the browser UI                                       |
| `WEBVIEW2`            | `true`      | Chat and event feed windows. See [WebView2](#webview2).            |
| `SCREEN_SIZE`         | `1280x800`  | Size of the virtual screen, before `UI_SCALE`                      |
| `UI_SCALE`            | `150`       | Sharpness of `browser` mode in percent. See [Text](#text).         |

If Streamer.bot also runs on the same Windows machine, port 8080 is probably taken. Set
`WEBSOCKET_PORT` to another number, such as 8081.

## Security

Anyone who can use the UI or the WebSocket server controls your bot, and can run any C# code in the
container.

- **Browser password:** a new one is generated at every start, unless you set `VNC_PASSWORD`.
- **WebSocket password:** generated once, when the container first turns the server on. It is in the
  log of that start and in Streamer.bot's own WebSocket Server settings. Without a password, any web
  page that you open on the same machine can connect and run your actions. If your settings already
  had the server on without a password, set `WEBSOCKET_PASSWORD`; the log warns you about this.
- **Network:** with Docker 28 or newer, all ports are only reachable from the same machine. To share
  the UI and WebSocket server on your network, set both passwords and `BIND_ADDRESS=0.0.0.0`. Neither
  connection is encrypted, so do not expose them to the internet; use a VPN or a reverse proxy with
  HTTPS that passes on the `Host` header.
- **Actions:** do not run actions that you do not trust, in any mode. They can use your logins, reach
  your network, open links in your browser and change your clipboard. `x11` mode also gives the
  container access to your desktop session.
- **Log:** it contains the generated passwords and login links. Remove those before you share it.

## Your data

Settings, logs and backups are kept in the `data` volume, mounted at `/data`. They survive restarts
and updates; `docker compose down -v` deletes them.

`docker compose stop` saves and closes Streamer.bot normally. The "are you sure?" prompt on close is
turned off, because nobody would be there to answer it.

### Updating

- **From the app:** use **Menu > Check for Updates**. Alpha and beta versions are listed there once
  you log in to your Streamer.bot account. The new version is saved in the data volume, so it is
  still used after the container is recreated.
- **From the image:** run `docker compose pull`, then `docker compose up -d`. The default tag,
  `stable`, is the newest stable version. To stay on one version, set `STREAMERBOT_VERSION` to it,
  for example `1.0.7`. There are no images of alpha and beta versions.

The container runs whichever of the two is newer.

### Going back

To stop using an in-app update and return to the version in the image:

```bash
docker compose down
docker compose run --rm --entrypoint rm streamerbot -r /data/app
docker compose up -d
```

An older version may not be able to read newer data, so restore a backup from before the update too.

### Restoring a backup

Streamer.bot saves backups as zip files in `/data/backup`, for example when it starts. To restore one:

```bash
docker compose down
docker compose run --rm --entrypoint bash streamerbot
ls /data/backup
unzip -o /data/backup/NAME.zip -d /data/data
exit
docker compose up -d
```

### Starting with your own files

Mount a folder at `/seed` with files such as `settings.json` or `actions.json`. Files that do not
exist yet are copied into the data folder at startup.

## Text

Streamer.bot is designed for the Segoe UI font, which may not be redistributed. The image uses
[Selawik](https://github.com/microsoft/Selawik) in its place, Microsoft's open font with the same
letter widths. Emoji are drawn in one color.

Wine places letters on whole pixels, which makes the spacing uneven on a low-resolution screen.
`browser` mode therefore draws everything at 150% on a screen that is 1.5 times `SCREEN_SIZE`, and
your browser scales it to fit. Set `UI_SCALE=100` if the connection is slow, or a higher number,
up to 300, for a high-DPI display. Image quality can be lowered in the noVNC side panel, under
**Settings > Advanced**.

## GPU

A GPU is not needed. The main window is always drawn on the CPU, because Wine draws its menus empty
otherwise. The chat and event feed windows can use an AMD or Intel GPU on a Linux host, with
[compose.gpu.yml](compose.gpu.yml):

```bash
RENDER_GID=$(stat -c %g /dev/dri/renderD128) docker compose -f compose.yml -f compose.gpu.yml up -d
```

With an Intel Arc GPU, this made no difference to the CPU or memory use of a quiet chat window. A
busy chat has not been measured. [docs/wine.md](docs/wine.md) has more measurements, and explains why
Proton and other Wine builds are not used.

## WebView2

The chat and event feed windows need Microsoft's WebView2 runtime, which is included. It is heavy
under Wine: Streamer.bot normally uses about 0.8 GB of memory, but about 3 GB once one of those
windows has been opened. `headless` mode never loads it, and `WEBVIEW2=false` turns it off.

## Automated testing

[examples/testing](examples/testing) starts a disposable headless instance and sends chat events
through it, for testing overlays and WebSocket clients without a live channel. In a clone of this
repository:

```bash
docker compose -f examples/testing/compose.yml up -d --build --wait
cd examples/testing
npm install
npm run smoke
```

`npm run relay` listens on `ws://127.0.0.1:18090/`. Point your app at it, then run the
`Test: Broadcast` action with a `payload` argument containing any event as a JSON string:

```json
{ "event": { "source": "Twitch", "type": "ChatMessage" }, "data": {} }
```

The relay is needed because Streamer.bot labels everything sent by `WebsocketBroadcastJson` as
`General.Custom`. If the order of events matters, send them one at a time.

## Known limits

- The full (Monaco) C# editor loads, but a blank square covers part of the code. New installs
  therefore start with the basic editor (`useMonacoEditor` in `settings.json`).
- The C# editor window uses about one CPU core while it is open.
- There is no sound output.
- x86-64 only.
- The data volume must support Linux file permissions and links. Use a named volume, or a folder on
  a Linux file system.

## Development

See [docs/development.md](docs/development.md) for building the image yourself, testing and
releasing.

## License

The files in this repository are under the [MIT License](LICENSE). The image also contains software
with its own licenses:

- Streamer.bot
- [Wine](https://gitlab.winehq.org/wine/wine/-/blob/master/LICENSE) (LGPL), from the unmodified
  WineHQ packages for Debian, with debug symbols removed
- [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/), under Microsoft's
  terms
- [Selawik](https://github.com/microsoft/Selawik) (SIL Open Font License)
- Debian packages, with their licenses in `/usr/share/doc`

.NET Framework 4.8, `d3dcompiler_47` and the Microsoft core fonts are not in the published image. The
container downloads them at the first start, under Microsoft's license terms. Microsoft licenses .NET
Framework for use with Windows; check whether that covers your use.
