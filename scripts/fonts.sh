#!/bin/sh
# Fetches the title fonts for the Android app. All are open fonts (SIL Open Font License, Permanent Marker: Apache 2.0).
set -e
out="$(cd "$(dirname "$0")/.." && pwd)/web/fonts/title"; tmp="$(mktemp -d)"; mkdir -p "$out"; cd "$tmp"
get() { # name, package, weight, "hi" when it also has Hindi letters
  npm pack --silent "@fontsource/$2@5" > /dev/null; tar -xzf fontsource-"$2"-*.tgz
  cp "package/files/$2-latin-$3-normal.woff2" "$out/$1.woff2"
  if [ "$4" = hi ]; then cp "package/files/$2-devanagari-$3-normal.woff2" "$out/$1-hi.woff2"; fi
  rm -rf package ./*.tgz
}
get marker permanent-marker 400; get graffiti sedgwick-ave-display 400; get bubble modak 400 hi; get comic bangers 400; get poster anton 400
get groovy shrikhand 400; get script pacifico 400; get elegant playfair-display 800; get neon monoton 400; get pixel silkscreen 400
get gothic pirata-one 400; get desi yatra-one 400 hi; get hand kalam 700 hi
ls -la "$out"
