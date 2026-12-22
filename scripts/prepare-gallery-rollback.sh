#!/usr/bin/env bash
# Prepare a fresh source tree only. Never roll back the attachment resolver.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
base=c94e867a9a573b32925c6864de4cd8272ecb1a6c
dest=$(mktemp -d)
git archive "$base" | tar -xf - -C "$dest"
mkdir -p "$dest/lib/paintings"
for file in 'app/artwork/[id]/route.ts' lib/paintings/photos.ts tests/rollback-image.test.ts; do
  cp "$file" "$dest/$file"
done
printf '%s\n' "$dest"
