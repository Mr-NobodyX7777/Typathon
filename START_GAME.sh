#!/usr/bin/env bash
# Makes sure a suitable Node.js exists, then hands over to scripts/launch.mjs.
set -e
cd "$(dirname "$0")"
RUNTIME="$HOME/.typathon/node"

node_ok() { command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1 && node scripts/check-node.cjs; }

fetch() {
  if command -v curl >/dev/null 2>&1; then curl -fsSL --retry 2 "$1" -o "$2"
  elif command -v wget >/dev/null 2>&1; then wget -qO "$2" "$1"
  else echo "Neither curl nor wget is available."; return 1; fi
}

install_node() {
  local os arch base name tmp
  case "$(uname -s)" in Linux) os=linux ;; Darwin) os=darwin ;; *) echo "Unsupported system."; return 1 ;; esac
  case "$(uname -m)" in x86_64|amd64) arch=x64 ;; aarch64|arm64) arch=arm64 ;; *) echo "Unsupported processor."; return 1 ;; esac
  base=https://nodejs.org/dist/latest-v24.x
  tmp="$(mktemp -d)"
  echo "Downloading Node.js (only needed once, no administrator password)..."
  fetch "$base/SHASUMS256.txt" "$tmp/sums" || return 1
  name="$(awk -v p="-$os-$arch.tar.gz" 'index($2, p) && $2 ~ /^node-v/ { print $2; exit }' "$tmp/sums")"
  [ -n "$name" ] || { echo "No Node.js download found for $os-$arch."; return 1; }
  fetch "$base/$name" "$tmp/$name" || return 1
  grep " $name\$" "$tmp/sums" > "$tmp/check"
  if command -v sha256sum >/dev/null 2>&1; then (cd "$tmp" && sha256sum -c check >/dev/null) || return 1
  else (cd "$tmp" && shasum -a 256 -c check >/dev/null) || return 1; fi
  mkdir "$tmp/node"
  tar -xzf "$tmp/$name" -C "$tmp/node" --strip-components=1 || return 1
  mkdir -p "$(dirname "$RUNTIME")"
  rm -rf "$RUNTIME"
  mv "$tmp/node" "$RUNTIME"
  rm -rf "$tmp"
}

if ! node_ok; then
  export PATH="$RUNTIME/bin:$PATH"
  if ! node_ok; then
    install_node && node_ok || { echo "Could not set up Node.js. Check your internet connection and run this again."; exit 1; }
  fi
fi
exec node scripts/launch.mjs
