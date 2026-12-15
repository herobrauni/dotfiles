#!/usr/bin/env bash
# Idempotent post-apply bootstrap for the shared second-brain vault and timer.
set -uo pipefail

# Configure the scoped Forgejo credential helper when the encrypted credential file exists.
if [ -f "$HOME/.config/git/forgejo-credentials" ]; then
  if ! git config --global --get credential.https://forgejo.brauni.dev.helper >/dev/null 2>&1; then
    git config --global credential.https://forgejo.brauni.dev.helper "store --file=$HOME/.config/git/forgejo-credentials"
  fi
fi

# Clone the vault when missing; skip cleanly if offline or credentials are unavailable.
if [ ! -d "$HOME/second-brain/.git" ]; then
  if ! GIT_TERMINAL_PROMPT=0 git clone https://forgejo.brauni.dev/brauni/second-brain.git "$HOME/second-brain"; then
    echo "setup-second-brain: clone skipped (credentials missing or offline)" >&2
  fi
fi

# Link vault helper scripts when the cloned vault provides them.
if [ -d "$HOME/second-brain/scripts" ]; then
  mkdir -p "$HOME/.local/bin"
  ln -sfn "$HOME/second-brain/scripts/brain-index.py" "$HOME/.local/bin/brain-index"
  ln -sfn "$HOME/second-brain/scripts/brain-sync.sh" "$HOME/.local/bin/brain-sync"
fi

# Enable the user timer when systemd --user is available.
if command -v systemctl >/dev/null 2>&1 && systemctl --user show-environment >/dev/null 2>&1; then
  if ! { systemctl --user daemon-reload && systemctl --user enable --now brain-sync.timer; }; then
    echo "setup-second-brain: failed to enable brain-sync.timer" >&2
  fi
fi

exit 0
