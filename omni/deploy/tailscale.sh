#!/usr/bin/env bash
# Gives the studio its https addresses through Tailscale. Needs no domain and no open firewall ports.
#   https://<server>.<tailnet>.ts.net:8443   the studio, only for devices signed in to your Tailscale
# Run on the server after the containers are up:
#   ./tailscale.sh           private only, nothing is open to the internet
#   ./tailscale.sh public    also opens /signed/... to the internet at https://<server>.<tailnet>.ts.net, so GoHighLevel can download media.
#                            The studio answers there only for files in a batch the owner approved. Needed only while posts go out.
#   ./tailscale.sh private   closes that public address again
#   ./tailscale.sh off       closes both
set -euo pipefail
port="${TRI_PORT:-8787}"
mode="${1:-on}"
case "$mode" in
  off|private)
    tailscale funnel --https=443 --set-path=/signed off || echo "The public address was not open, or did not close. Check with: tailscale funnel status" >&2
    if [ "$mode" = off ]; then tailscale serve --https=8443 off; fi
    exit ;;
  on|public) ;;
  *) echo "Use: $0 [public|private|off]" >&2; exit 2 ;;
esac
# Never take over an address another app already uses.
if tailscale serve status --json | grep -Eq '"[^"]*:(443|8443)"' && ! tailscale serve status --json | grep -q "127.0.0.1:$port"; then
  echo "Port 443 or 8443 is already used in Tailscale by another app. Nothing was changed." >&2; tailscale serve status >&2; exit 1
fi
tailscale serve --bg --https=8443 "http://127.0.0.1:$port"
[ "$mode" = public ] && tailscale funnel --bg --https=443 --set-path=/signed "http://127.0.0.1:$port/signed"
tailscale serve status
