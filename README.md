# Kill in Plain Sight

**[Play Kill in Plain Sight](https://kill-in-plain-sight.plain-sight-games.workers.dev)**

A social deduction game for an evening or weekend with friends and family. Everyone can play, including the admin. Every round randomly assigns fresh killers. The interface centres on one current task, with extra information in small menus.

## Play

Game names are unique until seven days after creation, even if play ends early. Player names are unique within each game, including players who leave. Both checks ignore case and extra spaces. A returning player signs back in with their existing name and player code.

1. **Create game.** The Game Master enters their name and a Game name, chooses a private four-digit player code, and sets the round length using separate Hours and Minutes dropdowns, defaulting to 0 and 30. Minutes can be 0, 15, 30 or 45. Hours run from 0 to 24, with “More…” allowing any larger whole-hour value. Choosing 0 hours selects 15 minutes if minutes were zero. Their signed-in Game Master identity unlocks Start, Call Court, Finish voting, Pause, Resume and End.
2. **Share an invite.** Both admins and players have **Share link** and **Show QR code** buttons in the lobby and on the main Game screen during rounds, voting and results. New players wait until the next round starts. Share only with people playing. Keep personal player codes private.
3. **Join.** Open the shared link, scan the QR code, or choose **Join a game** on the homepage and enter the shared six-character game code or paste an invite link. The entrance shows the Game name. New players enter their name and choose a private four-digit code. Returning players choose **Return to my player** and use their name and code. Shared devices use **Switch player** to hide the current identity and sign in as someone else. Recent games on the homepage make previously used games easy to find.
4. **Start.** The Game Master starts when everyone has joined. There must be at least two ready players. The Game Master receives a normal role and cannot inspect anyone else’s role.

| Active players this round | Killers |
| --- | ---: |
| 2 | 0 or 1, drawn each round |
| 3–5 | 1 |
| 6–8 | Game Master chooses 1 or 2 |
| 9–30 | Game Master chooses 1, 2 or 3 |

The Game Master chooses the count before each new deal, from the options allowed by the ready roster. Each round uses a fresh weighted draw with the server’s cryptographic random generator. Players with fewer killer turns than expected for the rounds they have played get higher odds. The calculation accounts for each round’s group size and killer count; sitting out adds no opportunities, and new players start with a neutral weight. Weights stay between 25 and 400 around a neutral 100, so everyone remains eligible and consecutive killer turns are still possible. Existing scores and current roles are preserved; the weighting applies at the next deal.

Invites retain their cryptographically random 256-bit key (`?invite=…`). The six-character Game code is also an intentional shared entry route, displayed in **Show QR code** with a Copy game code button. The homepage lookup accepts that code or a full same-origin invite link, making it possible to paste an invitation inside an installed Home Screen app. `access: "code"` selects code-based discovery, joining and sign-in; it is not an authentication secret. Explicitly supplying an incorrect invite still fails, including in code mode. Both previews return only the Game name, identifier and expiry; roles, players and scores require a player session. Anyone holding the invite or game code can join, so keep both within the group. Old six-character `?game=` / `?room=` links continue working under the same seven-day policy.

QR codes are generated locally from the same invitation URL as Share link and contain no personal player code or session token. Share link opens the device share menu when available and otherwise copies the invitation. QR codes are unavailable in the demo and for new joins after a Game ends. Returning players can still use their invite and private code to view completed scores until expiry.

## Two-player rounds

Rounds default to 30 minutes. Before each round the Game Master can adjust the duration in 15-minute steps. Starting the round saves that duration for the next setup. The round type uses the number of ready players at each deal, rather than a fixed game setting. Exactly two active players draw a 25% chance of no killer and a 75% chance of one killer, independently at each new deal. Player-facing rules keep the odds unspecified: there may be one Killer, or both players may be Innocent. When there is a killer, the existing weighted draw selects them. A both-Innocent round uses no murder task or recognition signal and consumes neither task deck. Three or more active players use the count chosen before the round, within the ready-roster limits above.

The actual two-player killer count is hidden in `publicView`, including for waiting players and the Game Master, until that round's results. Both roles' private information remains separate. `roundMode` safely identifies the rule set; `traitorCount` is null while an unrevealed two-player round is in progress. `nextTraitorCount` is null for two ready players because the next count has not been drawn. Ending an unfinished round does not disclose its hidden count.

Either correct verdict earns +2, a wrong verdict costs 1 and a missed ballot costs 2. Choosing No killer skips the attacker question. A completed and reported two-player task earns +3 if the Innocent chooses No killer, +1 if they accuse the Killer but miss the attempt, 0 if they spot the attempt, or +1 if they miss the vote. Reporting no completed task earns 0 if the Killer escapes or −2 if caught. There is no most-accusations penalty for a two-player Innocent.

New arrivals wait until the next deal. Sit-outs and **Leave game** also affect the next deal; neither changes existing roles or ballots mid-round. Leave marks only that player as left and not ready, preserves their name, code and scores, and returns the device to the entrance screen. Signing back in marks them as present but does not automatically make them ready: choose **Play next round** to return. Switching player does not mark anyone as sitting out. If fewer than two players are ready, results stay visible and the next round cannot start until at least two are ready.

When the Game Master chooses to sit out, **Choose another Game Master?** offers a named replacement or **Sit out and stay Game Master**. Leaving requires a replacement or the existing End game confirmation. The server transfers the single `adminId` and changes the departing player's readiness in one version-checked write. Only the current Game Master can pass control, and the replacement must be a different player in the same game who has not left. A sitting-out player or late arrival can take over. Pausing does not block handover. The previous Game Master immediately loses the controls, including on other devices; stale or competing transfer requests cannot take control back. Neither player changes their existing private code or token. Returning does not restore previous Game Master privileges. The new Game Master receives a dismissible **You are now the Game Master** message when their screen next updates, including after signing back in. Transfers do not change roles, ballots, timers, results or scores and need no database migration.

A game can move from two players to a group and back repeatedly, with its chosen duration, scores, completed results and task history preserved. Results record the mode and distinguish an explicit No killer vote from a missed ballot.

## Most Likely To questions

In rounds with at least three active players, every active player receives the same one question from [content/most-likely.json](content/most-likely.json) when viewing their private role. Choices include all other participants in that round, including Killers. Killers and Innocents can both answer. Two-player rounds skip the feature entirely, even when other people are waiting to join.

Submitting hides the private role and returns everyone to the same neutral screen. Players can reopen their instructions, but a saved answer cannot be edited or submitted twice. The normal round timer runs throughout; answers are optional, have no points or penalties, and never hold up play. Pausing blocks submissions. Court opening closes submissions, including when it is called early or the round deadline is reached.

One shared question is drawn at each eligible deal, without repeats until the independent 45-question bank is exhausted. The question, draw history and answers persist in the existing saved Game state, so refreshing or signing back in does not redraw it. The electorate and answer choices use the fixed current-round roster; joining, leaving or sitting out affects the next deal. Existing rounds without a question finish unchanged and get the feature at their next eligible deal.

Before results, only the current player's own question and saved answer are returned to them. No public answer status, completion time, answer count or tally is exposed. The existing Court submission indicators still describe only Court ballots. Cross-game authentication and version-checked writes protect answers like other game actions. Results and history include only the question and all top chosen names, including any number of tied names. They never reveal vote counts, individual answers or voters. The reveal heading is **The group has spoken**. Saved answers from rounds started before all-player participation remain valid, and Killers can answer the existing question while that round is still playing. No answers produces a simple empty-result message. Discarding a round leaves this unscored summary available without affecting points or awards.

`tests/most-likely.test.mjs` checks eligibility, privacy, timer boundaries, reconnects, immutable answers, ties, draw cycles, roster changes and unchanged scoring. The local-only `node tests/most-likely-flow.mjs` checks the same flow through the API, including concurrent submissions and isolated games.

## A round

- Everyone privately checks whether they are innocent or a killer. Roles start hidden and hide when the page goes into the background.
- Multiple killers receive the same recognition signal: a word, phrase, sound or gesture to help recognise each other. Names remain secret. A lone killer acts alone.
- All killers receive the same murder task. At least one must perform it on their chosen innocent. Coordination happens in person, and actual actions use an honour system.
- The Killers share **two task changes per round** before Court. A solo Killer uses **Change task** directly, with confirmation. With multiple Killers, any Killer can **Request change**, but every other Killer must accept: both other Killers in a three-Killer round. One rejection keeps the task and blocks all further requests from every Killer until the next round, even if changes remain unused. Only one request can be open at a time. Requests and responses stop while paused; Court and End game close pending requests. Killers who leave or sit out remain part of the current round and are still required to agree.
- Only request or accept a change before anyone has completed the current task. While a request is waiting, wait before attempting a murder. Anyone who has already completed it must reject. A new task may be harder or less suitable and cannot be undone. Physical completion continues to use the honour system. Each approved replacement excludes all tasks already offered that round, including across a deck-cycle boundary. After the second approved change the screen says **No change left.** Rejections draw no replacement and lock further requests until the next round.
- Requests live only in private Killer instructions. The role card keeps the signal, task and matching-victim reminder visible. Optional change controls sit in a collapsed **Task options** section, with the remaining allowance or rejection lock in its heading. An open request stays visible outside that section with **Review task change**. A waiting popup shows anonymous acceptance counts and each Killer's own locked answer. Other Killers open their role to respond; opening private instructions checks for the latest request immediately. Closing the popup does not cancel the request. Hide role and backgrounding conceal the popup too. Requests never expose Killer names, identities or votes to Innocents or waiting players. Stored request revisions, round/task snapshots and request identifiers reject stale or replayed requests. D1 version-checked writes keep simultaneous approvals from replacing the task or spending a change twice. Existing saved games need no migration.
- After the chosen round length, Court opens. The length defaults to 30 minutes and the Game Master can adjust it between rounds. The Game Master can open it sooner using **Call Court** above the countdown. Innocents accuse one other player and explicitly answer Yes or No to “Do you think someone tried to murder you this round?” Neither answer is preselected. Both answers must be given before locking the ballot, and both appear in the confirmation and private submission. Killers report one victim or “No murder”. With multiple killers, choosing a victim also requires an explicit Yes/No answer to “Did you personally complete the murder task on [Name]?” Neither answer is preselected, and changing the victim clears it. A solo killer naming a victim implicitly confirms completing the task. Both answers are shown before locking and in the private locked submission. Everyone’s submission is final. No victim or report is revealed during voting.
- At least half the active players submitting starts a five-minute deadline. All submissions in closes immediately. Before halfway, there is no voting deadline. Both accusation ballots and murder reports count towards submission progress. Everyone can see who has submitted and who has not, while roles and choices stay private until results.
- The Game Master can choose **Finish voting**, confirm the submission count and close a stalled vote at any point, including before halfway. Missing innocent votes receive the usual missed-vote score; missing killer reports count as no report. Repeated requests cannot award points twice.
- In rules version 15, each Killer reports their own completed task or No murder. Any completed task on an Innocent earns individual points. Two or three Killers completing the task on the same Innocent each get a coordination bonus. Killers can optionally guess teammates unless they bought the reveal. Innocent accusations alone determine Court votes. Earlier rounds preserve the matching-report and accomplice rules.
- Roles, accusations, reports, murders, attempts and points appear together. The victim’s name is followed by the murder method, such as “Method: Sticker”. This task snapshot is saved in past rounds too; results completed before this update have no recorded method. A personal reveal can say: “You were murdered. Alice and Ben both killed you.”
- Results remain on screen until the Game Master chooses **Start next round**. There is no countdown or time limit between rounds. Players can sit out or return without losing their score. New arrivals receive a role with everyone else when the Game Master starts. At least two players must be ready; otherwise the start button is disabled and the results remain visible.
- The group chooses when to finish; the Game Master ends the Game. An unfinished round earns no points.

The mobile round screen uses a compact countdown and Game Master toolbar so the role and ballot appear sooner. Role cards show the recognition signal and task first, with supporting points under **Scoring and rules**. While a role is revealed on phones, **Hide role** remains at the bottom of the screen. Ballots explain any missing required answer before submission. Court radio choices support arrow keys, Home and End, with one tab stop for the group. Results show compact expandable rows with each player's role, round points and total; the signed-in player's breakdown starts open. Personal text uses You for that player and names other players when their rows are opened. The same layout is used for past rounds. Player-facing wording uses **Court**, while existing saved game fields and action identifiers remain compatible.

The current round number is prominent, with a brief reminder to check the new role after each deal. The Game Master’s Start, Start next round, Call Court, Finish voting, Pause/Resume and End buttons appear on their main Game screen, above the round content. Only the actions available in the current phase are shown. Calling Court, finishing voting and ending a Game require confirmation. The Game Master can pause a round or voting. Results already wait for the Game Master, so no pause is needed between rounds. Older saved Games paused on results can still be resumed. Pause freezes all countdowns and prevents ballot submissions. Joining, signing in and choosing next-round readiness remain available. Resume preserves the time that was remaining. Resume a paused Game before calling Court early or finishing voting.

## Final rounds, standings and awards

Pressing **Start next round** opens a choice with two buttons: **Start** and **Start as final round**. The same choice appears from **Start game** in the lobby, allowing a one-round game. Opening or closing this choice does not start a round or change roles. Only pressing **Start** or **Start as final round** deals the new roles. There is no separate planning control. The final-round flag and new deal are saved in one atomic, version-checked write. Both choices check the current round and saved final designation, so a stale dialog or competing request cannot start the wrong round or deal twice. Failed starts, including fewer than two ready players, do not change the designation.

A final round completes through normal Court and results. **Finish game** needs confirmation after review and any dispute. **Keep playing** from final results opens the same start choice, with either a normal or another final round available. During a final round, Keep playing can remove that designation without starting another round. If a final round is discarded, Start next round offers the same two choices and deals new roles; the discarded round stays out of scores. Open disputes and paused games block starts, and at least two players must be ready. Ordinary End game remains available whenever the existing rules permit it. Confirmed games cannot continue or accept disputes.

Older saved games and final-round plans remain readable. The earlier `setFinalRound` action is retained for cancellation, but a start request without an explicit boolean `asFinal` is rejected without dealing roles. An older open page must refresh to show the two-button choice. Confirmed start requests send `asFinal`, the completed round number and `expectedFinalRound`, overriding a previous plan only when those values match. Cancellation and Game Master handover keep their existing safeguards. No database migration or scoring change is needed.

Every ended game shows the highest-scoring player prominently, then final standings and factual awards. Equal total scores share a place and a win, with competition ranks such as 1, 1, 3. Players with no completed, counted rounds are unranked and cannot win merely because their initial zero exceeds other players' negative totals. Ranking still uses total points, not averages. Players who leave retain their earned place. Games with no counted rounds show no winner or awards.

Each leaderboard row shows **rounds played** alongside points. Counts are derived from completed result rosters, including a player who missed the ballot, rather than joins, current readiness or number of submissions. In-progress, unfinished and discarded rounds do not count. Sitting out does not add a round. This applies immediately to older saved games without new counters and stays correct after a discard. The current active roles and ballots are never used to reveal statistics.

Awards use only counted result snapshots: **Most murder tasks completed** counts each Killer who personally completed the task on an Innocent, even when spotted. Mistaken attacks do not count. Before version 15, only performers of confirmed shared or solo murders count. **Most correct accusations** counts an Innocent naming a Killer, whether or not that Killer received the most votes. Correct No killer answers do not count as accusations. **Most murder attempts spotted** counts a correct named-attacker answer worth +1, including a failed coordinated murder. Each correct name counts, even when other names were wrong. Version 11 requires all selected names to be correct. Versions 4–10 keep their original Yes/No award rule. Older results without an awareness answer add no guessed award. Tied leaders share an award. Zero-value awards are not shown, and awards never change any points.

`lib/game/standings.mjs` derives standings and award counts without mutating scores or history. `tests/final-rounds.test.mjs` covers existing saved plans, handover, final confirmation, disputes and replays, joining and sitting out, ties, negative totals, awards and legacy results. `tests/round-start-choice.test.mjs` covers both explicit start choices, stale and duplicate requests, failed starts, final continuation, stored-plan overrides, disputes, readiness and groups from two to thirty. `node tests/round-start-choice-flow.mjs` checks simultaneous start choices, authentication and final confirmation through the local API. The local-only `node tests/final-rounds-flow.mjs` additionally checks real concurrent requests and cross-game authentication.

## Disputed rounds

Murder tasks use an honour system. A Killer must complete the task on one chosen person per round. An unfinished action or a name-only report does not establish a completed attempt. A completed task still counts for awareness scoring even when the murder fails due to mismatched reports, and the target does not need to have noticed or remembered it. Normal rounds have no extra victim-approval step.

After results, any participant from that round can open **Dispute this round**, once, before the next deal. The fixed electorate includes every player in that completed round, including Killers and victims. Waiting arrivals and players who sat out that round cannot vote. Leaving or changing next-round readiness does not change that electorate. Players discuss in person and privately choose **Keep this round** or **Discard this round**, with confirmation and no changes after submission. Only the player's own choice and the total submission count are returned while the vote is open.

The two-minute dispute timer starts immediately. A strict majority of the full electorate can settle either choice early. At all submissions or the exact deadline, an equal positive vote count can award one extra point to the opening Game Master's submitted choice, provided the resulting count reaches that same full-electorate majority. Partial ties cannot settle early. A small responding minority cannot discard the round. An Game Master who did not participate or did not vote has no extra point. In a two-player tie, the Game Master's vote decides. The tie-breaker is snapshotted at opening so a handover cannot change an underway decision. Without a majority to discard, keep is the default at timeout.

Next round, pause and End game are blocked while the dispute is open. Sharing, sign-in, readiness and Game Master handover continue to work. The deadline is persisted in the existing indexed scheduler and also checked on authenticated requests. Rejected late actions still save any independently due transition, without committing invalid action changes. No new Court notification is sent for a dispute.

Discarding subtracts each saved signed round delta exactly once, including all bonuses and penalties. Earlier scores and history stay intact. The discarded result and history record zero counted deltas, corrected totals, original deltas/totals for audit, and **Round discarded by group vote**. Presentation replaces murder claims and scoring explanations with the discarded outcome. Kept rounds retain their scores unchanged. The final review stores aggregate counts and a tie-break explanation, not individual choices. Each decision is final, and the Game Master starts a fresh round with new roles when ready. Discarded rounds still count as role exposure for the weighted Killer draw because those turns were played. Task draw history is retained. Existing game schemas and older saved rounds require no migration.

## Scoring

Only innocent accusations count. Court identifies the highest accusation total across the whole group, including ties and requiring at least one accusation. A spotted attempt occurs only when the victim correctly names their own attacker. Killer reports are never accusations.

### Innocents

One accusation earns +3 if correct or −1 if wrong. With several accusations, one, two or three correctly identified Killers earn +3, +4 or +5 in total. Deduct 2 for each wrong name on a multiple accusation. Missing the vote costs 2. In groups of three or more, an Innocent who receives the most votes (including a tie) loses 1 extra point only if they receive at least two votes. Being murdered has no separate penalty.

The attacker question adds 1 per correctly selected performer and deducts 1 per wrong selection. Only accused people are eligible. A matching report without personal completion does not qualify. Choosing nobody earns 0 if correct and −1 if any task was completed on the voter, even if the overall murder failed. The attempts spotted award counts correct names independently of deductions.

### Killers in groups of three or more (rules version 18)

| Court outcome | Independent task | Coordinated task | Sole Killer |
| --- | ---: | ---: | ---: |
| No votes against you, Innocents voted | +4 | +6 | +6 |
| Suspected below the highest vote total | +3 | +5 | +4 |
| Identified by Court, attempt unnoticed | +2 | +4 | +2 |
| Attempt spotted by the victim | 0 | +1 | +1 |
| No Innocents voted | +2 | +4 | +3 |

At least two Killers must personally complete the task on the same Innocent to earn the coordination bonus. Each unnoticed performer earns 2 bonus points and each spotted performer earns 1 bonus point. A spotted attempt takes priority over Court votes. Version 15 used the Court-based task score and two-point bonus for all performers. Each Killer can complete the task on one target. No task earns 0 if uncaught or −2 if identified by Court, and a missing report costs −2. A mistaken attack on another Killer deducts 2 extra points from the performer; from version 18, the target also loses 1 point once per round, regardless of the number of attackers.

With multiple Killers, a private Court question offers up to one guess per other Killer. Each correct guess earns +1 and each wrong guess costs −1. Skipping earns 0. Buying the teammate reveal costs 2 points and removes the guess question. Guesses never count towards Innocent vote totals.

Two-player task rewards are described above. Version 15 records every valid target, separates spotted and unspotted performers, and retains the shared task and signal in the round history. Version 17 increases the sole Killer's suspected score from +3 to +4 when the attempt goes unnoticed. Completed and underway rounds retain their saved rules.

### Next-round attendance

After results, **Start next round** opens attendance for everyone. Players can confirm or sit out, including late arrivals. The Game Master can sit out absent players or mark waiting players ready. A player who was sat out can opt in before the next round starts. With at least two confirmed players, **Start game** opens the Killer count and the choice of **Start** or **Start as final round**. Unanswered players sit out when roles are dealt. The Game Master can finish the game without opening another setup.

## Editable phrases and tasks

The complete library is in **[content/tasks.json](content/tasks.json)**. **[content/README.md](content/README.md)** explains how to add and edit entries. Editing the library is separate from gameplay; the Game Master does not choose or edit tasks. The library contains 31 recognition signals and 67 distinct murder tasks, including 43 suitable for Close Quarters. Each list is drawn without repeats within a Game until all its entries have been used, then a new random cycle starts. The next cycle avoids repeating the immediately previous entry when alternatives exist. Recognition signals are only drawn for rounds with multiple killers. Draw history survives signing in again and server restarts. The engine validates required fields and duplicate identifiers. Repeated suggestions were consolidated into one entry per distinct task, so duplicates do not bias the draw. Already assigned tasks and past result snapshots are kept; new deals and approved replacements use the updated library.

The demo offers 2, 6 or 9 players and either role. The first round demonstrates 1, 2 or 3 Killers respectively. Later rounds use the usual draw. Use **Call Court**, submit your answers and choose **Finish voting** to simulate the other players. This simulation runs only in the demo.

When Court needs another answer, choose **Continue** and review both steps before submitting. Two-player rounds skip the follow-up when an Innocent chooses No killer. At results, tap your score to see the breakdown. If someone disputes a round, eligible players can vote in the pop-up or review the results and reopen the vote.

In both game types, the sneeze signal excludes Bless you and the thumbs-up signal excludes Thumbs-up. This also applies to replacement tasks. The signal stays the same during a round.

## Private codes and storage

- New Game Masters and players choose exactly four digits, including leading zeros, when creating or joining. Returning requires the Game, player name and code. Names are unique within a Game after Unicode, case and whitespace normalisation. Different people may choose the same digits. Version 2 login hashes bind the normalised name, code and Game-specific salt; the server stores only the hash. Existing generated six-digit accounts keep their original codes. Older clients that omit a chosen code continue receiving a generated six-digit code, and legacy `adminPasscode` remains supported. A supplied name must match a legacy code owner; unnamed six-digit login remains available to older clients. Code entry is throttled after eight failed attempts from the same network address in the same Game, with a one-minute block. There is no code-changing or approval-based recovery feature.
- Signing in creates a long, random bearer session. Up to five sessions per player can remain valid, allowing the same identity to return on another device. A personal code never grants access to other players.
- Each tab keeps its active session in session storage, and the device remembers one signed-in player per Game in local storage until switching, leaving or expiry. Only sign-in details are persisted; roles, tasks, ballots and revealed state are never saved there. Opening an invite selects only that Game, while the plain homepage shows the Recent games hub. Tapping a remembered Game resumes its saved identity without retyping. Reopened roles and ballots start hidden. If a saved bearer session has been retired, the client can quietly renew it using that saved identity and code, verifying the returned player ID before accepting the response; failed network checks keep the session for retry. Existing tab-only sign-ins migrate automatically. Blocked browser storage does not stop joining, and a message asks the player to save their code if the device cannot remember it.
- **Recent games** stores at most eight Game cards separately from authentication, containing only the game code, Game name, last player name and timestamps. Cards survive switching or leaving, expire with the Game and never include private codes, bearer tokens, roles, tasks or ballot answers. Without a saved sign-in, a card opens the name-and-code form with the name prefilled. Browser storage is local to that browser or installed web app and is not synchronised between Safari, Chrome and Home Screen apps.
- **Switch player** first shows the private code with Copy code, Continue and Cancel. Leave game also shows it before its confirmation or required Game Master handover. Cancel keeps the session; completing the action clears the tab credentials, remembered identity, role, ballot choice and cached Game view. Other games remain separate, stale tabs cannot resurrect a deliberately switched identity, and tabs sharing the departed player are returned to the entrance screen. My player code remains available in the menu. Demo sessions are never remembered.
- Roles, ballots, private-code hashes and authentication data remain server-side. Public responses include only the current player’s active secrets; completed rounds reveal everyone’s game information as agreed.
- D1 stores the shared state. Compare-and-swap updates prevent concurrent submissions from overwriting one another or awarding points twice.
- Timers use server timestamps. Visible phones synchronise every 30 seconds during play or while paused, and every six seconds in the lobby, voting and results. Killers with an open task-change request use six-second checks until it resolves; other players keep the usual cadence. A peer request is first picked up by the next ordinary check, or immediately on returning to the game. Checks are also scheduled just after a running round/vote deadline. Returning to the Game or reconnecting checks immediately; hidden screens and ended Games do not poll. Failed checks back off to at most one per minute, reset after a successful response, time out after 15 seconds and never overlap another check. Playing and voting advance on the next authenticated request or the minute-by-minute server deadline check; results can settle an open dispute deadline, but only advance to another round through an authorised `nextRound` action with the expected completed round number, preventing duplicate or stale starts. Old saved result countdowns are cleared without dealing roles. Optional Web Push Court alerts work with the game closed. Players enable them under **Round alerts** and can send a test. iPhone/iPad players must save the invite page to their Home Screen and open that web app (iOS/iPadOS 16.4+). Notifications use the device’s normal sound/vibration settings where supported; delivery/display depends on the browser, connectivity and device settings. Timed alerts normally follow within about a minute; early-Court actions dispatch immediately. Existing client polling is unchanged.
- Games stop accepting access exactly seven days after creation. A Cloudflare scheduled handler runs every five minutes and permanently removes expired rows from the live database, including all names, scores, history, code hashes and sessions stored in that row. Reading an expired Game also deletes its row; creating a Game provides another cleanup backstop. Cloudflare Time Travel recovery backups on the Free plan may retain a copy for up to a further seven days. Create, invite and How to play screens explain expiry and deletion.
- Earlier prototype Games are not migrated. Their API response asks users to create a new Game. No version of the earlier prototype was published.

## Development

Requires Node.js 22.13+ and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
node scripts/configure-portable.mjs
pnpm build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_spicy_nemesis.sql
pnpm dev
```

Apply the initial migration only once to a new local database. There is no schema change for this revision; Game state and code hashes live within the existing JSON state column. `pnpm db:generate` is only needed after editing `db/schema.ts`.

```sh
pnpm test
pnpm check
# With a local preview running, exercise shared logins and a complete round:
node tests/live-flow.mjs
node tests/two-player-flow.mjs
node tests/invites-isolation-flow.mjs
```

The live-flow script creates its own disposable local Game and uses the Game Master’s next-round action to advance after results. It refuses remote origins and only uses normal game actions. The separate invitation/expiry integration test changes only its disposable local rows to exercise old-format invites and expiry. The random-assignment checks cover weighted odds, eligibility, early Court sessions, stored Game restoration and changing active groups of 3, 4, 3, 6 and 6 players. The live-flow script checks ten independent players, shared-code sign-in, configured round lengths, majority and minority murder scoring, saved murder methods, exact reveal wording, paused voting, late arrivals, new-round assignment, finishing a vote before halfway, concurrency and throttling.

The dispute integration test (`node tests/disputes-flow.mjs`) checks concurrent opening, parallel majority votes, exactly-once reversal, locked decisions, two-player Game Master tie-breaks, cross-game authentication and races between opening a dispute and starting a new round. It refuses remote origins and creates disposable local games.

The task-change integration test (`node tests/task-changes-flow.mjs`) runs only against a local disposable database. It checks simultaneous duplicate requests, sign-in persistence, the two-change limit, private metadata, pause/role restrictions, final murder-method recording, next-round reset and multiple-Killer rejection.

The invitation and isolation test creates separate games using the same Game Master name and code. It checks that only one concurrent claim succeeds for a game name or a player name, that older and ended games still reserve their names, and that names can be reused at expiry. It also checks that players, roles, sessions, scores, history and sign-in limits stay separate, mismatched invites and tokens are rejected, older invites still work and expired records are deleted. All integration tests refuse non-local origins. Cleanup unit tests execute real SQLite migrations and deletion queries, checking the exact expiry boundary and that active Games survive.

## GitHub and deployment

Source repository: **[davidwpf/In-Plain-Sight](https://github.com/davidwpf/In-Plain-Sight)**. It includes the source, migrations, lockfile and GitHub Actions checks.

GitHub can store and build the project. [GitHub Pages provides static hosting](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), while this live game also needs a server and shared database. This implementation runs on Cloudflare Workers with D1, or on Sites with managed D1 provisioning.

### Publish automatically from GitHub

Use Cloudflare Workers with a D1 database on the Free plan. GitHub Pages alone cannot run the shared Game API.

1. In Cloudflare, create a D1 database named `in-plain-sight-games` and copy its database UUID.
2. Create a Worker by connecting the `davidwpf/In-Plain-Sight` GitHub repository. Limit the GitHub connection to this repository and select the `main` branch.
3. Set the build command to `pnpm test && pnpm check && pnpm build:cloudflare` and the deploy command to `pnpm deploy:cloudflare`. Leave the root directory at the repository root.
4. Add build variables: `NODE_VERSION=24`, `PNPM_VERSION=11.25.0`, and `CLOUDFLARE_D1_DATABASE_ID` set to the actual database UUID. These are configuration values, not login credentials. Do not commit account credentials or API tokens.
5. Deploy. The deploy command applies pending migrations before publishing. Cloudflare supplies a `workers.dev` address and publishes subsequent updates pushed to `main`.

See [Cloudflare Git integration](https://developers.cloudflare.com/workers/ci-cd/builds/) for the connection and build settings. The database UUID must refer to a database in the same Cloudflare account as the Worker. `CLOUDFLARE_WORKER_NAME` can override the default `kill-in-plain-sight`, and must match the Worker name in the dashboard.

Phones check for updates every 30 seconds during ordinary play or while paused, and every six seconds in the lobby, voting and results. The local countdown still updates every second, with a check at round and voting deadlines. Calling Court early or pause/resume by another player can take up to 30 seconds to appear during play/pauses. Returning to the tab or recovering network connectivity checks immediately. Hidden tabs and ended Games make no polling requests. Failed checks progressively back off to 60 seconds; a successful check or player action restores the normal rate. A check has a 15-second timeout and the next check waits for the previous one to finish.

At 30-second intervals, twenty continuously visible screens use roughly 9,600 polling requests in four hours of ordinary play, compared with 48,000 at six-second intervals. Actual use includes faster lobby/voting/results checks, joins, actions and reconnections. The Workers Free limit is 100,000 requests per day across the account; long sessions or several Games can still reach it. `tests/polling.test.mjs` verifies request counts, phase changes, deadlines, pause/resume, backoff/recovery, hidden and ended Games, disposal and overlapping-request prevention with a controlled clock.

### Deploy from your computer

1. Install dependencies, select the portable profile and build as above.
2. Sign in to your Cloudflare account: `pnpm exec wrangler login`.
3. Create a database: `pnpm exec wrangler d1 create in-plain-sight-games`. Note the UUID returned by Cloudflare; see [D1 commands](https://developers.cloudflare.com/d1/wrangler-commands/).
4. Prepare the generated deployment configuration, apply migrations, and deploy:

```sh
CLOUDFLARE_D1_DATABASE_ID=your-database-uuid node scripts/prepare-cloudflare.mjs
pnpm exec wrangler d1 migrations apply DB --remote --config dist/server/wrangler.standalone.json
pnpm exec wrangler deploy --config dist/server/wrangler.standalone.json
```

Use the actual database UUID. `CLOUDFLARE_WORKER_NAME` can override the default `kill-in-plain-sight`. Configuration preparation includes the five-minute cleanup Cron trigger and itself does not deploy. Build output is ignored and must be regenerated for deployments. The live game is deployed to Cloudflare Workers with D1. Creation, joining, private codes, role privacy, pause/resume, early Court sessions, voting, murder resolution and scoring have been checked against the live service.

### Sites deployment

`.openai/hosting.json` retains the original Sites project identity and `DB` binding for compatibility. The live game uses the standalone Cloudflare deployment above. If using Sites as an alternative, follow its source-sync and publishing workflow and preserve the selected Site’s access settings.

## Game name

The player-facing name is **Kill in Plain Sight**, including browser metadata, the Home Screen app and Court alerts. The live Worker is `kill-in-plain-sight`, at `https://kill-in-plain-sight.plain-sight-games.workers.dev/`. It retains the existing `in-plain-sight-games` D1 database and GitHub repository. Players need to sign in again at the new origin, enable notifications there and replace Home Screen shortcuts that point to the former address. The former address and its invite links are not retained as redirects.

## Source map

- `app/page.tsx`: simple home, entrance, private role, ballot, results, player switching, Game Master controls and demo.
- `app/globals.css`: responsive styling.
- `app/api/game/route.ts`: Game API, player codes, sessions, throttling and durable updates.
- `lib/game/engine.mjs`: killer ratios, timers, pauses, ballots, murder resolution and scoring.
- `content/tasks.json`: editable phrase and task library.
- `tests/`: rule checks and the complete local API-flow test.

Kill in Plain Sight is an independent party game, with its own name, wording and design.

The interface uses a white background, black rules and sans-serif typography. The player-facing role is **Killer**. Stored role identifiers remain `traitor` to preserve existing Games and older clients; display helpers translate role names and recorded score explanations without changing saved points.

Saved role identifiers remain `faithful` and `traitor` for compatibility. Player-facing labels are Innocent and Killer, including historical scoring explanations; player names and recorded scores are not rewritten.

In version 6, a No killer ballot stores no awareness answer, even if a client with the older form sends one. Results mark the question as not asked, rather than a missed answer. Previously completed histories remain unchanged.

### Round notifications

- Standard encrypted Web Push uses `@block65/webcrypto-web-push` 2.0.0. No paid notification service or Apple developer account is required. The worker generates a stable VAPID identity once in the backend-only `push_config` table; its private key is never returned by an API or included in the client bundle. Keep D1 access restricted.
- Authenticated players can register a browser subscription, disable it, query its status, or send a test (at most once every 30 seconds per device). Only known HTTPS browser push providers are accepted and redirects are refused. A device belongs to one game/player at a time; switching/leave attempts to remove the former association. Up to three subscriptions are retained per player. Alerts contain no roles, player names, private codes, invite keys, tasks or ballots. The optional return invite stays in the service worker’s local IndexedDB only.
- Deadline metadata and one notification event per round are saved atomically with the optimistic game update. An indexed one-minute scheduled handler advances due rounds/votes and delivers queued alerts, including when all clients are closed. Cleanup still runs every five minutes. At most ten due games and thirty push sends are handled in an invocation; busy queues continue on the next scheduled invocation. Delivery leases and per-device round markers prevent routine duplicates; the OS notification tag replaces a duplicate after a delivery/acknowledgement interruption. Temporary failures retry for up to ten minutes while that round is still voting; expired subscriptions are removed. Paused, ended, already-voted and waiting players do not receive a voting prompt.
- Migration `0002_bizarre_apocalypse.sql` adds indexed scheduling/subscription/event tables, backfills existing deadlines, and avoids retroactive alerts for Court that is already open. Deleting a game cascades to its push subscriptions/events; the shared server identity remains for other live games.
- `public/sw.js` handles notifications only. It does not cache game pages or API responses, add offline gameplay, play audio or change polling. The manifest starts at `/`, showing the home hub and Recent games. Existing iOS icons may retain their older launch URL until re-added. Reopening an invite restores the remembered identity for that Game when available. External links cannot be guaranteed to open an installed Home Screen app; entering a game code or pasting an invite in its Join a game screen avoids that dependency.
- Physical iPhone/Android lock-screen delivery requires testing on the player’s device. Browser and OS permissions, Focus settings, low power/offline behaviour and provider outages can delay or suppress alerts; the game remains playable without them.

- Notifications omit the `silent` option so the browser/OS may use its normal alert sound and vibration. Custom notification audio is not requested or supported by Web Push. Silent/Focus modes, notification settings and browser support still apply. Opening Round alerts also checks for a service worker update so existing players receive notification changes after refreshing.

`tests/shared-task-changes.test.mjs` covers unanimous consent, final rejection locks, shared limits, privacy, stale requests, pauses, Court deadlines, roster changes, legacy saved rounds and score/history preservation. The local-only `node tests/shared-task-changes-flow.mjs` checks concurrent request/approval races through the real API, including cross-game authentication and Court opening at the same time as an approval.

## Round task in results

Completed rounds save a `murderTask` snapshot for every outcome, including failed attempts and no report. All players see its title and full instruction in the results and past-round view. A two-Innocent round saves `null` and says No murder task this round. Replacements use the final assigned task; later edits and rounds do not change the saved wording. `murderMethod` retains its existing successful-murder meaning. Older current results can use the task still saved on their Game, while unavailable old historical tasks are identified rather than guessed from a later round. The task remains private before results. A clear status panel tells non-admin players that the Game Master will start the next round, with appropriate messages for final rounds and open dispute votes.

## Chosen codes and returning-player checks

`tests/identity.test.mjs` covers four-digit validation, leading zeros, normalised unique names, shared digits under different identities, Game-scoped hashes and legacy six-digit accounts. `tests/recent-games.test.mjs` covers metadata privacy, expiry, limits, unavailable storage, shared-device sign-out and same-origin invite/code parsing. The local-only `node tests/four-digit-login-flow.mjs` checks mixed old/new accounts, Game isolation, stale-token credentials, wrong-name/PIN rejection, throttling and unchanged question, ballot and result persistence. No database migration is required.


## Multiple accusations and per-round Killer choices (rules version 9)

The Game Master chooses the number of Killers in the start confirmation, before pressing Start or Start as final round. The current ready roster determines the choices: two players retain the hidden zero-or-one draw; 3–5 players have one Killer; 6–8 players allow one or two; 9–30 allow one, two or three. The previous explicit choice is remembered and clamped to the next ready roster. A forced one-Killer round does not erase the larger preference. Late arrivals, departures and sit-outs affect the next round only. Roles are still drawn randomly with the existing weights. The start action can include the ready IDs to reject a stale roster before assigning roles.

In a version 9 round with multiple Killers, an Innocent selects between one person and the actual number of Killers. Each name can appear only once and must belong to another participant in that round. Unused choices cost nothing. Identifying one, two or three Killers earns +3, +4 or +5 respectively, then each wrongly accused Innocent costs 2 points. Choice order has no effect. One-Killer and two-player rounds keep their single-choice scoring. The murder-attempt answer and most-accusations penalty each apply once per ballot. The halfway timer counts submitted players, not selected names.

Only Innocent accusations contribute to vote totals. Each selected name receives one accusation from that ballot. The highest positive total, including all ties, remains caught; an uncaught Killer with at least one accusation remains suspected. Killer reporting and scoring are unchanged. Awards count every distinct correctly identified Killer, and discarded rounds add no awards or points.

The API stores all selections as `targetIds` alongside the first-choice compatibility field, and results retain `votedForIds` and a scoring breakdown. Only the submitting player can see their choices before results. Invalid, duplicate, self, out-of-round and excessive selections are rejected. Rounds already underway retain their saved rules; later versions keep these ballot and Killer-count controls.

Results reveal a saved recognition signal directly below the murder task. A missing historical signal is never inferred from a later round. Historical rounds describe the original murder reports and accomplices. Current rounds group independent murders, spotted attempts, mistaken attacks and coordinated attacks, and distinguish caught, suspected and unnoticed Killers. Vote counts are visible next to each player's role in the results list; the expanded details do not repeat that tally.

## Private Killer reveal (rules version 10)

A Killer with at least one teammate can choose Reveal other Killers before Court opens. The confirmation commits one two-point cost for that player and round. Only that buyer sees the other active Killers, as names and IDs in their own private view. Other players receive no purchase status, identities, notification or score change. The choice persists through reconnecting and task changes. It is reset when roles are dealt for the next round. Solo, waiting and Innocent players cannot buy it. Paused, stale, finished and pre-version-10 rounds reject the action.

The API stores one boolean per buyer in the current round and treats duplicate requests as the same purchase. Scores are unchanged until Court results. The fixed two-point cost is then added as a separate scoring-breakdown penalty, even when the buyer fails to kill, is caught or misses the report. It is not charged again on refresh. A discarded round reverses its saved net delta, refunding this cost with every other point. An unfinished round that ends without results remains unscored.

In versions 10–14, matching performers earn the individual task score and accomplice points apply to matching reporters who did not personally complete it. Version 15 allows independent murders and replaces accomplice points with a coordination bonus. Version 9 and earlier keep their saved suspicion scores and do not offer the paid reveal.
