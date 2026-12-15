## Shared Second Brain
- Centralized infra/conventions/gotchas wiki lives at `~/second-brain`.
- **Before** modifying infrastructure, configs, deployments, or unfamiliar workflows: run `brain-sync --pull` first, then read `~/second-brain/index.md` and open only the 1–3 relevant pages.
- **After** hitting a non-obvious failure, workaround, or pitfall: read `~/second-brain/AGENTS.md`, log a concise entry in `~/second-brain/gotchas/`, update `log.md`, and run `brain-sync "<short summary>"`.
- Never silently overwrite contradictory facts in canonical docs (`infra/`, `runbooks/`, `conventions/`); flag conflicts in `inbox/` or with a warning callout.
