---
name: silverbullet-notes
description: "Read, search, create, and edit notes in the user's Silver Bullet vault via its HTTP API. Use when the user asks for a note or entry to be read, added, or changed (diary, log, calendar, index)."
license: MIT
---

# Silver Bullet Notes (HTTP API)

Read, search, create, and edit notes in the user's Silver Bullet vault at
`https://silverbullet.brauni.dev/notes` through its `.fs` HTTP API. There is no MCP
server involved — the API is plain HTTP with a bearer token.

## When to Use

- The user asks for a note to be created, read, searched, or changed in their Silver Bullet vault ("add an entry to X", "what's in my Y note").
- A dictated or pasted request references a note by name rather than a file path.
- Any job that ends in a dated log entry, a checklist item, or an update to a table inside a note.

Per-tracker conventions live in `references/seizure-calendar.md` (epilepsy log: path, entry structure, trigger and summary rules). Read it before touching that note.

## Go through the API, never the filesystem

The vault is served by Silver Bullet; its files may not exist locally and the server
owns indexing/sync. Use the HTTP API — do not hunt for a vault directory with
`find`/`grep` on disk or edit notes as local files. Disk edits bypass indexing and
can be overwritten by sync.

A request that names a diary, log, or index rather than a file path ("add this to
my dream diary") is this vault. Do not switch to searching the local filesystem
for a vault directory after the first API search comes back thin — the API can
list everything directly.

## Connection

- Base URL: `https://silverbullet.brauni.dev/notes`
- Token: `~/.config/silverbullet/token` (mode 0600). Never echo it; read it into a variable.
- Every request sends `Authorization: Bearer $SB_TOKEN`; writes and listings also
  send `X-Sync-Mode: true`.

```bash
SB_URL=https://silverbullet.brauni.dev/notes
SB_TOKEN=$(cat ~/.config/silverbullet/token)
```

### Recipes

```bash
# List all notes (names only)
curl -sS -H "Authorization: Bearer $SB_TOKEN" -H 'X-Sync-Mode: true' \
  "$SB_URL/.fs" | jq -r '.[].name'

# Read a note (URL-encode spaces / special characters; / may stay literal)
curl -sS -H "Authorization: Bearer $SB_TOKEN" -H 'X-Sync-Mode: true' \
  "$SB_URL/.fs/epilepsy/Seizure%20Calendar.md"

# Overwrite a note with the full content of a local file
curl -sS -o /dev/null -w '%{http_code}\n' -X PUT \
  -H "Authorization: Bearer $SB_TOKEN" -H 'Content-Type: text/markdown' \
  -H 'X-Sync-Mode: true' --data-binary @/tmp/note.md \
  "$SB_URL/.fs/epilepsy/Seizure%20Calendar.md"
# expect 200

# Delete a note (only when the user explicitly asks)
curl -sS -o /dev/null -w '%{http_code}\n' -X DELETE \
  -H "Authorization: Bearer $SB_TOKEN" -H 'X-Sync-Mode: true' \
  "$SB_URL/.fs/<path>"
```

Use `python3`/`jq` to build or transform the body into a scratch file under
`/tmp` (or `$TMPDIR`), then PUT it. Never hand-quote a large markdown body into
`curl --data` — write the file with a heredoc or an editor tool first.

## Editing rules (whole-file PUT)

The API has no in-place replace: you fetch the note, change the copy, and PUT the
whole file back. That is safe if you follow these:

- **Base every edit on freshly fetched content.** Never reconstruct a note from
  memory. If the user may have touched it in the UI, fetch right before writing.
- **Targeted edits only.** Change the lines/fragments you intend; keep every other
  byte of the note identical. A full-file rewrite that "improves" layout is a bug.
- **Change exactly the intended occurrences.** When a search pattern repeats,
  count matches before editing (`grep -c`) and predict how many should change.
  Anchor on a unique neighbouring line; keep matching case-sensitive.
- **Bulk fills:** when a pattern ending mid-line (e.g. `- Duration:\n- Type:`) could
  also match blocks whose `Type` already has a value, it would prepend and mangle
  them. Include the block's unique label (`**Event N — ~H:MM**`) in the anchor, or
  end the pattern on the following blank field line, and check the match count
  first.
- **Create = PUT of a new path.** There is no separate create call; PUT to a path
  that does not exist creates it. Never PUT to an existing note you have not just
  read — that overwrites it.

## Procedure — add a dated log entry

1. Search the listing (and note bodies if needed) to find the exact note path.
2. Read the note and copy its own structure. Structured logs often carry an HTML
   comment holding the entry template (`### YYYY-MM-DD` + `- Field:` lines) — that
   comment IS the format spec. Follow it exactly; never impose a nicer layout the
   user did not ask for.
3. Insert at the position the note dictates (most logs are newest-first: anchor on
   the `## Log`-style heading, not on a date you guess).
4. Update every derived value in the same pass — a monthly-summary count, a totals
   table, a linked index. An entry added without its summary bumped is a silent
   inconsistency the user will find later.
5. Leave fields the user did not dictate blank (`- Possible triggers:`,
   `- Medication taken:`). Never infer medical, dosage, or trigger data to fill a
   gap; a blank is honest, an invention is not. Record risk factors that were
   **present**, not the ones that were absent — "did not sleep enough the night
   before" is data, "slept enough" is noise the user will ask you to strip. When
   one circumstance spans adjacent entries (a short night followed by events on two
   days), use the same phrasing in every affected entry rather than paraphrasing it
   per event.
6. Re-read the note and confirm the entry landed where intended and the surrounding
   structure survived. A 200 from PUT only says the bytes were accepted.

## Finding things — and knowing when they are not there

- Listing (`GET .fs`) is cheap and decisive; run it before concluding a note or an
  entry does not exist. For folder checks: `... | jq -r '.[].name' | grep '^epilepsy/'`.
- Title matching is literal: a single stem misses inflected and umlaut forms —
  `grep Traum` finds nothing while `Träume/…` sits in the vault. Grep with a
  regex of alternatives (`Traum|Dream|träum`) across the listing first, and treat
  one thin result as inconclusive rather than as absence.
- Voice-note `Inbox/YYYY-MM-DD.md` notes store transcripts **truncated** to roughly
  the first line plus an `Audio/*.ogg` link. The note is not the transcript: anything
  past the truncation lives only in the recording, and reading bravely shows the
  truncated text. Report that the full text is unavailable and offer transcription —
  do not imply the note is damaged or that the diary is incomplete.
- When the user says "expand entry X" and X is nowhere in the vault, add **only**
  what they dictated: its own dated section anchored on a unique existing line,
  cross-linked to the nearest real entry, plus a question in the reply about whether
  it belongs inside that entry. Never write the missing entry yourself to make the
  anchor fit — a plausible reconstruction of the user's own memory is the one thing
  that must not be invented.

## Multiple events on one date

The note may say "one entry per event". Honour that without duplicating the date
heading: one `### YYYY-MM-DD`, then a labelled block per event
(`**Event 1 — ~2:30 am**` followed by the template fields). Mention the choice in
the reply so the user can ask for separate headings.

## Dates from dictation

A voice-dictated entry often names a vague day ("today's night") while quoting
clock times that already passed. File it under the date the speaker named, and
state the interpretation in one line so a mistake is cheap to correct. Never
silently re-date to the calendar day you think they meant.

## After a write

Report what was added, where, and any derived value you changed (e.g. "monthly
summary now 3"). Flag the interpretation calls you made — date choice,
split-vs-combined entries — as questions rather than burying them.
