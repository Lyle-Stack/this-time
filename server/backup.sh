# Copies the databases and the pictures to R2, as one file. Coolify runs this every night inside the container: docs/RUNBOOK.md.
set -eu
: "${R2_BUCKET:?is not set}" "${R2_ENDPOINT:?is not set}" "${R2_KEY_ID:?is not set}" "${R2_SECRET:?is not set}"
cd /app/traildepot
# main.db alone misses what was written last, so Trailbase makes the copy
before=$(ls backups 2>/dev/null | sort -n | tail -1)
/app/trail --depot . backups trigger 2>/dev/null
new=$(ls backups | sort -n | tail -1)
[ "$new" != "$before" ] && [ -s "backups/$new/main.db" ] || { echo "Trailbase made no copy"; exit 1; }

name=this-time-$(date -u +%Y-%m-%d-%H%M%S).tar.gz
file=$(mktemp)
trap 'rm -f "$file"' EXIT
tar czf "$file" "backups/$new" own/uploads
. /app/own/r2.sh
r2 copyto "$file" "r2:$R2_BUCKET/$name"
# What lies there now has to be what was sent
[ "$(r2 cat "r2:$R2_BUCKET/$name" | sha256sum)" = "$(sha256sum < "$file")" ] || { echo "The copy at R2 differs"; exit 1; }
echo "$name: $(stat -c %s "$file") bytes, $(ls own/uploads | wc -l) pictures"
