# The data folder is a volume that outlives the image, so what belongs to this version is put in anew at every start
set -e
depot=/app/traildepot
own=$depot/own
mkdir -p "$depot/migrations" "$own/uploads"
rm -f "$depot"/migrations/*.sql
cp /app/own/migrations/*.sql "$depot/migrations/"
cp /app/own/config.textproto "$depot/"
# The server code may read this folder and nothing else, so the pictures have to lie in it
if [ ! -L "$depot/uploads" ]; then
  if [ -d "$depot/uploads" ]; then rmdir "$depot/uploads"; fi
  ln -s own/uploads "$depot/uploads"
fi
printf %s "$BRIDGE_SECRET" > "$own/secret"
printf %s "$SITE_OWNERS" > "$own/owners"
exec /app/trail --depot "$depot" run --address 0.0.0.0:4000 --admin-address 0.0.0.0:4001 --stderr-logging \
  --runtime-extra-components /app/own/server.wasm --runtime-root-fs "$own"
