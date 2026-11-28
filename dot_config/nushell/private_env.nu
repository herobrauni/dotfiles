atuin init nu | save -f ~/.local/share/atuin/init.nu
atuin pty-proxy init nu | save -f ~/.local/share/atuin/pty-proxy-init.nu
zoxide init nushell | save -f ~/.config/nushell/zoxide.nu
mise activate nu | save -f ~/.config/nushell/mise.nu

$env.PATH ++= [($env.HOME | path join '.local/bin')]
