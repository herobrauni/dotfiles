---
name: worktree-isolation
description: Isolate concurrent pi agent sessions in per-agent git worktrees using Worktrunk (wt). Use when multiple agents work in the same repo, when a new task should not disturb the current checkout, or when the user asks for a worktree or parallel agents.
compatibility: Requires `wt` (worktrunk) on PATH and the pi-worktrunk extension (`pi list` shows npm:pi-worktrunk).
---

# Worktree isolation with Worktrunk

Multiple pi agents editing one checkout overwrite each other's changes. Give each
session its own worktree via the `worktrunk` tool (registered by the pi-worktrunk
extension) or the `/wt` slash command. The session follows Worktrunk's directory
directive automatically — no manual `cd`, ever.

## Rules

1. **Before editing files, know where you are.** Run `worktrunk` with command
   `list` when unsure which worktree the session is in. `wt list` is the source
   of truth: it shows every worktree, its branch, dirty state, and activity
   markers (🤖 agent working, 💬 agent waiting).
2. **Starting a task that needs isolation:** call the `worktrunk` tool with
   `command: "switch"`, `args: ["--create", "<branch>"]`. Pick a short,
   kebab-case branch name derived from the task. The session moves into the new
   worktree (in TUI this happens after the turn ends; the tool returns
   `status: "queued"` — end the turn and wait for the continuation). The old
   session stays available via `/resume`.
3. **Never touch another agent's worktree.** A worktree showing 🤖/💬 belongs to
   a live session. Inspect read-only (`wt step diff --branch <name>`) if needed;
   do not `switch`, `remove`, `merge`, or edit there.
4. **Finishing:** commit the work, then `merge` (local squash-merge + cleanup)
   or push and open a PR; `remove` only after the work is merged or abandoned.
5. **Never pass `-y`/`--yes`** to worktrunk. Project-command approvals are the
   user's decision; the extension surfaces an approval dialog. If approval fails
   in a non-interactive session, tell the user to run `wt config approvals add`.
6. **Sequential calls only.** Issue one worktrunk call, wait for its result,
   then the next. In codemode, end the script immediately on `queued`/`stopped`.

## Spawning additional agents (user request only)

Only when the user explicitly asks to launch another agent:

```bash
wt switch --create <branch> -x pi -- '<task prompt>'
```

Run from the main worktree in a separate terminal/tmux pane. Each spawned pi
gets its own worktree and shows up in `wt list`.

## Pitfalls

- `wt` finds the repo from the current directory; the worktree is selected by
  branch argument. `-C <path>` targets another repo or an inspection command on
  a specific worktree — don't stack `-C` on a branch that already names it.
- Print/JSON mode (`pi -p`) cannot move sessions: a `switch` returns
  `status: "stopped"` telling where to restart. Fine for `list`/inspections.
- `wt merge` commits, rebases, merges, and cleans up in one step — it changes
  the main checkout too. Warn the user before running it.
