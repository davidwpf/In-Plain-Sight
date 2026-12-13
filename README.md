# Kill in Plain Sight

**[Play Kill in Plain Sight](https://kill-in-plain-sight.plain-sight-games.workers.dev)**

A social deduction game for an evening or weekend with friends and family. Everyone can play, including the admin. Every round randomly assigns fresh killers. The interface centres on one current task, with extra information in small menus.

## Play

1. **Create game.** The Game Master enters their name and a Game name, chooses a private four-digit player code, and sets the round length using separate Hours and Minutes dropdowns, defaulting to 1 and 0. Minutes show only 0 or 30. Hours run from 0 to 24, with “More…” allowing any larger whole-hour value. Choosing 0 hours selects 30 minutes to keep the minimum round length at half an hour. Their signed-in Game Master identity unlocks Start, Call court, Finish voting, Pause, Resume and End.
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

QR codes are generated locally from the same invitation URL as Share link and contain no personal player code or session token. Share link copies the invitation, ready to paste into a family or friends’ chat. QR codes are unavailable in the demo and for new joins after a Game ends. Returning players can still use their invite and private code to view completed scores until expiry.

## Two-player rounds

The default round length stays at 60 minutes, chosen before players join. The round type uses the number of ready players at each deal, rather than a fixed game setting. Exactly two active players draw a 25% chance of no killer and a 75% chance of one killer, independently at each new deal. Player-facing rules keep the odds unspecified: there may be one Killer, or both players may be Innocent. When there is a killer, the existing weighted draw selects them. A both-Innocent round uses no murder task or recognition signal and consumes neither task deck. Three or more active players use the count chosen before the round, within the ready-roster limits above.

The actual two-player killer count is hidden in `publicView`, including for waiting players and the Game Master, until that round's results. Both roles' private information remains separate. `roundMode` safely identifies the rule set; `traitorCount` is null while an unrevealed two-player round is in progress. `nextTraitorCount` is null for two ready players because the next count has not been drawn. Ending an unfinished round does not disclose its hidden count.

Innocents can accuse the other player or choose **No killer this round**. Correctly naming the killer earns +3; correctly choosing No killer earns +2; either wrong choice earns -1; missing the ballot costs -2. There is no most-accusations penalty for Innocents in two-player rounds. The attacker question lets them name the other player or choose Nobody tried to murder me, adding +1 for a correctly identified completed task, -1 for a wrong name or missed attempt, or 0 for correctly choosing Nobody. Choosing No killer skips that question and adds no awareness bonus or penalty. A No killer vote is an explicit submitted accusation ballot with a null target, not a missing vote. It counts towards the halfway timer and a successful killer's +2 escape bonus. Killer task/report and scoring rules stay the same: a solo killer naming a victim confirms carrying out the task.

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
- After the chosen round length, Court opens. The length is fixed for that Game and defaults to 60 minutes, including for existing Games without a saved duration. The Game Master can open it sooner using **Call court** above the countdown. Innocents accuse one other player and explicitly answer Yes or No to “Do you think someone tried to murder you this round?” Neither answer is preselected. Both answers must be given before locking the ballot, and both appear in the confirmation and private submission. Killers report one victim or “No murder”. With multiple killers, choosing a victim also requires an explicit Yes/No answer to “Did you personally complete the murder task on [Name]?” Neither answer is preselected, and changing the victim clears it. A solo killer naming a victim implicitly confirms completing the task. Both answers are shown before locking and in the private locked submission. Everyone’s submission is final. No victim or report is revealed during voting.
- At least half the active players submitting starts a five-minute deadline. All submissions in closes immediately. Before halfway, there is no voting deadline. Both accusation ballots and murder reports count towards submission progress. Everyone can see who has submitted and who has not, while roles and choices stay private until results.
- The Game Master can choose **Finish voting**, confirm the submission count and close a stalled vote at any point, including before halfway. Missing innocent votes receive the usual missed-vote score; missing killer reports count as no report. Repeated requests cannot award points twice.
- Reports confirm a murder only when a majority of the assigned killers name the same innocent: 1 of 1, 2 of 2 or 2 of 3. At least one matching reporter must also confirm personally completing the task. Matching reporters who did the task are murderers; the others are accomplices. Missing reports do not reduce the majority needed. Other named targets are attempted murders. Naming another killer cannot murder them and produces a failed attempt.
- Roles, accusations, reports, murders, attempts and points appear together. The victim’s name is followed by the murder method, such as “Method: Sticker”. This task snapshot is saved in past rounds too; results completed before this update have no recorded method. A personal reveal can say: “You were murdered. Alice and Ben both killed you.”
- Results remain on screen until the Game Master chooses **Start next round**. There is no countdown or time limit between rounds. Players can sit out or return without losing their score. New arrivals receive a role with everyone else when the Game Master starts. At least two players must be ready; otherwise the start button is disabled and the results remain visible.
- The group chooses when to finish; the Game Master ends the Game. An unfinished round earns no points.

The mobile round screen uses a compact countdown and Game Master toolbar so the role and ballot appear sooner. Role cards show the recognition signal and task first, with supporting points under **Scoring and rules**. While a role is revealed on phones, **Hide role** remains at the bottom of the screen. Ballots explain any missing required answer before submission. Court radio choices support arrow keys, Home and End, with one tab stop for the group. Results show compact expandable rows with each player's role, round points and total; the signed-in player's breakdown starts open. Personal text uses You for that player and names other players when their rows are opened. The same layout is used for past rounds. Player-facing wording uses **Court**, while existing saved game fields and action identifiers remain compatible.

The current round number is prominent, with a brief reminder to check the new role after each deal. The Game Master’s Start, Start next round, Call court, Finish voting, Pause/Resume and End buttons appear on their main Game screen, above the round content. Only the actions available in the current phase are shown. Calling Court, finishing voting and ending a Game require confirmation. The Game Master can pause a round or voting. Results already wait for the Game Master, so no pause is needed between rounds. Older saved Games paused on results can still be resumed. Pause freezes all countdowns and prevents ballot submissions. Joining, signing in and choosing next-round readiness remain available. Resume preserves the time that was remaining. Resume a paused Game before calling Court early or finishing voting.

## Final rounds, standings and awards

Pressing **Start next round** opens a choice with two buttons: **Start** and **Start as final round**. The same choice appears from **Start game** in the lobby, allowing a one-round game. Opening or closing this choice does not start a round or change roles. Only pressing **Start** or **Start as final round** deals the new roles. There is no separate planning control. The final-round flag and new deal are saved in one atomic, version-checked write. Both choices check the current round and saved final designation, so a stale dialog or competing request cannot start the wrong round or deal twice. Failed starts, including fewer than two ready players, do not change the designation.

A final round completes through normal Court and results. **Finish game** needs confirmation after review and any dispute. **Keep playing** from final results opens the same start choice, with either a normal or another final round available. During a final round, Keep playing can remove that designation without starting another round. If a final round is discarded, Start next round offers the same two choices and deals new roles; the discarded round stays out of scores. Open disputes and paused games block starts, and at least two players must be ready. Ordinary End game remains available whenever the existing rules permit it. Confirmed games cannot continue or accept disputes.

Older saved games and final-round plans remain readable. The earlier `setFinalRound` action is retained for cancellation, but a start request without an explicit boolean `asFinal` is rejected without dealing roles. An older open page must refresh to show the two-button choice. Confirmed start requests send `asFinal`, the completed round number and `expectedFinalRound`, overriding a previous plan only when those values match. Cancellation and Game Master handover keep their existing safeguards. No database migration or scoring change is needed.

Every ended game shows the highest-scoring player prominently, then final standings and factual awards. Equal total scores share a place and a win, with competition ranks such as 1, 1, 3. Players with no completed, counted rounds are unranked and cannot win merely because their initial zero exceeds other players' negative totals. Ranking still uses total points, not averages. Players who leave retain their earned place. Games with no counted rounds show no winner or awards.

Each leaderboard row shows **rounds played** alongside points. Counts are derived from completed result rosters, including a player who missed the ballot, rather than joins, current readiness or number of submissions. In-progress, unfinished and discarded rounds do not count. Sitting out does not add a round. This applies immediately to older saved games without new counters and stays correct after a discard. The current active roles and ballots are never used to reveal statistics.

Awards use only counted result snapshots: **Most murders completed** counts successful murders personally performed, including multiple performers of the same murder. Accomplices, failed attempts and mistaken attacks on another Killer do not count as completed murders. **Most correct accusations** counts an Innocent naming a Killer, whether or not that Killer received the most votes. Correct No killer answers do not count as accusations. **Most murder attempts spotted** counts a correct named-attacker answer worth +1, including a failed coordinated murder. All selected names must have completed the task on that player. Wrong, mixed, Nobody, missing and skipped answers do not count. Versions 4–10 keep their original Yes/No award rule. Older results without an awareness answer add no guessed award. Tied leaders share an award. Zero-value awards are not shown, and awards never change any points.

`lib/game/standings.mjs` derives standings and award counts without mutating scores or history. `tests/final-rounds.test.mjs` covers existing saved plans, handover, final confirmation, disputes and replays, joining and sitting out, ties, negative totals, awards and legacy results. `tests/round-start-choice.test.mjs` covers both explicit start choices, stale and duplicate requests, failed starts, final continuation, stored-plan overrides, disputes, readiness and groups from two to thirty. `node tests/round-start-choice-flow.mjs` checks simultaneous start choices, authentication and final confirmation through the local API. The local-only `node tests/final-rounds-flow.mjs` additionally checks real concurrent requests and cross-game authentication.

## Disputed rounds

Murder tasks use an honour system. A Killer must complete the task on one chosen person per round. An unfinished action or a name-only report does not establish a completed attempt. A completed task still counts for awareness scoring even when the murder fails due to mismatched reports, and the target does not need to have noticed or remembered it. Normal rounds have no extra victim-approval step.

After results, any participant from that round can open **Dispute this round**, once, before the next deal. The fixed electorate includes every player in that completed round, including Killers and victims. Waiting arrivals and players who sat out that round cannot vote. Leaving or changing next-round readiness does not change that electorate. Players discuss in person and privately choose **Keep this round** or **Discard this round**, with confirmation and no changes after submission. Only the player's own choice and the total submission count are returned while the vote is open.

The two-minute dispute timer starts immediately. A strict majority of the full electorate can settle either choice early. At all submissions or the exact deadline, an equal positive vote count can award one extra point to the opening Game Master's submitted choice, provided the resulting count reaches that same full-electorate majority. Partial ties cannot settle early. A small responding minority cannot discard the round. An Game Master who did not participate or did not vote has no extra point. In a two-player tie, the Game Master's vote decides. The tie-breaker is snapshotted at opening so a handover cannot change an underway decision. Without a majority to discard, keep is the default at timeout.

Next round, pause and End game are blocked while the dispute is open. Sharing, sign-in, readiness and Game Master handover continue to work. The deadline is persisted in the existing indexed scheduler and also checked on authenticated requests. Rejected late actions still save any independently due transition, without committing invalid action changes. No new Court notification is sent for a dispute.

Discarding subtracts each saved signed round delta exactly once, including all bonuses and penalties. Earlier scores and history stay intact. The discarded result and history record zero counted deltas, corrected totals, original deltas/totals for audit, and **Round discarded by group vote**. Presentation replaces murder claims and scoring explanations with the discarded outcome. Kept rounds retain their scores unchanged. The final review stores aggregate counts and a tie-break explanation, not individual choices. Each decision is final, and the Game Master starts a fresh round with new roles when ready. Discarded rounds still count as role exposure for the weighted Killer draw because those turns were played. Task draw history is retained. Existing game schemas and older saved rounds require no migration.

## Scoring

Only innocent accusations count. “Caught” means the highest accusation total across the whole group, including ties and requiring at least one accusation. Killer reports are never accusations.

### Innocent scoring with one Killer (and two-player rounds)

| Outcome | Points |
| --- | ---: |
| Correctly accuse any killer | +3 |
| Accuse an innocent | -1 |
| Miss the vote | -2 |
| Receive the most accusations | -1 extra, once |

Being murdered does not prevent voting. There is no automatic murder penalty; the separate awareness question below scores whether the player noticed a completed task. The most-accusations penalty adds to the vote score: a correct vote becomes +2, a wrong vote becomes -2 and a missed vote becomes -3. With no accusations, nobody gets this penalty. Correctly accusing a Killer and spotting an attempt earns +4 before any most-accusations penalty.

### Spotting a murder attempt

Innocents answer **Who do you think tried to murder you this round?** after choosing their suspects. They can select one or more of those accused players, or the exclusive **Nobody tried to murder me** option.

| Answer and outcome | Points |
| --- | ---: |
| At least one named attacker, and every selected name completed the task on you | +1 |
| Include any name who did not complete the task on you | -1 |
| Choose Nobody, but someone completed the task on you | -1 |
| Correctly choose Nobody | 0 |

Naming one actual attacker is enough; identifying every attacker is not required. Adding a wrong name loses 1 point even when another selected name is correct. An unrelated attack cannot earn a bonus. A completed task is established by an active Killer’s final report naming the player with `performed: true`. Confirmed murders and failed attempts both count without needing a majority. A matching accomplice who did not perform the task is not an attacker. Naming someone without performing the task does not count. Nobody loses 1 point when any attack happened, including one by an unaccused Killer.

The answer adds only one bonus or penalty to the accusation score and any most-accusations penalty. A missing ballot receives only the existing -2 missed-vote penalty. No killer this round skips the question with no extra points or penalty. Only the submitting player can see their answer before results. The server validates that names are distinct and drawn from the accusations without consulting roles or reports, so validation cannot reveal a Killer. The locked ballot and results preserve the chosen, matching and incorrect attacker IDs across reconnects. Awards count only correct answers. Versions 4–10 retain their previous Yes/No scoring and saved history.

### Killer scoring

Only reporters naming the confirmed victim qualify for confirmed-murder scoring. At least one of those reporters must say they personally completed the task. If nobody did, there is no confirmed murder. A completed task on a minority target cannot validate the majority target.

| Confirmed murder outcome | Personally completed the task | Accomplice |
| --- | ---: | ---: |
| No votes against you, no Killer caught, and at least one Innocent vote submitted | +6 | +2 |
| No votes against you, but another Killer is caught | +4 | 0 |
| Suspected, but not caught | +4 | 0 |
| Caught, including a tie for the most votes | +1 | -1 |
| No innocent votes submitted | +4 | 0 |

Only Innocent accusations count. A player is caught with the most positive votes across all participants, including ties. A Killer is suspected when at least one Innocent accuses them but someone else receives more votes. Caught takes priority over suspected. Suspected scoring takes priority even if the leading player is an Innocent and no Killer is caught.

The totals include a +2 team bonus only when the player receives no accusations, no Killer is caught, and at least one Innocent vote was submitted. A two-player No killer vote counts as a submitted vote. An unnoticed Killer still qualifies if a teammate is suspected but nobody is caught. No Innocent votes means no escape bonus. Each matching performer earns their own full murderer score; points are not divided. A caught murderer scores more than an escaped accomplice for the same murder.

### Other killer outcomes

| Outcome | Points |
| --- | ---: |
| No confirmed murder credited to their report; not caught, even if suspected | 0 |
| No confirmed murder credited to their report; caught | -2 |
| Misses the report | -2, with no additional caught penalty |
| Personally completes the task on another killer | -2 extra |
| Is a killer targeted by another killer who completed the task | -1 extra, once per round |

A minority report, failed attempt or explicit No murder uses no-confirmed-murder scoring. No murder is a valid submission; a missing report incurs the base -2 penalty. The separate -1 penalty for being targeted by a killer can still apply. Attempt and victim blurbs name only those who said they actually performed the task. Results reveal each killer’s report and Yes/No claim after voting, and distinguish murderers from accomplices.

The mistaken-attack penalties require an actual attacker’s Yes claim. A report naming a killer without completing the task adds no penalty for the reporter or target. Each actual attacker loses 2 extra points; the killer target loses only 1 extra point per round, even with several attackers. No majority is needed for these penalties. They add to other scoring: an escaped mistaken attacker scores -2, a caught mistaken attacker scores -4, and a successful murderer mistakenly targeted by a teammate can score +5 instead of +6. Innocent targets use the awareness scoring above; being targeted is not itself an automatic extra penalty.

Rules are saved per round (`roundRulesVersion: 11`). Version 11 ties the murder-attempt bonus to explicitly named attackers from the player’s accusations. Version 10 raises a successful suspected murderer from +2 to +4 and adds a private, two-point reveal of the other Killers. Version 9 adds optional multiple accusations and per-round Killer choices, as described below. Version 8 changes a correct Innocent accusation from +4 to +3 in both group and two-player rounds. All other scores stay the same. Version 7 introduces suspected-Killer scoring and the -1 score for a caught accomplice in a successful murder. Version 6 skips the awareness question for No killer votes; version 5 adds two-player rounds; version 4 adds the Innocent awareness question; version 3 adds mistaken-attack penalties; version 2 introduces the performer/accomplice ballot. Games already playing or voting finish their current round under its saved rules, without reopening locked ballots. Their next deal uses the latest scoring. Version 7 and earlier rounds retain the +4 correct-accusation score. Completed histories and recorded scores remain unchanged. Version 5 rounds retain awareness answers already locked with No killer ballots. Unsubmitted No killer ballots can omit the answer and receive no awareness score. Version 4 rounds retain their group rules and awareness scoring. Version 3 rounds retain their ballot and scoring without the awareness question. Version 2 rounds keep the performer/accomplice ballot without mistaken-attack penalties; version 1 keeps the original ballot and scoring. The Game storage schema stays at version 2.

## Editable phrases and tasks

The complete library is in **[content/tasks.json](content/tasks.json)**. **[content/README.md](content/README.md)** explains how to add and edit entries. Editing the library is separate from gameplay; the Game Master does not choose or edit tasks. The library contains 32 recognition signals and 41 distinct murder tasks. Each list is drawn without repeats within a Game until all its entries have been used, then a new random cycle starts. The next cycle avoids repeating the immediately previous entry when alternatives exist. Recognition signals are only drawn for rounds with multiple killers. Draw history survives signing in again and server restarts. The engine validates required fields and duplicate identifiers. Repeated suggestions were consolidated into one entry per distinct task, so duplicates do not bias the draw. Already assigned tasks and past result snapshots are kept; new deals and approved replacements use the updated library.

The site includes a demo with sample players and controls to move through the stages. Demo progression controls do not exist in the live Game API.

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

The invitation/isolation integration test creates simultaneous Games with identical names and chosen Game Master codes. It verifies distinct players, roles, sessions, state, scores and history; rejects cross-Game tokens and mismatched invites; checks per-Game login limits, old invites and physical expiry deletion. All integration tests refuse non-local origins. Cleanup unit tests execute real SQLite migrations and deletion queries, checking the exact expiry boundary and that active Games survive.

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

Results reveal a saved recognition signal directly below the murder task. A missing historical signal is never inferred from a later round. Summary text names murderers and accomplices separately, describes failed murders in plain English, and distinguishes caught, suspected and unnoticed Killers. Vote counts are visible next to each player's role in the results list; the expanded details do not repeat that tally.

## Private Killer reveal (rules version 10)

A Killer with at least one teammate can choose Reveal other Killers before Court opens. The confirmation commits one two-point cost for that player and round. Only that buyer sees the other active Killers, as names and IDs in their own private view. Other players receive no purchase status, identities, notification or score change. The choice persists through reconnecting and task changes. It is reset when roles are dealt for the next round. Solo, waiting and Innocent players cannot buy it. Paused, stale, finished and pre-version-10 rounds reject the action.

The API stores one boolean per buyer in the current round and treats duplicate requests as the same purchase. Scores are unchanged until Court results. The fixed two-point cost is then added as a separate scoring-breakdown penalty, even when the buyer fails to kill, is caught or misses the report. It is not charged again on refresh. A discarded round reverses its saved net delta, refunding this cost with every other point. An unfinished round that ends without results remains unscored.

Any or all Killers may complete the shared task on the same chosen victim. Each matching performer earns the full individual task score; accomplice points apply to matching reporters who did not personally complete it. Current role instructions, scoring tables and full rules explain this. Version 9 and earlier keep their saved suspicion scores and do not offer the paid reveal.
