# Atuin's `?` AI widget was removed in atuin 18.25. `ask` is the replacement:
# a one-shot question, no tools, no session, no MCP, no TUI, no thinking.
#
# Speed (measured on deskbrauni, same question):
#   default pi prompt + deepseek-v4.1-flash   ~2.5-3.9s
#   terse system prompt instead               ~1.5-3.0s
#   + claude-haiku-5-5 instead                ~0.9-1.2s   <- what this uses
#
# The arguments are joined into ONE message: pi treats every positional
# argument as its own message, so `ask list my files` without the join used to
# send 3 messages / 3 model calls (~8s for a sentence) instead of one.
#
# Override the model with `ASK_MODEL=... ask "..."`. For extra pi flags, call
# pi directly — flags would be joined into the question here.
function ask --description 'Ask a model a one-shot question (no tools, no session, no thinking)'
    set -l model opencode-go/claude-haiku-5-5
    if set -q ASK_MODEL
        set model $ASK_MODEL
    end

    set -l question (string join ' ' -- $argv)
    if test -z "$question"
        echo 'usage: ask <question>' >&2
        return 1
    end

    pi -p --model $model \
        --system-prompt 'You are a terse CLI assistant. Answer the question in as few words as possible; give a command only when that is what was asked.' \
        --no-tools --no-session --no-mcp --no-extensions --thinking off \
        -- $question
end
