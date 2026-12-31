# syntax=docker/dockerfile:1

# `docker build .` makes a complete image for your own use. `--target published` leaves out .NET
# Framework, which may not be redistributed for use on Linux; it is installed at the first start.

# ---- base: Debian + Wine + a virtual desktop ---------------------------------
FROM debian:trixie-slim AS base

ARG WINE_BRANCH=staging
ARG WINE_VERSION=11.23~trixie-1
# Fingerprint D43F 6401 4536 9C51 D786 DDEA 76F1 A20F F987 672F
ARG WINEHQ_KEY_SHA256=d965d646defe94b3dfba6d5b4406900ac6c81065428bf9d9303ad7a72ee8d1b8

# winehq-staging avoids the UIAutomationCore crash in Streamer.bot 1.0.5+.
# Debug symbols are stripped here, before Wine copies its DLLs into the prefix.
RUN set -eux; \
    dpkg --add-architecture i386; \
    apt-get update; \
    apt-get install -y --no-install-recommends ca-certificates curl; \
    curl -fsSL https://dl.winehq.org/wine-builds/winehq.key -o /etc/apt/keyrings/winehq.asc; \
    echo "$WINEHQ_KEY_SHA256  /etc/apt/keyrings/winehq.asc" | sha256sum -c; \
    echo "deb [signed-by=/etc/apt/keyrings/winehq.asc] https://dl.winehq.org/wine-builds/debian trixie main" \
      > /etc/apt/sources.list.d/winehq.list; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
      "winehq-${WINE_BRANCH}=${WINE_VERSION}" \
      "wine-${WINE_BRANCH}=${WINE_VERSION}" \
      "wine-${WINE_BRANCH}-amd64=${WINE_VERSION}" \
      "wine-${WINE_BRANCH}-i386:i386=${WINE_VERSION}" \
      libgnutls30t64 libgnutls30t64:i386 libfreetype6 libfreetype6:i386 \
      libgl1 libgl1:i386 libgl1-mesa-dri libgl1-mesa-dri:i386 \
      libxcursor1 libxi6 libxrandr2 libxrender1 libxcomposite1 libxinerama1 \
      libxcursor1:i386 libxi6:i386 libxrandr2:i386 libxrender1:i386 libxcomposite1:i386 \
      fonts-dejavu-core fonts-noto-color-emoji \
      xvfb xauth openbox x11vnc novnc websockify python3 tini procps \
      cabextract unzip p7zip-full \
      binutils-mingw-w64-x86-64 binutils-mingw-w64-i686; \
    find /opt/wine-* -name '*.a' -delete; \
    find /opt/wine-*/lib/wine/x86_64-windows -type f -exec x86_64-w64-mingw32-strip --strip-debug {} + ; \
    find /opt/wine-*/lib/wine/i386-windows -type f -exec i686-w64-mingw32-strip --strip-debug {} + ; \
    apt-get purge -y --auto-remove binutils-mingw-w64-x86-64 binutils-mingw-w64-i686; \
    rm -rf /var/lib/apt/lists/*

# Wine refuses a prefix it does not own, so this uid must match at runtime.
ARG PUID=1000
ARG PGID=1000
RUN groupadd -o -g "${PGID}" streamerbot \
 && useradd -o -m -u "${PUID}" -g "${PGID}" streamerbot \
 && install -d -o streamerbot -g streamerbot /data /opt/streamer.bot \
 && install -d -m 1777 /tmp/.X11-unix

ENV WINEPREFIX=/home/streamerbot/.wine \
    WINEDEBUG=-all \
    WINEDLLOVERRIDES=winemenubuilder.exe=d

# streamerbot-prefix uses winetricks and the fonts. Streamer.bot's UI is made for Segoe UI, which
# cannot be redistributed. Selawik is Microsoft's open font with the same letter widths; without it
# the UI falls back to Wine's rough Tahoma. The `sed` makes winetricks stop when a download does not
# match its checksum: in unattended mode it would otherwise install the file anyway.
ARG WINETRICKS_VERSION=20260125
ARG WINETRICKS_SHA256=431f82fc74000e6c864409f1d8fb495d696c03928808e3e8acffc45179312a7b
ARG SELAWIK_URL=https://github.com/microsoft/Selawik/releases/download/1.01/Selawik_Release.zip
ARG SELAWIK_SHA256=3f62c51e05e3b5a1e6241cf92a371f0be2ea1183aa87b30718bbd40832a8d423
RUN set -eu; \
    curl -fsSL "https://raw.githubusercontent.com/Winetricks/winetricks/${WINETRICKS_VERSION}/src/winetricks" \
      -o /usr/local/bin/winetricks; \
    echo "$WINETRICKS_SHA256  /usr/local/bin/winetricks" | sha256sum -c; \
    sed -i 's/w_info "Unattended mode, not prompting for confirmation"/false/' /usr/local/bin/winetricks; \
    if grep -q 'not prompting for confirmation' /usr/local/bin/winetricks; then exit 1; fi; \
    chmod 755 /usr/local/bin/winetricks; \
    curl -fsSL "$SELAWIK_URL" -o /tmp/selawik.zip; \
    echo "$SELAWIK_SHA256  /tmp/selawik.zip" | sha256sum -c; \
    mkdir -p /usr/local/share/streamerbot/fonts; \
    unzip -qj /tmp/selawik.zip '*.ttf' -d /usr/local/share/streamerbot/fonts; \
    rm /tmp/selawik.zip
COPY rootfs/usr/local/share/streamerbot/settings.reg /usr/local/share/streamerbot/
COPY --chmod=755 rootfs/usr/local/bin/streamerbot-prefix /usr/local/bin/

# ---- prefix: .NET Framework 4.8 and friends, for a local image ---------------
FROM base AS prefix

USER streamerbot
RUN streamerbot-prefix

# ---- webview2: runtime for the chat, event feed and code editor windows ------
# The "Fixed Version" package is used because the Evergreen installer hangs under
# Wine. Links: https://developer.microsoft.com/microsoft-edge/webview2/
FROM debian:trixie-slim AS webview2

ARG WEBVIEW2=true
ARG WEBVIEW2_URL=https://msedge.sf.dl.delivery.mp.microsoft.com/filestreamingservice/files/fb04cb1e-4719-4b6d-adbd-c0733f160944/Microsoft.WebView2.FixedVersionRuntime.158.0.4370.61.x64.cab
ARG WEBVIEW2_SHA256=46f5d06fa2d0709513f0e92df5ece1d95acd22b2748bb17385bd35e8b0514567
RUN set -eu; mkdir -p /opt/webview2; \
    if [ "$WEBVIEW2" = true ]; then \
      apt-get update; apt-get install -y --no-install-recommends ca-certificates curl cabextract; \
      curl -fsSL "$WEBVIEW2_URL" -o /tmp/webview2.cab; \
      echo "$WEBVIEW2_SHA256  /tmp/webview2.cab" | sha256sum -c; \
      cabextract -q -d /tmp/webview2 /tmp/webview2.cab; \
      mv /tmp/webview2/*/* /opt/webview2/; \
      test -f /opt/webview2/msedgewebview2.exe; \
      chmod -R a+rX /opt/webview2; \
      rm -rf /tmp/webview2*; \
    fi

