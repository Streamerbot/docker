// Connects Streamer.bot to the browser it is viewed in. Loaded by vnc.html (see the Dockerfile).
//
// The container has no web browser, so its xdg-open sends links here as clipboard text with a
// prefix. That way they only reach viewers who know the VNC password. Pasted login addresses go
// back the same way, to streamerbot-login-proxy.
import UI from "./ui.js";

const LINK = /^streamerbot-open (https?:\/\/\S+)$/;
const RESULT = /^streamerbot-login-result (.*)$/;
const BUTTON = "padding:6px 14px;border:0;border-radius:6px;background:#6cb8ff;color:#000;" +
    "font:inherit;text-decoration:none;cursor:pointer";

let onLoginResult = null;

function element(tag, style, properties) {
    const node = Object.assign(document.createElement(tag), properties);
    node.style.cssText = style;
    return node;
}

function showBanner(...content) {
    closeBanner();
    const banner = element("div", "position:fixed;z-index:100;left:50%;bottom:24px;" +
        "transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:calc(100% - 32px);" +
        "display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:12px 16px;border-radius:8px;" +
        "background:#2b2b2b;color:#fff;font:15px sans-serif;box-shadow:0 4px 24px #000a",
    { id: "streamerbot_banner" });
    const close = element("button", "border:0;background:none;color:#bbb;font:inherit;cursor:pointer",
        { type: "button", textContent: "Dismiss", onclick: closeBanner });
    banner.append(...content, close);
    document.body.append(banner);
}

function closeBanner() {
    onLoginResult = null;
    document.getElementById("streamerbot_banner")?.remove();
}

function parseUrl(text) {
    try {
        return new URL(text);
    } catch {
        return null;
    }
}

// The address that a login page sends the browser to at the end, if that is on localhost.
function getLoginCallback(link) {
    const callback = parseUrl(parseUrl(link)?.searchParams.get("redirect_uri"));
    return ["localhost", "127.0.0.1"].includes(callback?.hostname) ? callback : null;
}

// On another machine than the Docker host, the last page of a login cannot load. Its address has
// everything that Streamer.bot needs, so it can be pasted here instead.
function showLoginBox(callback) {
    const text = element("span", "flex:1 1 100%", { role: "status", textContent:
        "Sign in on the page that opened. If the last page does not load, paste its address here:" });
    const input = element("input", "flex:1 1 320px;min-width:0;padding:6px 10px;border:1px solid #666;" +
        "border-radius:6px;background:#1b1b1b;color:#fff;font:inherit",
    { placeholder: `${callback.origin}/?code=...`, autocomplete: "off", spellcheck: false, ariaLabel: "Address" });
    const button = element("button", BUTTON, { textContent: "Finish login" });
    const form = element("form", "display:flex;flex:1 1 420px;flex-wrap:wrap;gap:12px;min-width:0");
    form.append(text, input, button);

    form.onsubmit = (e) => {
        e.preventDefault();
        const address = parseUrl(input.value.trim());
        if (address?.origin !== callback.origin || !address.search) {
            text.textContent = `This is not the right address. It starts with ${callback.origin}/?`;
            return;
        }
        text.textContent = "Finishing the login...";
        button.disabled = true;
        const timer = setTimeout(() => onLoginResult?.("The container did not answer."), 70000);
        onLoginResult = (result) => {
            clearTimeout(timer);
            button.disabled = false;
            text.textContent = result;
            if (result === "ok") {
                text.textContent = "Done. You can close the other page.";
                input.remove();
                button.remove();
            }
        };
        UI.rfb.clipboardPasteFrom(`streamerbot-login ${address.href}`);
        input.value = "";
    };
    showBanner(form);
}

function openLink(url) {
    const callback = getLoginCallback(url);

    // Browsers only allow a new tab shortly after a click. Without one, ask.
    const tab = navigator.userActivation?.isActive === false ? null : window.open("", "_blank");
    if (tab) {
        tab.opener = null;
        tab.location.replace(url);
        if (callback) {
            showLoginBox(callback);
        }
        return;
    }
    showBanner(
        element("span", "", { textContent: `Streamer.bot wants to open ${new URL(url).host}` }),
        element("a", BUTTON, {
            textContent: "Open", href: url, target: "_blank", rel: "noopener noreferrer",
            onclick: () => setTimeout(() => (callback ? showLoginBox(callback) : closeBanner())),
        }),
    );
}

const receive = UI.clipboardReceive;
UI.clipboardReceive = (e) => {
    const text = e.detail.text;
    const link = text.match(LINK);
    if (link) {
        openLink(link[1]);
        return;
    }
    const result = text.match(RESULT);
    if (result?.[1] === "relayed") {
        closeBanner(); // the browser reached Streamer.bot by itself
    } else if (result) {
        onLoginResult?.(result[1]);
    }
    if (!text || text.startsWith("streamerbot-")) {
        return;
    }
    receive(e);
    // Also copy to the real clipboard. Browsers only allow this on localhost or HTTPS.
    navigator.clipboard?.writeText(text).catch(() => {});

    const callback = getLoginCallback(text); // from "Copy Login Link"
    if (callback) {
        showLoginBox(callback);
    }
};
