# Development

## Building

```bash
git clone https://github.com/Streamerbot/docker streamerbot-docker
cd streamerbot-docker
docker compose up -d --build
```

This builds a complete image, including .NET Framework. Expect about 10 minutes the first time.
These settings only have an effect when you build:

| Variable              | Default | Purpose                                                            |
| --------------------- | ------- | ------------------------------------------------------------------ |
| `STREAMERBOT_VERSION` | `1.0.7` | Streamer.bot version. Only stable versions can be downloaded.      |
| `PUID` / `PGID`       | `1000`  | User and group that own the files, for bind mounts and `x11` mode. |
| `WEBVIEW2`            | `true`  | `false` also leaves the runtime out, which saves about 1 GB.       |

The Dockerfile has two results. `local`, the default, is the complete image. `published` leaves out
.NET Framework, because Microsoft only licenses it for use with Windows; the container then installs
it at the first start. Both use the same script,
[streamerbot-prefix](../rootfs/usr/local/bin/streamerbot-prefix).

## Testing

```bash
docker compose -f examples/testing/compose.yml up -d --build --wait
cd examples/testing
npm ci
npm run smoke
docker compose down -v
```

CI does the same for both images, and checks the scripts with ShellCheck. It cannot see the UI, so
after changing Wine, fonts or display settings, also check these in the browser: a right-click menu
in the Actions list, the Menu dropdown, the C# editor, the chat window and a login, both directly and
with the paste box.

## Updating dependencies

- **Wine:** change `WINE_VERSION` in the [Dockerfile](../Dockerfile), and see [wine.md](wine.md).
- **WebView2:** get the x64 "Fixed Version" link from
  [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/), then change `WEBVIEW2_URL`
  and `WEBVIEW2_SHA256`. Microsoft only keeps recent versions, so the build fails once the link
  expires.

Existing containers reinstall .NET Framework at the next start when the Wine version or
`streamerbot-prefix` changes. Their data is not affected.

## Releasing

1. For a new Streamer.bot version, change `STREAMERBOT_VERSION` in both places in the
   [Dockerfile](../Dockerfile) and in [compose.yml](../compose.yml).
2. Push a tag: `v1.0.7` for Streamer.bot 1.0.7, then `v1.0.7-2`, `v1.0.7-3` and so on for later
   changes to the image.

```bash
git tag v1.0.7
git push origin v1.0.7
```

The release workflow builds the `published` image, tests it, pushes it to
`ghcr.io/streamerbot/streamer.bot` and creates a GitHub release. The image tags for `v1.0.7-2` are
`1.0.7-2`, `1.0.7` and, if no higher version has a tag, `latest` and `stable`.

GitHub makes a new package private. After the first release, set it to public under **Package
settings** in the organization's packages.
