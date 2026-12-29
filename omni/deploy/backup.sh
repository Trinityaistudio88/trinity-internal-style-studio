#!/usr/bin/env bash
# Nightly copy of the job database and media. Cron: 15 3 * * * /opt/trinity-omni/deploy/backup.sh /var/backups/trinity-omni
set -euo pipefail
cd "$(dirname "$0")"; dest="${1:?backup folder}"; day=$(date +%F); mkdir -p "$dest/media"; chmod 700 "$dest"
docker compose exec -T gateway node --disable-warning=ExperimentalWarning -e "const{DatabaseSync}=require('node:sqlite'),fs=require('fs');fs.rmSync('/data/backup.db',{force:true});const d=new DatabaseSync('/data/trinity.db');d.exec(\"vacuum into '/data/backup.db'\")"
docker compose cp gateway:/data/backup.db "$dest/trinity-$day.db"
docker compose cp gateway:/data/media/. "$dest/media/"   # files are named by content, so this only adds
find "$dest" -maxdepth 1 -name 'trinity-*.db' -mtime +14 -delete
