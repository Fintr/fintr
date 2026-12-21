#!/usr/bin/env bash
# A running `next dev` recreates files while `rm -rf .next` walks the tree.
# macOS then exits with "Directory not empty" and the production build stops.

stop_next_dev_in() {
  local root="$1"
  local pid cwd

  for pid in $(pgrep -f "next dev|next-server" || true); do
    cwd=$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | awk '/^n/ { sub(/^n/, ""); print; exit }')
    case "$cwd" in
      "$root"|"$root/"*)
        echo "Stopping Next dev server (pid ${pid}) so it cannot recreate .next"
        kill "$pid" 2>/dev/null || true
        ;;
    esac
  done
}

remove_build_dir() {
  local dir="$1"
  local trash

  if [ ! -e "$dir" ]; then
    return 0
  fi

  trash="${dir}.removing.$$"
  rm -rf "$trash"
  if mv "$dir" "$trash"; then
    rm -rf "$trash"
    return 0
  fi

  rm -rf "$dir"
}