# ---- app: Streamer.bot itself ------------------------------------------------
FROM base AS app

ARG STREAMERBOT_VERSION=1.0.7
RUN apt-get update && apt-get install -y --no-install-recommends unzip \
 && curl -fsSL "https://streamer.bot/api/releases/streamer.bot/${STREAMERBOT_VERSION}/download" -o /tmp/sb.zip \
 && unzip -q /tmp/sb.zip -d /opt/streamer.bot \
 && test -f /opt/streamer.bot/Streamer.bot.exe \
 && for d in data logs backup; do rm -rf "/opt/streamer.bot/$d"; ln -s "/data/$d" "/opt/streamer.bot/$d"; done \
 && ln -s /data/webview2 /opt/streamer.bot/Streamer.bot.exe.WebView2

# ---- published: everything except .NET Framework ------------------------------
FROM base AS published

ARG STREAMERBOT_VERSION=1.0.7
LABEL org.opencontainers.image.title="Streamer.bot" \
      org.opencontainers.image.description="Streamer.bot on Linux, via Wine" \
      org.opencontainers.image.source="https://github.com/Streamerbot/docker" \
      org.opencontainers.image.version="${STREAMERBOT_VERSION}"

# The fonts are used by settings.reg.
RUN apt-get update && apt-get install -y --no-install-recommends \
      mesa-vulkan-drivers fonts-symbola fonts-nanum xclip x11-utils xcompmgr \
 && rm -rf /var/lib/apt/lists/*

# Load rootfs/usr/share/novnc/app/streamerbot.js, which opens links in the viewer's browser. The lite
# page ignores mandatory.json, which stops links from making noVNC connect to another server.
RUN sed -i 's#^\( *\)import UI from "./app/ui.js";#&\n\1import "./app/streamerbot.js";#' /usr/share/novnc/vnc.html \
 && grep -q 'app/streamerbot.js' /usr/share/novnc/vnc.html \
 && ln -s vnc.html /usr/share/novnc/index.html \
 && rm /usr/share/novnc/vnc_lite.html

COPY --from=webview2 /opt/webview2 /opt/webview2
COPY --from=app --chown=streamerbot:streamerbot /opt/streamer.bot /opt/streamer.bot
COPY rootfs/ /
RUN echo "${STREAMERBOT_VERSION}" > /usr/local/share/streamerbot/version

USER streamerbot
WORKDIR /opt/streamer.bot
ENV STREAMERBOT_MODE=browser
VOLUME /data
EXPOSE 8080 6080
# The first start of a published image installs .NET Framework, which takes a few minutes.
HEALTHCHECK --interval=15s --timeout=5s --start-period=15m --start-interval=2s --retries=3 \
  CMD ["streamerbot-healthcheck"]
ENTRYPOINT ["tini", "--", "streamerbot-entrypoint"]

# ---- local: the complete image, built by default ------------------------------
FROM published AS local
COPY --from=prefix --chown=streamerbot:streamerbot /home/streamerbot/.wine /home/streamerbot/.wine
