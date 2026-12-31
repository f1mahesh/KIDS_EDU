# PlaySpark project preferences

## Public previews

When the user requests a public preview of this project, always use `https://playspark.loca.lt`. Check for an existing PlaySpark tunnel first and reuse it if it serves the current build. The usual static preview is `dist` on `127.0.0.1:8080`.

If a new tunnel is needed, use `npx --yes localtunnel --port 8080 --local-host 127.0.0.1 --subdomain playspark`. Adjust the port if the PlaySpark static preview is on another port.

Check the assigned URL and verify the build at that address before sharing it. If LocalTunnel assigns another name, close that tunnel and report the issue. Only use a different hostname if the user explicitly asks for one.

## Game tiles and camera setup

Give every playable activity tile a favorite heart and a stable ID that also opens it from My Favorites. For every camera-enabled game, follow [the PlaySpark camera game skill](skills/camera-games/SKILL.md).
