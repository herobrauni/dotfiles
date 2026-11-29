# Atuin's `?` AI widget was removed in atuin 18.25. `ask` is the replacement:
# a one-shot question to a model, no tools, no session, no TUI, no thinking.
# Use `pi` (or swap for `claude -p` / `codex exec`) with your own provider.
function ask --description 'Ask a model a one-shot question (no tools, no session, no thinking)'
    pi -p --no-tools --no-session --thinking off $argv
end
