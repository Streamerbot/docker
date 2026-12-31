// Connects Streamer.bot to the browser it is viewed in. Loaded by vnc.html (see the Dockerfile).
//
// The container has no web browser, so its xdg-open sends links here as clipboard text with a
// prefix. That way they only reach viewers who know the VNC password.
import UI from "./ui.js";

const LINK = /^streamerbot-open (https?:\/\/\S+)$/;

function showBanner(url) {
    document.getElementById("streamerbot_link")?.remove();

    const banner = document.createElement("div");
    banner.id = "streamerbot_link";
    banner.style.cssText = "position:fixed;z-index:100;left:50%;bottom:24px;transform:translateX(-50%);" +
        "display:flex;gap:12px;align-items:center;padding:12px 16px;border-radius:8px;" +
        "background:#2b2b2b;color:#fff;font:15px sans-serif;box-shadow:0 4px 24px #000a";

    const text = document.createElement("span");
    text.textContent = `Streamer.bot wants to open ${new URL(url).host}`;

    const open = document.createElement("a");
    open.textContent = "Open";
    open.href = url;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    open.style.cssText = "padding:6px 14px;border-radius:6px;background:#6cb8ff;color:#000;text-decoration:none";
    open.addEventListener("click", () => banner.remove());

    const close = document.createElement("button");
    close.textContent = "Dismiss";
    close.style.cssText = "border:0;background:none;color:#bbb;font:inherit;cursor:pointer";
    close.addEventListener("click", () => banner.remove());

    banner.append(text, open, close);
    document.body.append(banner);
}

function openLink(url) {
    // Browsers only allow a new tab shortly after a click. Without one, ask.
    const tab = navigator.userActivation?.isActive === false ? null : window.open("", "_blank");
    if (tab) {
        tab.opener = null;
        tab.location.replace(url);
    } else {
        showBanner(url);
    }
}

const receive = UI.clipboardReceive;
UI.clipboardReceive = (e) => {
    const link = e.detail.text.match(LINK);
    if (link) {
        openLink(link[1]);
        return;
    }
    if (!e.detail.text || e.detail.text.startsWith("streamerbot-open ")) {
        return;
    }
    receive(e);
    // Also copy to the real clipboard. Browsers only allow this on localhost or HTTPS.
    navigator.clipboard?.writeText(e.detail.text).catch(() => {});
};
