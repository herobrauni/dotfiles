# Atuin's `?` AI widget was removed in atuin 18.25. `ask` is the replacement:
# a one-shot question, no tools, no session, no MCP, no TUI, no thinking.
#
# Speed comes from three things (measured on deskbrauni, same prompt):
#   default pi prompt + deepseek-v4.1-flash   ~2.5-3.9s
#   terse system prompt instead               ~1.5-3.0s
#   + claude-haiku-5-5 instead                ~0.9-1.2s   <- what this uses
# Override the model with `ASK_MODEL=... ask "..."` if it ever disappears, and
# pass extra pi flags straight through, e.g. `ask --append-system-prompt file.md`.
function ask --description 'Ask a model a one-shot question (no tools, no session, no thinking)'
    set -l model opencode-go/claude-haiku-5-5
    if set -q ASK_MODEL
        set model $ASK_MODEL
    end

    pi -p --model $model \
        --system-prompt 'You are a terse CLI assistant. Answer the question in as few words as possible; give a command only when that is what was asked.' \
        --no-tools --no-session --no-mcp --no-extensions --thinking off \
        $argv
end
