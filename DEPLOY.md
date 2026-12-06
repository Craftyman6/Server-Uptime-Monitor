# Deploying to a VPS (Dockhand + Tailscale + Cloudflare Tunnel)

```
internet --> cloudflare --> cloudflared (VPS Tunnel)
								--> dockhand:3000			
								--> uptime-tailscale:3000
										--> app + tailscale share namespace --> tailnet
```

No ports are opened on the VPS, and no reverse proxy (Nginx Proxy Manager) is needed.

## 1. Tailscale auth key

1. Tailscale admin console --> **Settings --> Keys --> Generate auth key** (not reusable; tag it if you use ACL tags).
2. Keep it for `TS_AUTHKEY`.

**Reaching LAN IPs like `192.168.4.40`:** the VPS can only ping those if a machine at home advertises the subnet. 

```
tailscale up --advertise-routes=192.168.4.0/22
```

Approve the route in the admin console (machine --> **Edit route settings**).
The stack passes `--accept-routes`. 
Otherwise, monitor the machines' `100.x.y.z` Tailscale IPs instead.

## 2. Cloudflare Tunnel (one per VPS)

1. Cloudflare --> **Zero Trust --> Networks --> Tunnels --> Create a tunnel --> Cloudflared**, name it `vps-example`, copy the token.
2. On the VPS:

   ```
   docker network create tunnel
   docker run -d --name cloudflared --restart unless-stopped --network tunnel \
     -e TUNNEL_TOKEN='<token>' cloudflare/cloudflared:latest tunnel --no-autoupdate run
   ```
3. Add a public hostname: `example.domain` --> **HTTP** --> `uptime-tailscale:3000`.

## 3. Google sign-in

Google Cloud Console --> **APIs & Services --> Credentials --> your OAuth client
Authorized JavaScript origins** --> add `https://example.domain`.

## 4. Lock it down 

The ping/monitor/resolve endpoints have no login, and the homelab-stats endpoint makes the
server request whatever URL the page sends it **from inside your tailnet**. Before sharing the URL:

- Set `ALLOWED_EMAILS` so only your group can sign in (empty = any Google account), and/or
- Put **Cloudflare Access** in front: Zero Trust --> **Access → Applications → Self-hosted**,
  domain `example.domain`, policy *Allow --> Emails -->* your group.
- In Tailscale ACLs, limit what the `uptime-monitor` node can reach.

## 5. Check it

```
docker logs uptime-tailscale          # should show it logged in
docker exec uptime-tailscale tailscale status
docker exec uptime-app ping -c 1 192.168.4.40
docker logs cloudflared               # "Registered tunnel connection"
```

Then open `https://example.domain`.

## Settings the app reads

| Variable | Purpose |

| `PORT` | Listen port (default 3000) |
| `DATA_DIR` | Where `history.json` is kept (`/data` volume in Docker) |
| `TRUST_PROXY` | Trust `X-Forwarded-*` from the proxy (`uniquelocal` here: private Docker IPs) so HTTPS origin checks pass |
| `ALLOWED_EMAILS` | Comma-separated Google accounts allowed to sign in |
| `GOOGLE_CLIENT_ID`, `ALLOW_SELF_SIGNED` | As before |
