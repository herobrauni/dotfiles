change hostname

`hostnamectl hostname WHATEVER`

create and enter distrobox with all tools

```
distrobox create -i ghcr.io/herobrauni/box -n archbox
distrobox enter archbox
```

copy your `age` private key to `~/.config/agekey.txt` (`chmod 600 ~/.config/agekey.txt`), then run inside this box:

```
chezmoi init --apply herobrauni
cd ~/.local/share/chezmoi
git remote set-url origin git@github.com:herobrauni/dotfiles
```
