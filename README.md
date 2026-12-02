# Dotfiles (`chezmoi` + `metapac`)

- **chezmoi** manages dotfiles, `age`-encrypted secrets, and system hooks.
- **metapac** (`~/.config/metapac/`) manages declarative packages across `arch` (`paru`), `flatpak`, and `vscode`.
- **mise** (`~/.config/mise/config.toml`) manages distro-agnostic global & per-repo dev tools.

## Bootstrap on a fresh CachyOS host

1. Set hostname (`deskbrauni` or `envy` — used by both `chezmoi` and `metapac` `[hostname_groups]`):
   ```sh
   hostnamectl hostname WHATEVER
   ```
2. Place the host's `age` private key (`AGE-SECRET-KEY-PQ-1...`, post-quantum `mlkem768x25519`)
at `~/.config/agekey.txt` (`chmod 600 ~/.config/agekey.txt`). It must match one of the
`age1pq1...` recipients in `.chezmoi.toml.tmpl` (`age` >= 1.4.0, `chezmoi` >= 2.74.2).
   Verify with `chezmoi decrypt ~/.local/share/chezmoi/encrypted_cosign.pub.age > /dev/null`.
3. Ensure `chezmoi`, `paru`, and `metapac` are installed (`paru -S chezmoi metapac`), then initialize and apply:
   ```sh
   chezmoi init --apply herobrauni
   cd ~/.local/share/chezmoi
   git remote set-url origin git@github.com:herobrauni/dotfiles
   ```
   `chezmoi apply` deploys `~/.config/metapac/` and triggers interactive `metapac sync` automatically whenever package groups change.

## Day-to-day commands

* Sync missing declared packages: `metapac sync`
* Audit manually installed packages/extensions not in `metapac`: `metapac unmanaged`
* Prune unmanaged packages (always review interactively): `metapac clean`
* Update all backends: `metapac update-all` (or `up` in fish for `metapac` + `mise` + `uv`)

## Fresh-host system services & PAM (`oo7`)

Enable system services as needed:
```sh
sudo systemctl enable --now greetd docker libvirtd incus.socket ufw cups.socket bluetooth
systemctl --user enable --now oo7-daemon.service
```
The display manager is `greetd` with `noctalia-greeter` (`noctalia-greeter` is declared in
`dot_config/metapac/groups/desktop.toml`). Configure `/etc/greetd/config.toml`:
```toml
[terminal]
vt = 1

[default_session]
command = "/usr/bin/noctalia-greeter-session"
user = "greeter"
```
And configure `pam_oo7.so` in `/etc/pam.d/greetd` (replacing `pam_gnome_keyring.so` /
`pam_kwallet5.so`) so `oo7-daemon` unlocks the login keyring automatically:
```text
#%PAM-1.0

auth        include     system-login
-auth       optional    pam_oo7.so

account     include     system-login

password    include     system-login
-password   optional    pam_oo7.so

session     include     system-login
-session    optional    pam_oo7.so              auto_start
```
Greeter appearance/monitor settings live in `/var/lib/noctalia-greeter/greeter.toml`
(sync with `noctalia-greeter-apply-appearance`, then
`sudo noctalia-greeter passwordless-sync enable brauni`).
