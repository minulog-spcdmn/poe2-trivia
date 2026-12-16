#!/usr/bin/env bash
# The system packages Chrome's headless shell needs, for the Redraws workflow
# (.github/workflows/redraws.yml): playwright-core's list, as
# `playwright-core install --with-deps` has it, installed from
# ~/.cache/shell-packages, which the workflow keeps between runs (main's
# caches job fills it). GitHub's image has all but the fonts (nine packages,
# 21 MB), and Ubuntu's mirror crawls now and then: 13 kB/s on 5 November 2026,
# 11 minutes for them, and two jobs ran out of time. So the mirror is asked
# only when the cache can't do, each try there gets three minutes, and there
# are three.
#
# Only what the image hasn't is added, and only that is kept: a package the
# image has stays at the image's version. The list names some it has
# (libasound2t64), and apt upgraded those from the mirror; kept, the newer
# ones broke the next runner, which dpkg alone can't upgrade (16 December
# 2026: libasound2-data 1.2.11-1ubuntu0.6 breaks the image's libasound2t64
# 1.2.11-1ubuntu0.5, and every Redraws job stopped here).
#
#   bash scripts/shell-packages.sh   # in CI, after npm ci

set -euo pipefail
dir="$HOME/.cache/shell-packages"

list=$(npx playwright-core install-deps --dry-run chromium-headless-shell | sed -n 's/.*--no-install-recommends \([^"]*\)".*/\1/p')
if [ -z "$list" ]; then
  echo "playwright-core install-deps --dry-run gave no package list."
  exit 1
fi

# The packages installed, by name (dpkg-query skips a package it has never heard of; one installed for two
# architectures counts once, and one held, "hi", is as installed as "ii").
installed() { dpkg-query -W -f='${db:Status-Abbrev}${Package}\n' "$@" 2> /dev/null | sed -n 's/^.i.//p' | sort -u; }

# Whether the runner has every one.
all_there() { [ "$(installed $list | wc -l)" -eq "$(wc -w <<< "$list")" ]; }

# A command as root, three tries of three minutes each.
tries() {
  for n in 1 2 3; do
    if sudo timeout 180 "$@"; then return 0; fi
    echo "Try $n of 3 failed or took over three minutes: $*"
  done
  return 1
}

if all_there; then
  echo "The runner has every package the headless shell needs."
  exit 0
fi

# What the image has, before anything is added.
had=$(installed)

# From the cache, the packages the image hasn't. (One it has is left as it is, at any version: a cache filled
# before 16 December holds two it has, newer. A package from the cache whose own needs this image hasn't, or one
# the image has stopped having: the mirror's turn.)
broken=false
new=()
if compgen -G "$dir/*.deb" > /dev/null; then
  for deb in "$dir"/*.deb; do
    grep -qxF "$(dpkg-deb -f "$deb" Package)" <<< "$had" || new+=("$deb")
  done
fi
if [ ${#new[@]} -gt 0 ]; then
  if sudo dpkg -i "${new[@]}" > /dev/null && all_there; then
    echo "The headless shell's packages from the cache (${#new[@]}), without Ubuntu's mirror."
    exit 0
  fi
  broken=true
fi
if compgen -G "$dir/*.deb" > /dev/null; then echo "The cached packages weren't enough: from Ubuntu's mirror."; fi

mkdir -p "$dir"
sudo apt-get clean
# (A source the shell needs nothing from can fail the update alone: packages.microsoft.com answered 403 on
# 16 December 2026, three times in three seconds, for one job of eighteen. What apt fetched is used; the
# install below and the check after it say whether that was enough.)
tries apt-get update || echo "apt-get update had errors: going on with the lists it fetched."
# (What dpkg left half done from the cache is set right first: with packages named, apt won't.)
if $broken; then
  tries apt-get install -f -y --no-install-recommends --download-only
  sudo apt-get install -f -y --no-install-recommends
fi
# (--no-upgrade: a package named that the image has stays as it is.)
tries apt-get install -f -y --no-upgrade --no-install-recommends --download-only $list
cp /var/cache/apt/archives/*.deb "$dir"/ 2> /dev/null || true
sudo apt-get install -f -y --no-upgrade --no-install-recommends $list
if ! all_there; then
  echo "Not every package the headless shell needs is installed, even from Ubuntu's mirror:"
  dpkg-query -W -f='${db:Status-Abbrev}${Package}\n' $list 2>&1 | grep -v '^.i.' || true
  exit 1
fi
# Kept for the next runs: each package the image hasn't, at the version installed now, the mirror's or the
# cache's. apt fetches none that dpkg set up or only unpacked from the cache, so a cache emptied first would keep
# only the rest, and the next run, finding its key, saves nothing better; a version since replaced goes, and so
# does any package the image has (one apt had to upgrade for a new one's sake: the next runner gets it from the mirror).
for deb in "$dir"/*.deb; do
  name=$(dpkg-deb -f "$deb" Package) && version=$(dpkg-deb -f "$deb" Version) && ! grep -qxF "$name" <<< "$had" && [ "$(dpkg-query -W -f='${Version}' "$name" 2> /dev/null)" = "$version" ] || rm -f "$deb"
done
echo "The headless shell's packages from Ubuntu's mirror ($(compgen -G "$dir/*.deb" | wc -l)), kept for the next runs."
