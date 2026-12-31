"""A websockify plugin that only lets the page served by this container connect.

Browsers let any web page open a WebSocket to localhost, so other pages could try passwords. Behind a
reverse proxy, the proxy must pass on the original host in the Host or X-Forwarded-Host header.
"""
from urllib.parse import urlsplit

from websockify.auth_plugins import AuthenticationError


class SameOrigin:
    def __init__(self, src=None):
        pass

    def authenticate(self, headers, target_host, target_port):
        origin = headers.get("Origin")  # browsers always send it, other VNC clients may not
        if origin and urlsplit(origin).netloc not in (headers.get("Host"), headers.get("X-Forwarded-Host")):
            raise AuthenticationError(log_msg=f"refused origin {origin!r}", response_code=403)
