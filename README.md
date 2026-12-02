# Dotfiles (`chezmoi` + `metapac`)

- **chezmoi** manages dotfiles, `age`-encrypted secrets, and system hooks.
- **metapac** (`~/.config/metapac/`) manages declarative packages across `arch` (`paru`), `flatpak`, and `vscode`.
- **mise** (`~/.config/mise/config.toml`) manages distro-agnostic global & per-repo dev tools.

## Bootstrap on a fresh CachyOS host

1. Set hostname (`deskbrauni` or `envy` — used by both `chezmoi` and `metapac` `[hostname_groups]`):
   ```sh
   hostnamectl hostname WHATEVER
   ```
2. Copy your `age` private key to `~/.config/agekey.txt` (`chmod 600 ~/.config/agekey.txt`).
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
sudo systemctl enable --now sddm docker libvirtd incus.socket ufw cups.socket bluetooth
systemctl --user enable --now oo7-daemon.service
```
And configure `pam_oo7.so` in `/etc/pam.d/sddm` (replacing `pam_gnome_keyring.so` / `pam_kwallet5.so`) for automatic login keyring unlock.

## Post-Quantum `age` Key Migration (`envy`)

The repo's `.age` files and `.chezmoi.toml.tmpl` recipients have been migrated to post-quantum `age1pq1...` (`mlkem768x25519`) keys. On `envy`:

1. Place `envy`'s new PQ private key (`AGE-SECRET-KEY-PQ-1...` matching the `envy` recipient in `.chezmoi.toml.tmpl`) at `~/.config/agekey.txt` (back up the old key first):
   ```sh
   mv ~/.config/agekey.txt ~/.config/agekey.legacy.bak
   # write the new AGE-SECRET-KEY-PQ-1... key to ~/.config/agekey.txt
   chmod 600 ~/.config/agekey.txt
   ```
2. Pull the updated repo, refresh chezmoi's config, and verify decryption:
   ```sh
   chezmoi update --init
   chezmoi decrypt ~/.local/share/chezmoi/encrypted_cosign.pub.age > /dev/null
   ```
   (Ensure `age` >= 1.4.0 and `chezmoi` >= 2.74.2 are installed first.)
