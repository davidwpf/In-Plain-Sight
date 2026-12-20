# Editing recognition signals and murder tasks

Edit `tasks.json` in this folder. The library contains 31 recognition signals and 67 murder tasks, including 43 suitable for Close Quarters. These are site content, separate from admin controls and player settings.

Open Season includes every entry. Add `"seated": true` to a signal or task only if players can do it from their seats in Close Quarters. Leave the field out for Open Season only.

There are two independent lists. Add an entry by copying an existing one and changing its `id` and wording. Every entry needs a unique `id` within its list. Keep the JSON commas and quotation marks valid.

## Recognition signals

```json
{
  "id": "banana",
  "prompt": "Say “banana” during a conversation."
}
```

`prompt` describes the word, phrase, sound or gesture to use. Every killer receives the same signal and looks for others using it. A lone killer receives no recognition signal. The app does not observe or verify real-world actions.

Only `id` and `prompt` are required. Older question-and-answer entries can still include a non-empty `reply`; their two-part display is retained for rounds already in progress. The new single-signal entries leave `reply` out.

## Murder tasks

```json
{
  "id": "hold-object",
  "title": "Hold an object",
  "kind": "prop",
  "difficulty": "easy",
  "instruction": "Get your chosen person to hold an object for you."
}
```

All killers receive the same task. Each can complete it on their own chosen person, and Killers who complete it on the same Innocent earn a coordination bonus. The app uses their reports at Court to score the round.

- `title`: the short name shown on the killer screen and beside a confirmed victim in results.
- `instruction`: what the killer must do and what completes the task.
- `kind`: `spoken`, `action` or `prop`.
- `difficulty`: `easy` or `medium`.

Kind and difficulty help maintain the library; they do not change scoring or add Game settings. These tasks require the action described in the instruction to happen. Keep wording broad enough to suit different settings. Keep one entry per distinct task, rather than adding duplicate entries that would make a task more likely to be offered.

## Variety between rounds

Each Game draws from each list randomly without repeating an entry until the whole list has been used. It then starts a new random cycle, avoiding an immediate repeat when alternatives exist. The Killers share two task changes per round before Court. A solo Killer changes directly. With multiple Killers, any one can request a change, but every other Killer must accept. This requires all three in a three-Killer round. A rejection keeps the current task and blocks all further task-change requests until the next round, even if approved changes remain unused. Only one request can be open at a time. Court closes unanswered requests; pausing blocks new requests and responses.

Every approved replacement counts as a draw and excludes all tasks already offered that round, including across a deck-cycle boundary. Discarded tasks cannot be restored. The count, pending request and private responses survive signing in and server restarts; they reset at the next deal. A rejection lock also survives signing in and server restarts. Request status shows anonymous counts and only the current Killer's own answer. Names, voter identities and request details are not exposed to Innocents or waiting players.

Only change a task before anyone has completed it. While a request is open, wait before attempting a murder. Reject if you have already completed the current task. The replacement may be harder or less suitable, and it cannot be undone. Physical completion uses the same honour system as murder reports.

Recognition signals are only used up in rounds with multiple killers. The two lists cycle independently, and draw history is saved with the Game.

Edits take effect for new rounds and approved task replacements after publication. Current rounds retain their assigned signal and task until an eligible replacement is approved. New entries become available in the current cycle; removed entries are no longer drawn. Keep an existing entry's `id` when changing only its wording so the Game can recognise that it has already been used.

## Edit on GitHub

Open [tasks.json on GitHub](https://github.com/davidwpf/In-Plain-Sight/blob/main/content/tasks.json), sign in and select the pencil icon. Edit the wording, then select **Commit changes** and save to `main`. GitHub checks the file and Cloudflare builds and publishes it automatically; allow a few minutes for the update.

- Under `recognition`, edit `prompt`.
- Under `murders`, edit `title` and `instruction`.
- To add an entry, copy a whole existing entry and give it a new, unique `id`.

[GitHub checks](https://github.com/davidwpf/In-Plain-Sight/actions) show whether the tests have passed. You can also describe changes in plain English in Codex and ask it to update the library.

## Check changes locally

Run `pnpm test` to check the content structure, draw cycles and game rules. The library is bundled with the app, so editing the file requires a new build and deployment before it appears on the live site. Adding tasks does not require updating a hardcoded list in the tests; the checks validate content quality and game behaviour.

## Most Likely To questions

The separate [most-likely.json](https://github.com/davidwpf/In-Plain-Sight/blob/main/content/most-likely.json) file contains the 45 approved questions. Each entry has a stable unique `id` and a `prompt`, for example:

```json
{
  "id": "deserted-island",
  "prompt": "Who is most likely to survive alone on a deserted island?"
}
```

Edit `prompt` to change wording. Keep its existing `id` so games remember which questions they have used. Add an entry with a new unique ID to expand the bank. Prompts must also be unique. The same GitHub edit, commit and automatic publication process described above applies.

In a round with at least three active players, every active player sees the same one question. Killers and Innocents can both answer, and either role can be chosen. A player cannot choose themselves or someone outside that round. Two-player rounds consume no question. Questions use their own non-repeating draw cycle, separate from recognition signals and murder tasks.

Only the top chosen names are revealed with Court results, including all ties. Questions have no scoring effect. Current questions and completed result snapshots keep their saved wording after edits; new eligible rounds use the updated bank. Run `pnpm test` before publishing to validate the file and game behaviour.

## Court discussion questions

Edit `court-prompts.json` to change the optional discussion starters. Use `duel` for two players and `group` for larger rounds. Keep at least two different questions in each list. Avoid clues about roles, signals or tasks. Each game uses each question once before cycling through that list again.
