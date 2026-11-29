if status is-interactive
    # Commands to run in interactive sessions can go here
    starship init fish | source
    zoxide init fish | source
    atuin init fish --bind-ai-resume | source
    mise activate fish | source
    atuin hex init fish | source
end

# antigravity (`antigravity`, `agy`) and other hand-installed binaries
fish_add_path ~/.local/bin

