# Puts a backup from R2 back, the newest or the one named. The server has to be stopped: docs/RUNBOOK.md.
set -eu
: "${R2_BUCKET:?is not set}" "${R2_ENDPOINT:?is not set}" "${R2_KEY_ID:?is not set}" "${R2_SECRET:?is not set}"
. /app/own/r2.sh
name=${1:-$(r2 lsf "r2:$R2_BUCKET" --include "this-time-*.tar.gz" | sort | tail -1)}
[ -n "$name" ] || { echo "There is no backup at R2"; exit 1; }
cd /app/traildepot
new=$(mktemp -d ./restore.XXXXXX)
trap 'rm -rf "$new"' EXIT
r2 cat "r2:$R2_BUCKET/$name" > "$new/file"
mkdir "$new/all"
tar xzf "$new/file" -C "$new/all"
# Nothing here is touched before the backup is known to be whole
[ -s "$new"/all/backups/*/main.db ] && [ -d "$new/all/own/uploads" ] || { echo "$name is not whole"; exit 1; }

mkdir -p data own/uploads
rm -f data/*.db data/*.db-wal data/*.db-shm own/uploads/*
mv "$new"/all/backups/*/*.db data/
cp -r "$new/all/own/uploads/." own/uploads/
echo "$name is back: $(ls own/uploads | wc -l) pictures. Start the server now."
