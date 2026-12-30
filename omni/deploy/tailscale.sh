#!/usr/bin/env bash
# Gives the studio its https addresses through Tailscale. Needs no domain and no open firewall ports.
#   https://<server>.<tailnet>.ts.net:8443   the studio, only for devices signed in to your Tailscale
#   https://<server>.<tailnet>.ts.net        public, but only /signed/..., the expiring media links GoHighLevel downloads
# Run on the server after the containers are up. Undo with: ./tailscale.sh off
set -euo pipefail
port="${TRI_PORT:-8787}"
if [ "${1:-on}" = off ]; then
  tailscale serve --https=8443 off
  tailscale funnel --https=443 --set-path=/signed off
  exit
fi
# Never take over an address another app already uses.
if tailscale serve status --json | grep -Eq '"[^"]*:(443|8443)"' && ! tailscale serve status --json | grep -q "127.0.0.1:$port"; then
  echo "Port 443 or 8443 is already used in Tailscale by another app. Nothing was changed." >&2; tailscale serve status >&2; exit 1
fi
tailscale serve --bg --https=8443 "http://127.0.0.1:$port"
tailscale funnel --bg --https=443 --set-path=/signed "http://127.0.0.1:$port/signed"
tailscale serve status
