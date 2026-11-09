-- WezTerm config (chezmoi candidate)
-- NOTE: front_end = 'Software' is dead in wezterm >= 2026xxxx: it is accepted
-- silently but the GUI still initialises OpenGL (log: "OpenGL initialized!
-- OpenGL: NVIDIA GeForce RTX 3070 Ti"). There is no CPU renderer anymore.
local wezterm = require 'wezterm'
local config = wezterm.config_builder()

config.font = wezterm.font('Fira Code')  -- ligatures on by default (harfbuzz)
config.font_size = 12.0
config.window_padding = { left = 8, right = 8, top = 8, bottom = 8 }
config.check_for_updates = false

config.color_scheme = "Noctalia"
return config
