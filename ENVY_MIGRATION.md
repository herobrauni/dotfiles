# `envy` Migration & Sync Guide (for Agent)

`envy` (AMD laptop) has drifted behind `deskbrauni` and still has older setups (`niri`, `sddm`, `gnome-keyring`, old packages/runtimes, possibly KDE/Plasma leftovers). Follow this checklist **in order** and verify interactively before removing anything system-critical.

---

## 0. Pre-flight Checks
1. Confirm hostname is `envy` (`hostnamectl`).
2. Confirm `~/.config/agekey.txt` exists (`chmod 600 ~/.config/agekey.txt`).
3. Ensure `chezmoi`, `paru`, and `metapac` are installed (`paru -S --needed chezmoi metapac`).
4. **Before removing or cleaning anything, inspect `envy`'s boot & hardware state:**
   - Bootloader: check if `envy` uses `limine`, `systemd-boot`, or `grub`. `dot_config/metapac/groups/base.toml` currently lists `limine`, `limine-mkinitcpio-hook`, `limine-snapper-sync`, `os-prober`. If `envy` uses a different bootloader, move `limine*` into `deskbrauni.toml` and add `envy`'s bootloader to `envy.toml` **before** running `metapac clean`.
   - Initramfs: check `grep ^HOOKS /etc/mkinitcpio.conf` (keep `plymouth` if it's in `HOOKS`).
   - Check `pacman -Qtdq` and `pacman -Qqe` before starting.

---

## 1. Pull & Apply `chezmoi` + `metapac sync`
```sh
chezmoi update
```
This deploys:
- `~/.config/metapac/` (`config.toml` with `enabled_backends = ["arch", "flatpak", "uv", "vscode"]` and `hostname_groups` for `envy`: `base.toml`, `desktop.toml`, `virt.toml`, `gaming.toml`, `envy.toml`).
- `~/.config/umbriel/config.toml` (templated to include `envy.toml`!).
- `~/.config/mise/config.toml` (`node = "26"`, `idiomatic_version_file_enable_tools = ["node"]`, `ggshield`, `lefthook`, `@bitwarden/cli`, `@earendil-works/pi-coding-agent`, `@opencode/cli`).
- `~/.config/xdg-desktop-portal/umbriel-portals.conf` (`Secret=oo7-portal`, `FileChooser=luciole;gtk`).
- `.chezmoiscripts/` (`01_metapac` interactive `metapac sync`, `02_mise`, `03_default_file_manager`, `04_systemd_user`, `50_agents`).

---

## 2. Switch Keyring (`gnome-keyring` → `oo7`) & Display Manager (`sddm` → `greetd` + `noctalia-greeter`)
1. Stop `gnome-keyring` and enable `oo7`:
   ```sh
   systemctl --user stop gnome-keyring-daemon.service gnome-keyring-daemon.socket
   systemctl --user enable --now oo7-daemon.service
   ```
2. Configure `/etc/greetd/config.toml`:
   ```toml
   [terminal]
   vt = 1

   [default_session]
   command = "/usr/bin/noctalia-greeter-session"
   user = "greeter"
   ```
3. Configure `/etc/pam.d/greetd` (adding `pam_oo7.so` so `oo7-daemon` unlocks at login):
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
4. Sync Noctalia appearance & set monitor scaling on `envy`:
   - Check output names with `noctalia-greeter outputs --details`.
   - Set `[output]` `scales` / `layout` / `refresh_rate` in `/var/lib/noctalia-greeter/greeter.toml` (`chown greeter:greeter /var/lib/noctalia-greeter/greeter.toml`).
   - Run `noctalia-greeter-apply-appearance` and `sudo noctalia-greeter passwordless-sync enable brauni`.
5. Switch services (**without** `--now` while in a live session):
   ```sh
   sudo systemctl disable sddm
   sudo systemctl enable greetd
   ```
6. **After logging into Umbriel via `greetd`:**
   - Re-authenticate `gh` (`gh auth login -h github.com`) inside a repo with `gh` (old `gnome-keyring` `login.keyring` secrets don't auto-migrate to `oo7`).
   - Verify `dot_config/umbriel/envy.toml` output names/modes match `umbriel msg outputs`.
   - Ensure `~/.config/autostart/com.rtosta.zapzap.desktop` runs Flatpak (`Exec=/usr/bin/flatpak run --branch=stable --arch=x86_64 --command=zapzap --file-forwarding com.rtosta.zapzap --hideStart`), not `/usr/bin/zapzap`.

---

## 3. Clean Up Old Drift (`niri`, KDE, Runtimes, CLI Duplicates, Bloat)
On `deskbrauni`, the following were intentionally removed or moved out of `pacman`:
- **Compositor / DE / Greeter:** `niri`, `cachyos-niri-noctalia`, `xdg-desktop-portal-gnome`, `nautilus`, `xwayland-satellite`, `gnome-keyring`, all KDE/Plasma packages (`plasma-*`, `kwin`, `spectacle`, `kodi`, `okteta`, `discover`, `octopi`, `shelly*`, `xdg-desktop-portal-kde`, `tesseract*`), and once `greetd` is verified on `envy`, `sddm`, `sddm-astronaut-theme`, `xorg-server` (unless kept as fallback).
- **Moved to `mise` (per-repo `.mise.toml` or global `dot_config/mise/config.toml`):** `kubectl`, `k9s`, `helm`, `helmfile`, `fluxcd`, `go-task`, `talosctl`, `yq`, `github-cli`, `bun`, `rustup`, `npm`/`nodejs` (plus `codex` and `kilo` removed completely).
- **Moved to `uvx` / removed:** `ansible` (use `uvx --from ansible-core ansible-playbook` via `ap` alias), `httpx`.
- **Other removed apps/tools:** `cachyos-zsh-config` + `zsh` + `vim` (only `fish`, `nushell`, `nano`, `micro` kept), `alacritty`, `kitty`, `wezterm`, `thunar`, `helix`, `zed`, `ex-vi-compat`, `github-desktop`, `heroic-games-launcher`, `protonup-qt`, `umu-launcher`, `gamescope`, `gamemode`, `mangohud`, `sunshine`, `nix` + `/nix`, `postgresql`, `cuda`, `winboat`, `wine`, `samba`/`smb`/`nmb`, `ntp`, `netctl`, `dhclient`, `xl2tpd`, `iwd`, `rbw`, `kopia*`, `zellij`, `kompose`, `distrobox`, `distrobuilder`, `glances`, `gtop`, `dux-gop`, `opentofu`, `terraform`, `speedtest*`, `aichat`, `llmfit`, `thefuck`, `markdown-oxide`, `cheat-bin`, `qt6ct-kde` (swapped to `qt6ct`), `unrar` (swapped to `ouch`), `zapzap` AUR (swapped to `user:com.rtosta.zapzap` Flatpak), `de.bund.ausweisapp.ausweisapp2` Flatpak, `io.github.glaumar.QRookie` Flatpak, `cachyos-hello`, `cachyos-kernel-manager`, `cachyos-wallpapers`, `cachyos-micro-settings`, `cava`, `os-prober`/unused fs tools (`jfsutils`, `nilfs-utils`, `f2fs-tools`, `xfsprogs`, `lvm2`, `dmraid`, `fsarchiver`).

### Safe `metapac` Reconciliation Order on `envy`:
1. Run `metapac unmanaged` and inspect everything listed.
2. Any `envy`-specific laptop packages you want to keep → add to `dot_config/metapac/groups/envy.toml`.
3. Any pure internal dependencies that CachyOS installed explicitly (`Required By != None` in `pacman -Qi`, including `greetd` & `greetd-agreety` pulled by `noctalia-greeter`, and `unzip` pulled by `proton-cachyos-native`) → mark `sudo pacman -D --asdeps <pkgs>`.
4. Run `metapac clean` **interactively** (never `--no-confirm`) and review every removal before confirming.
5. Enable needed services:
   ```sh
   sudo systemctl enable --now docker libvirtd incus.socket ufw cups.socket bluetooth tailscaled
   systemctl --user enable --now backrest.service foot-server.service mise-gc.timer oo7-daemon.service
   ```
