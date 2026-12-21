'use client';
import {useEffect,useEffectEvent,useRef,useState} from 'react';
import {initials,timeLeft} from '../lib/game/display';
import {Mark} from '../components/mark';
import {Scoreboard,GameFinish,Results,DisputePanel,RoundStory} from '../components/game-results';
import {concealDialog,dialogAfterUpdate} from '../lib/game/dialogs.mjs';
import {QRCodeSVG} from 'qrcode.react';
import {roleLabel,killerCountFromSecret,personalResult} from '../lib/game/presentation.mjs';
import {createGamePoller,POLL_REQUEST_TIMEOUT_MS} from '../lib/game/polling.mjs';
import {detachNotifications} from '../lib/notifications/client.mjs';
import {RoundAlerts} from '../components/round-alerts';
import {TaskChangeControls,TaskChangeDialog} from '../components/task-changes';
import {PlayerCode} from '../components/player-code';
import {PlayerCodeInput} from '../components/player-code-input';
import {RecentGames} from '../components/recent-games';
import {RECENT_GAMES_KEY,recentGames,forgetRecentGame,updateRecentGameStatus,parseGameEntry} from '../lib/game/recent-games.mjs';
import {RoundTask} from '../components/round-task';
import {MostLikelyQuestionCard,MostLikelyResult} from '../components/most-likely';
import {pointsFor} from '../lib/game/points.mjs';
import {TASK_SCORING_VERSION} from '../lib/game/task-scoring.mjs';
import {RoleScoring,CurrentScores} from '../components/role-scoring';
import {AccusationChoices} from '../components/accusation-choices';
import {resultAccusations} from '../lib/game/accusations.mjs';
import {INDEPENDENT_MURDERS_VERSION,VICTIM_SPOTTED_SCORING_VERSION} from '../lib/game/independent-murders.mjs';
import {KillerGuesses} from '../components/killer-guesses';
import {KillerPlan} from '../components/killer-plan';
import {KillerReveal} from '../components/killer-reveal';
import {AttackerChoices} from '../components/attacker-choices';
import {TAB_SESSION_KEY,DEVICE_SESSION_KEY,browserSessionStorage,readPlayerSession,rememberPlayerSession,forgetPlayerSession,rememberedPlayerForGame,samePlayerSession} from '../lib/game/sessions.mjs';
import {ArrowLeft,ArrowRight,Bell,Check,CheckCheck,ChevronDown,Clock,Crown,Eye,EyeOff,Flag,HelpCircle,Hourglass,KeyRound,Link as LinkIcon,LoaderCircle,LogOut,MoreHorizontal,Pause,Play,QrCode,RefreshCw,Shield,Sparkles,Trophy,Users,Vote,X} from 'lucide-react';
import {createDemo,DEMO_SIZES} from '../lib/game/demo.mjs';
import {MISTAKEN_TARGET_VERSION,applyAction,publicView,tick,maximumKillerCount,suggestedKillerCount,correctAccusationPoints,suspectedMurderPoints,KILLER_REVEAL_RULES_VERSION,TARGETED_AWARENESS_RULES_VERSION,DEFAULT_ROUND_MINUTES,ROUND_RULES_VERSION,TASK_CHANGE_MS,AWARENESS_RULES_VERSION,MIN_PLAYERS,MAX_MISSION_CHANGES} from '../lib/game/engine.mjs';
import type {LoginResponse,DemoGame,GameView,Session,RecentGame,EntryOptions,GameAction,RoundPlan} from '../lib/game/contracts';
const STORE=TAB_SESSION_KEY;
const ROUND_HOUR_OPTIONS=Array.from({length:25},(_,i)=>i);
function moveBallotFocus(event:React.KeyboardEvent<HTMLDivElement>){
  if(!['ArrowDown','ArrowRight','ArrowUp','ArrowLeft','Home','End'].includes(event.key))return;
  const choices=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]:not(:disabled)'));
  const currentChoice=choices.findIndex(button=>button===document.activeElement);
  if(currentChoice<0)return;
  event.preventDefault();
  const next=event.key==='Home'?0:event.key==='End'?choices.length-1:(currentChoice+(['ArrowDown','ArrowRight'].includes(event.key)?1:choices.length-1))%choices.length;
  choices[next].focus();choices[next].click();
}
function Logo(){return <span className="brand"><Mark/><span>KILL IN PLAIN SIGHT</span></span>;}
function Modal({title,close,children,wide=false,conceal,concealLabel='Hide role'}:{title:string;concealLabel?:string;close:()=>void;children:React.ReactNode;wide?:boolean;conceal?:()=>void}){
  const ref=useRef<HTMLDivElement>(null),onEscape=useEffectEvent(close);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement;
    const key=(event:KeyboardEvent)=>{
      if(event.key==='Escape')onEscape();
      if(event.key!=='Tab')return;
      const items=Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary,[tabindex]:not([tabindex="-1"])')??[]).filter(item=>item.tabIndex>=0&&item.getClientRects().length>0);
      if(!items.length)return;
      const first=items[0],last=items[items.length-1],outside=!ref.current?.contains(document.activeElement);
      if(outside||event.shiftKey&&document.activeElement===first||!event.shiftKey&&document.activeElement===last){event.preventDefault();(event.shiftKey?last:first).focus();}
    };
    document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);if(previous?.isConnected)previous.focus();};
  },[]);
  useEffect(()=>{ref.current?.querySelector<HTMLElement>('button[aria-label="Close dialog"]')?.focus();},[title]);
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}><div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={`modal ${wide?'wide':''}`}><div className="modal-top">{!conceal&&<span className="eyebrow">KILL IN PLAIN SIGHT</span>}<div className="modal-top-actions">{conceal&&<button className="text-button" onClick={conceal}><EyeOff size={15}/> {concealLabel}</button>}<button className="icon-button" onClick={close} aria-label="Close dialog"><X size={20}/></button></div></div><h2>{title}</h2>{children}</div></div>;
}
function GameTypeSelect({value,onChange,disabled}:{value:string,onChange:(value:string)=>void,disabled:boolean}){
  return <fieldset id="game-type" className="game-types" disabled={disabled} aria-describedby="game-type-help">
    <legend>Game type</legend>
    <div>{[['open','Open Season'],['close','Close Quarters']].map(([id,name])=>
      <label key={id}><input type="radio" name="game-type" value={id} checked={value===id} onChange={()=>onChange(id)}/><span>{name}</span></label>
    )}</div>
    <p id="game-type-help" className="fine">{value==='close'?'All tasks can be completed while seated.':'All tasks, including those that involve moving around.'}</p>
  </fieldset>;




}
function Rules({rulesVersion=ROUND_RULES_VERSION}:{rulesVersion?:number}){
  const rates=pointsFor(rulesVersion);
  return <div className="rules">
  <p className="rules-intro">Keep your role secret. Killers carry out a murder task. Innocents try to spot them.</p>
  <p>Nobody is eliminated. Even if you are murdered, you can still vote and play the next round. Your role can change each round. The highest total score wins.</p>
  <h3>A round in six steps</h3>
  <ol className="rules-steps">
    <li><b>Join.</b> Create a game and share its link, QR code or game code. The Game Master chooses Open Season for all tasks or Close Quarters for seated play before each round.</li>
    <li><b>Check your role.</b> You will be a Killer or an Innocent. With three or more players, everyone also gets a fun question about the group.</li>
    <li><b>Play.</b> Killers carry out their secret murder task. If there are other Killers, use the shared signal to find each other and earn extra points by working together. Innocents watch for suspicious behaviour.</li>
    <li><b>Time for Court.</b> Court opens when time is up or the Game Master decides. Discuss who seems suspicious, then submit your answers privately. Innocents choose their suspects. Killers submit their murder reports.</li>
    <li><b>Results.</b> Everyone’s roles, murders and points are revealed.</li>
    <li><b>Go again.</b> New players can join at any time and start playing at the next round. After results, the Game Master opens next-round setup. Choose whether to play or sit out. The Game Master starts when the group is ready.</li>
  </ol>
  <details className="rules-section"><summary>Roles and two-player games<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p><b>Innocents:</b> look for Killers and watch for anyone trying a murder task on you.</p>
    <p><b>A question for you:</b> With three or more players, everyone gets the same Most Likely To question. Choose another player. It is just for fun, with no points or wrong answers. Answer before Court opens, or skip it. Only the top name or names are shown with the Court results. Individual answers stay private.</p>
    {rulesVersion>=INDEPENDENT_MURDERS_VERSION?<p><b>Killers:</b> complete your secret task on one person. You can act alone or work together. Use the shared signal to find the other Killers. Each Killer who completes the task on the same Innocent as another Killer earns a coordination bonus.</p>:<p><b>Killers:</b> do your task without giving yourself away. If there are other Killers, use your shared signal to find them and agree on one victim. Anyone who does the task can earn more points, and extra attempts may draw suspicion.</p>}
    <table><thead><tr><th>Players this round</th><th>Killers</th></tr></thead><tbody><tr><td>2</td><td>0 or 1</td></tr><tr><td>3–5</td><td>1</td></tr><tr><td>6–8</td><td>1 or 2</td></tr><tr><td>9–30</td><td>1, 2 or 3</td></tr></tbody></table>
    <p><b>Just two of you?</b> There may be one Killer, or you could both be Innocent. You find out at the results. An Innocent can vote for the other player or choose <b>No killer this round</b>.</p>
    <p><b>Reveal the other Killers:</b> before Court opens, a Killer can privately reveal their teammates. This costs {rates.revealCost} points at the Court results, even if the murder fails.{rulesVersion>=INDEPENDENT_MURDERS_VERSION&&' They also skip the question about identifying fellow Killers, so they cannot earn those points.'}</p>
    <p><b>Changing a task:</b> Killers share two changes per round. A solo Killer can change the task directly. With two or three Killers, everyone must agree within {TASK_CHANGE_MS/1000} seconds. If anyone rejects or time runs out, keep the task for the rest of the round. Pausing the game pauses the request too.</p>
    <p>Only ask for a change before anyone has done the task. Wait for the decision before attempting a murder. Reject a request if you have already done the task. A new task may be harder, and you cannot go back.</p>
    <p>The Game Master chooses the number of Killers just before starting each round. Available choices depend on the players who are ready. Roles are drawn again each round.</p>
  </div></details>
  <details className="rules-section"><summary>Voting and murder results<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p>Rounds last {DEFAULT_ROUND_MINUTES} minutes by default. The Game Master can change the length in 15-minute steps before each round. The Game Master can call Court early.</p>
    <p>Send your answers privately when Court opens. There is no voting deadline until half the players in that round have sent their answers. Everyone else then has <b>five minutes</b>. Results appear when everyone is done, the timer ends, or the Game Master chooses <b>Finish voting</b>. Sent answers cannot be changed.</p>
    <p>You can still vote if you have been murdered.</p>
    <h4>Reporting a murder</h4>
    {rulesVersion>=INDEPENDENT_MURDERS_VERSION?<>
      <p>Report the person you personally completed the murder task on, even if you think you were spotted. Choose No murder if you did not complete it on anyone.</p>
      <p>Each completed task on an Innocent counts independently. If two or more Killers complete it on the same Innocent, each earns {rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?`${rates.coordination} bonus points if unnoticed or ${rates.spottedCoordination} if spotted`:'a 2-point coordination bonus'}. If you target a fellow Killer, you lose {-rates.mistakenAttack} points.{rulesVersion>=MISTAKEN_TARGET_VERSION&&' They lose 1 point, even if more than one Killer targets them that round.'}</p>
      <h4>Identifying other Killers</h4>
      <p>If there are other Killers, guess their names at Court or choose I do not know. Each correct guess earns {rates.identification} {rates.identification===1?'point':'points'}. Each wrong guess costs {rates.identification}. If you paid to reveal them, this question is skipped. These answers do not count as Court accusations.</p>
      <h4>What counts as a murder attempt?</h4>
      <p>Each Killer can complete the task on only one person. If the victim spots the Killer, the results show an attempted murder. {rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?'A spotted attempt earns fewer points, even if someone else receives more votes at Court.':'In group games, the completed task still earns points, including the coordination bonus. In two-player games, spotting the attempt affects the Killer’s points.'}</p>
      <p>Play honestly. You can discuss any mistake after the results and dispute the round if needed.</p>
    </>:<>
    <p>Report any task you completed, even if you think you were caught. A solo Killer names the person they completed the task on or chooses <b>No murder</b>. If you worked with other Killers, report the victim and say whether you did the task yourself. Choose <b>No murder</b> if you have nobody to report.</p>
    <h4>Confirming the victim</h4>
    <ul><li><b>One Killer:</b> do the task on an Innocent and report that person.</li><li><b>Two Killers:</b> at least one must do the task, and <b>both must report the same Innocent</b>. Different reports mean the murder fails.</li><li><b>Three Killers:</b> <b>at least two must report the same Innocent</b>. At least one of those Killers must have done the task on that person. A different target is shown as a failed attempt.</li></ul>
    <p>A missing report does not reduce the number of reports needed. If the victim spots a Killer doing the task, that Killer’s action appears as an attempt. In groups of three or more, the completed task still earns points.{rulesVersion>=TASK_SCORING_VERSION?' With two players, spotting the attempt affects the Killer’s score.':''}</p>
    <h4>What counts as a murder attempt?</h4>
    <p>The Killer must finish the task on their chosen person. Starting it, or just naming someone, does not count. Each Killer may do the task on only one person per round.</p>
    <p>A completed task still counts as an attempt if the murder fails because the reports do not match. It can count even if the person did not notice or remember it. Play honestly and discuss any mistake after the results.</p>
    </>}
    {rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?<>
      <h4>Court and spotted attempts</h4>
      <p>Court identifies the player or players with the most votes from Innocents, including ties. A Killer who receives votes below the highest total is suspected. Court can also wrongly accuse an Innocent. If no Innocents vote, Court identifies nobody.</p>
      <p>You spot a murder attempt if you accuse a Killer and correctly say that Killer completed the task on you. The spotted-attempt score takes priority over the Court vote, even if another player receives more votes.</p>
    </>:<><h4>What does “caught” mean?</h4><p>The player with the most votes from Innocents is caught. Ties count too. If nobody gets a vote, nobody is caught.</p></>}
  </div></details>
  <details className="rules-section"><summary>Innocent points<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <CurrentScores killer={false} allModes rulesVersion={rulesVersion}/>
    <p>Being murdered carries no penalty. Choosing No killer in a two-player round skips the attacker question.</p>
  </div></details>
  <details className="rules-section"><summary>Killer points<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <CurrentScores killer allModes rulesVersion={rulesVersion}/>
  </div></details>
  <details className="rules-section"><summary>Disputing a round<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p>Think a mistake affected the results? Talk it through. Any player from that round can choose <b>Dispute this round</b> before the next round starts. Victims do not need to approve every murder task.</p>
    <p>Choose <b>Keep this round</b> or <b>Discard this round</b>. Only players from that round can vote, including Killers and victims. Your vote is private and cannot be changed.</p>
    <p>The vote lasts up to <b>two minutes</b>. More than half of all players from that round must vote to discard it. Either side can finish the vote early by reaching that majority.</p>
    <p>If the vote ends in a tie, the Game Master gets <b>one extra vote</b> for their choice. That choice must still reach the majority needed. With two players, this breaks the tie. This affects the dispute vote only.</p>
    <p>The Game Master must have played that round and voted to break a tie. The tie-breaker is the Game Master when the dispute opens, even if control passes to someone else.</p>
    <p>Without a majority to discard, the round stays. Discarding removes all points and penalties from that round. Earlier scores stay the same. The Game Master can then start a fresh round.</p>
    <p>There is one dispute vote per round. Starting another round or ending the game must wait until it finishes. Once settled, the decision is final.</p>
  </div></details>
  <details className="rules-section"><summary>Joining, sitting out and sharing a device<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p><b>Joining late:</b> join in when the Game Master opens next-round setup.</p>
    <p><b>Sitting out:</b> choose <b>Sit out this round</b> during next-round setup. You keep your points and can still watch.</p>
    <p><b>Leaving:</b> choose <b>Leave game</b>. Return with your name and player code, then confirm you are playing in the next check.</p>
    <p><b>Sharing a device:</b> open the game menu and choose <b>Switch player</b>, then sign in as someone else. Switching players keeps everyone in the game.</p>
    <p>Choose a private four-digit player code when joining or creating a game. Use your name and that code to sign back in. Your device remembers you, and your role stays hidden when you return.</p>
    <p>Find games again under <b>Recent games</b> on the home page. Switching players or leaving shows your player code before you continue. You can also find it under <b>My player code</b> in the game menu.</p>
    <p>Share the game code or invite with people playing. Keep your player code private.</p>
    <p>Joining or sitting out changes the next round. The number of Killers adjusts to the group. At least two players must be ready to start.</p>
  </div></details>
  <details className="rules-section"><summary>Game Master controls and ending the game<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p>Creating a game makes you the Game Master. You play too. Sign in with your own name and player code to use these controls:</p>
    <ul><li><b>Start next round</b> opens attendance. The Game Master can sit out an absent player or mark waiting players ready. Anyone who already chose to sit out stays out unless they opt back in. A player who was sat out can still choose to play before the next round starts. Choose <b>Start game</b>, then <b>Start</b> or <b>Start as final round</b>.</li><li><b>Call Court:</b> open voting early.</li><li><b>Finish voting:</b> show results with the answers received so far. Players who have not answered get the missed-vote or missed-report penalty.</li><li><b>Pause / Resume:</b> pause or restart the timers and voting.</li><li><b>End game:</b> open the game menu to finish when the group is ready. Completed scores stay. An unfinished round earns no points.</li></ul>
    <p>There is no countdown between rounds. Start again when everyone is ready.</p>
    <p>You can stay Game Master while sitting out, or pass control to another player. Before leaving, choose another Game Master or end the game. There is one Game Master at a time. Player codes stay the same.</p>
    <h4>The final round</h4>
    <p>Choose <b>Start as final round</b> when starting a round. After its results, settle any dispute, then choose <b>Finish game</b> to show the winner and final standings.</p>
    <p>Want another round? Choose <b>Keep playing</b>. If the final round is discarded, start a new round or end the game with the earlier scores.</p>
    <p>The highest total wins. Ties share a place. A round counts towards rounds played when you had a role and the round finished, even if you missed the vote. Sitting out, joining late, and unfinished or discarded rounds do not count. You need at least one counted round to be ranked.</p>
    <p>Awards recognise completed murder tasks, correct accusations and attempts you spotted. A murder task counts when you personally completed it on an Innocent, even if they spotted the attempt. No killer votes do not count towards the accusation award. Only counted rounds contribute. Ties share an award, with no extra points.</p>
    <p>Game names are reserved for seven days from creation. After that, the game and scores are deleted.</p>
  </div></details>
</div>;}
export default function Home(){
  const [screen,setScreen]=useState<'home'|'entrance'|'game'|'resume'>('home');
  const [view,setView]=useState<GameView|null>(null),[session,setSession]=useState<Session|null>(null),[dialog,setModal]=useState<string|null>(null);
  const [taskToChange,setTaskToChange]=useState<{round:number;missionId:string;requestRevision:number}|null>(null),[taskChangeError,setTaskChangeError]=useState('');
  const [dismissedDispute,setDismissedDispute]=useState('');
  const [ballotStep,setBallotStep]=useState(1);
  const [refreshing,setRefreshing]=useState(false);
  const [seenTaskRequest,setSeenTaskRequest]=useState('');
  const [mostLikelyError,setMostLikelyError]=useState('');
  const [revealRound,setRevealRound]=useState<number|null>(null);
  const [finalPlan,setFinalPlan]=useState<RoundPlan & {enabled:boolean}|null>(null),[roundToStart,setRoundToStart]=useState<RoundPlan & {type:string;check?:number}|null>(null),[roundKillerChoice,setRoundKillerChoice]=useState(1);
  const [accusations,setAccusations]=useState<string[]>([]);
  const [killerGuesses,setKillerGuesses]=useState<string[]>([]);
  const [dismissedAttendance,setDismissedAttendance]=useState('');
  const [attackerChoice,setAttackerChoice]=useState<string[]|null>(null);
  const [disputeChoice,setDisputeChoice]=useState<'keep'|'discard'|null>(null);
  const [departureAction,setDepartureAction]=useState<'sitOut'|'leave'>('sitOut'),[replacementAdminId,setReplacementAdminId]=useState(''),[adminNotice,setAdminNotice]=useState<number|null>(null);
  const [name,setName]=useState(''),[gameName,setGameName]=useState(''),[gameCode,setGameCode]=useState(''),[passcode,setPasscode]=useState(''),[entryMode,setEntryMode]=useState<'choice'|'login'|'join'>('choice');
  const [gameEntry,setGameEntry]=useState(''),[entryAccess,setEntryAccess]=useState<'invite'|'code'>('invite'),[recent,setRecent]=useState<RecentGame[]>([]);
  const recentStatusCodes=recent.map(game=>game.code).sort().join(',');
  const [inviteKey,setInviteKey]=useState(''),[entryGameName,setEntryGameName]=useState(''),[entryLoading,setEntryLoading]=useState(false);
  const [createType,setCreateType]=useState('open'),[roundType,setRoundType]=useState('open');
  const [roundHours,setRoundHours]=useState(String(Math.floor(DEFAULT_ROUND_MINUTES/60))),[roundMinutes,setRoundMinutes]=useState(String(DEFAULT_ROUND_MINUTES%60)),[longRoundHours,setLongRoundHours]=useState('25'),[roundNotice,setRoundNotice]=useState<number|null>(null);
  const selectedRoundMinutes=(roundHours==='more'?Number(longRoundHours):Number(roundHours))*60+Number(roundMinutes);
  const resetRoundLength=()=>{setCreateType('open');setRoundHours(String(Math.floor(DEFAULT_ROUND_MINUTES/60)));setRoundMinutes(String(DEFAULT_ROUND_MINUTES%60));setLongRoundHours('25');};
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[toast,setToast]=useState(''),[connected,setConnected]=useState(true);
  const [now,setNow]=useState(Date.now),[offset,setOffset]=useState(0),[revealed,setRevealed]=useState(false),[choice,setChoice]=useState(''),[performed,setPerformed]=useState<boolean|null>(null),[suspectedAttempt,setSuspectedAttempt]=useState<boolean|null>(null),[historyRound,setHistoryRound]=useState<number|null>(null);
  const current=useRef<Session|null>(null),demoGame=useRef<DemoGame|null>(null),mutation=useRef(0),pending=useRef(false),lastRoleRound=useRef(''),latestView=useRef<GameView|null>(null),polling=useRef<ReturnType<typeof createGamePoller>|null>(null),serverOffset=useRef(0);
  const attendanceKey=view?.attendance?`${view.code}:${view.round}:${view.me.id}:${view.attendance.id}`:'';
  const shouldAttend=screen==='game'&&view?.phase==='results'&&!view.me.isAdmin&&!view.players.find(player=>player.id===view.me.id)?.left&&!view.paused&&view.dispute?.status!=='open'&&
    view.attendance?.open&&(view.attendance.myAnswer===null||view.attendance.excluded?.includes(view.me.id))&&attendanceKey!==dismissedAttendance;
  const request=view?.secret?.missionChange;
  const requestKey=request&&view?`${view.code}:${view.round}:${request.id}`:'';
  const showRequest=screen==='game'&&revealed&&view?.phase==='playing'&&request?.status==='open'&&requestKey!==seenTaskRequest&&(!dialog||dialog==='changeMission');
  const disputeKey=view?.dispute?`${view.code}:${view.round}:${view.me.id}:${view.dispute.deadline}`:'';
  const needsDisputeVote=screen==='game'&&view?.phase==='results'&&view.dispute?.status==='open'&&view.dispute.eligible&&!view.dispute.myVote;
  const modal=showRequest?'missionChange':dialog??(needsDisputeVote&&dismissedDispute!==disputeKey?'disputePrompt':shouldAttend?'attendance':null);

  // Move only on a phase change. Polls must not move someone reading a score.
  useEffect(()=>{
    if(screen!=='game')return;
    const frame=requestAnimationFrame(()=>window.scrollTo({top:0,behavior:'instant'}));
    return ()=>cancelAnimationFrame(frame);
  },[screen,view?.code,view?.round,view?.phase]);


  // Apply a snapshot and its privacy resets together, before rendering a new role.
  function accept(v:GameView){
    const prev=latestView.current;
    const changed=prev?.code!==v.code||prev?.me.id!==v.me.id;
    const transition=changed||prev?.round!==v.round||prev?.phase!==v.phase;
    if(transition){
      setBallotStep(1);setToast('');setDismissedDispute('');
      setRevealed(false);setChoice('');setAccusations([]);setKillerGuesses([]);setAttackerChoice(null);
      setPerformed(null);setSuspectedAttempt(null);setMostLikelyError('');setTaskChangeError('');
      setDisputeChoice(null);
    }
    if(transition||prev?.secret?.mission?.id!==v.secret?.mission?.id)setTaskToChange(null);
    if(changed||prev?.me.isAdmin!==v.me.isAdmin||prev?.me.adminRevision!==v.me.adminRevision){
      if(v.me.isAdmin){setDepartureAction('leave');setReplacementAdminId('');}
      const revision=v.me.adminRevision;
      let acknowledged='';
      if(revision)try{acknowledged=sessionStorage.getItem(`${STORE}.admin-notice.${v.code}.${v.me.id}`)||'';}catch{}
      setAdminNotice(revision&&acknowledged!==String(revision)?revision:null);
    }
    if(v.phase!=='playing'||!v.me.active)setRoundNotice(null);
    else{
      const key=`${v.code}:${v.round}:${v.me.id}`;
      if(lastRoleRound.current!==key){lastRoleRound.current=key;setRoundNotice(v.round);}
    }
    setModal(previous=>dialogAfterUpdate(previous,prev,v,transition));
    if(current.current?.code===v.code&&(changed||prev?.phase!==v.phase)){
      const storage=browserSessionStorage().remembered,game=recentGames(storage).find(game=>game.code===v.code);
      if(game&&game.ended!==(v.phase==='ended'))setRecent(updateRecentGameStatus(v.code,v.phase==='ended',storage));
    }
    const received=Date.now();
    latestView.current=v;serverOffset.current=v.serverTime-received;
    setNow(received);setOffset(serverOffset.current);setView(v);setConnected(true);polling.current?.updated();
  }
  const notify=(s:string)=>{setToast(s);setTimeout(()=>setToast(''),3500);};
  const storeSession=(s:Session)=>{if(current.current?.code!==s.code)void detachNotifications(current.current);current.current=s;setSession(s);const saved=rememberPlayerSession(s,browserSessionStorage());setRecent(recentGames(browserSessionStorage().remembered));if(!saved.deviceSaved)notify('This browser cannot remember you. Keep your name and player code so you can sign back in.');};
  const forgetSession=(options:EntryOptions={})=>{void detachNotifications(current.current);forgetPlayerSession(current.current,browserSessionStorage(),options);setSeenTaskRequest('');setTaskToChange(null);setTaskChangeError('');setMostLikelyError('');setAdminNotice(null);setReplacementAdminId('');polling.current?.stop();polling.current=null;latestView.current=null;lastRoleRound.current='';setRoundNotice(null);current.current=null;setSession(null);};
  function entrance(code='',key='',knownName='',options:EntryOptions={}){
    const generation=++mutation.current;forgetSession(options);demoGame.current=null;setView(null);setRevealed(false);setChoice('');setAccusations([]);setKillerGuesses([]);setAttackerChoice(null);setPerformed(null);setSuspectedAttempt(null);setPasscode('');setName(options.preferredName||'');setEntryAccess(options.access||(key?'invite':'code'));setGameCode(code);setInviteKey(key);setEntryGameName(knownName);setEntryMode(options.mode||'choice');setModal(null);setError('');setRecent(recentGames(browserSessionStorage().remembered));setScreen('entrance');
    if(knownName){setEntryLoading(false);return;}
    if(!code&&!key){setEntryLoading(false);setError('Enter a game code, open an invite link or scan a QR code.');return;}
    setEntryLoading(true);
    const query=new URLSearchParams({preview:'1',...(key?{invite:key}:{code,access:options.access||'code'})});
    fetch(`/api/game?${query}`,{cache:'no-store'}).then(async res=>{const data=await res.json() as {code:string;name:string;error?:string};if(generation!==mutation.current)return;if(!res.ok){if(res.status===404&&code)setRecent(forgetRecentGame(code,browserSessionStorage().remembered));throw new Error(data.error);}setGameCode(data.code);setEntryGameName(data.name);}).catch(e=>{if(generation===mutation.current)setError(e instanceof Error?e.message:'Could not open the invite. Try again.');}).finally(()=>{if(generation===mutation.current)setEntryLoading(false);});
  }
  const restoreEntry=useEffectEvent(entrance);
  useEffect(()=>{
    const query=new URL(location.href).searchParams,key=query.get('invite'),legacy=query.get('game')||query.get('room');
    const saved=readPlayerSession(browserSessionStorage(),{inviteKey:key,code:legacy});
    let active=true;
    queueMicrotask(()=>{
      if(!active)return;
      if(!saved)setRecent(recentGames(browserSessionStorage().remembered));
      if(saved){rememberPlayerSession(saved,browserSessionStorage());setRecent(recentGames(browserSessionStorage().remembered));current.current=saved;setSession(saved);setScreen(key!==null||legacy?'resume':'home');}
    else if(key!==null||legacy){restoreEntry(legacy?.toUpperCase()||'',key||'');}
    });
    const timer=setInterval(()=>setNow(Date.now()),1000);
    const conceal=()=>{setRevealed(false);setModal(concealDialog);};
    const hide=()=>{if(document.hidden)conceal();},restore=(event:PageTransitionEvent)=>{if(event.persisted)conceal();};
    document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',conceal);window.addEventListener('pageshow',restore);
    return()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',conceal);window.removeEventListener('pageshow',restore);};
  },[]);
  useEffect(()=>{
    const changed=(event:StorageEvent)=>{
      if(event.key===RECENT_GAMES_KEY){setRecent(recentGames(browserSessionStorage().remembered));return;}
      const s=current.current;if(event.key!==DEVICE_SESSION_KEY||!s?.token)return;
      const next=rememberedPlayerForGame(browserSessionStorage().remembered,s.code);
      if(!samePlayerSession(s,next)){restoreEntry(s.code,s.inviteKey||'',s.gameName||'');return;}
      if(next&&next.token!==s.token){mutation.current++;polling.current?.stop();latestView.current=null;current.current=next;setSession(next);setScreen(previous=>previous==='game'?'resume':previous);setRevealed(false);setModal(null);readPlayerSession(browserSessionStorage(),{code:s.code});}
    };
    window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
  },[]);
  useEffect(()=>{
    if(screen!=='home'||!recentStatusCodes)return;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),POLL_REQUEST_TIMEOUT_MS);
    const checks=recentStatusCodes.split(',').map(async code=>{
      try{
        const response=await fetch(`/api/game?preview=1&access=code&code=${encodeURIComponent(code)}`,{cache:'no-store',signal:controller.signal});
        if(!response.ok)return;
        const data=await response.json() as {code?:unknown;ended?:unknown}|null;
        if(controller.signal.aborted||!data||data.code!==code||typeof data.ended!=='boolean')return;
        const storage=browserSessionStorage().remembered,game=recentGames(storage).find(game=>game.code===code);
        if(game&&game.ended!==data.ended)setRecent(updateRecentGameStatus(code,data.ended,storage));
      }catch{}
    });
    void Promise.allSettled(checks).then(()=>clearTimeout(timeout));
    return()=>{clearTimeout(timeout);controller.abort();};
  },[screen,recentStatusCodes]);
  useEffect(()=>{
    if(!('serviceWorker' in navigator))return;
    const message=(event:MessageEvent)=>{
      if(event.data?.type==='which-game')event.ports[0]?.postMessage({game:current.current?.code});
      if(event.data?.type==='roundtable-opened'&&event.data.game===current.current?.code)polling.current?.checkNow();
    };
    navigator.serviceWorker.addEventListener('message',message);return()=>navigator.serviceWorker.removeEventListener('message',message);
  },[]);
  useEffect(()=>{if(roundNotice===null)return;const id=setTimeout(()=>setRoundNotice(null),15000);return()=>clearTimeout(id);},[roundNotice]);
  async function load(s:Session,resume=false,signal?:AbortSignal){
    if(signal?.aborted)return 'ignored';
    const generation=mutation.current,request=new AbortController(),abort=()=>request.abort();
    const currentRequest=()=>!signal?.aborted&&current.current?.token===s.token&&generation===mutation.current;
    signal?.addEventListener('abort',abort,{once:true});
    const timeout=setTimeout(abort,POLL_REQUEST_TIMEOUT_MS);
    try{
      let res=await fetch(`/api/game?code=${encodeURIComponent(s.code)}`,{headers:{Authorization:`Bearer ${s.token}`},cache:'no-store',signal:request.signal});
      let data=await res.json() as GameView & {error?:string},next=s;
      if(!currentRequest())return 'ignored';
      if(res.status===401&&s.passcode){
        setRevealed(false);
        res=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'login',code:s.code,name:s.playerName||'',passcode:s.passcode,invite:s.inviteKey||undefined,access:s.inviteKey?'invite':'code'}),signal:request.signal});
        const login=await res.json() as LoginResponse;if(!currentRequest())return 'ignored';
        if(res.ok){
          if(login.view.code!==s.code||s.playerId&&login.view.me.id!==s.playerId){entrance(s.code,s.inviteKey||'',s.gameName||'',{exactToken:true,preferredName:s.playerName,mode:'login'});setError('Sign in again with your name and player code.');return 'ignored';}
          next={...s,token:login.token,passcode:login.passcode};data=login.view;
        }else data.error=login.error;
      }
      if(!res.ok){
        if([400,401,404,410].includes(res.status)){
          if([404,410].includes(res.status))setRecent(forgetRecentGame(s.code,browserSessionStorage().remembered));
          entrance(s.code,s.inviteKey||'',[404,410].includes(res.status)?'':s.gameName||'',{exactToken:true,preferredName:s.playerName,mode:'login'});setError(data.error||'Please sign in again.');return 'ignored';
        }
        throw new Error(data.error);
      }
      accept(data);
      if(next!==s||s.expiresAt!==data.expiresAt||s.playerId!==data.me.id||s.playerName!==data.me.name||s.gameName!==data.name)storeSession({...next,expiresAt:data.expiresAt,playerId:data.me.id,playerName:data.me.name,gameName:data.name,inviteKey:data.inviteKey??s.inviteKey});
      if(resume){setScreen('game');history.replaceState(null,'',`${location.pathname}?${data.inviteKey?'invite':'game'}=${encodeURIComponent(data.inviteKey||data.code)}`);}return 'success';
    }catch{
      if(!currentRequest())return 'ignored';
      setConnected(false);return 'failed';
    }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);}
  }
  const refresh=useEffectEvent(load);
  const updateDemo=useEffectEvent(()=>{
    const g=demoGame.current;
    if(!g)return;
    const phase=g.phase,review=g.dispute?.status,taskStatus=g.missionChangeRequest?.status;
    tick(g);
    if(phase!==g.phase||review!==g.dispute?.status||taskStatus!==g.missionChangeRequest?.status)acceptDemo(g);
  });
  useEffect(()=>{
    if(!session||!['game','resume'].includes(screen))return;
    if(session.demo){const timer=setInterval(updateDemo,1000);return()=>clearInterval(timer);}
    const poller=createGamePoller({getState:()=>latestView.current??(screen==='resume'?{phase:'lobby',paused:false}:null),refresh:signal=>refresh(session,screen==='resume',signal),isVisible:()=>!document.hidden,isBusy:()=>pending.current,now:()=>Date.now()+serverOffset.current});
    polling.current=poller;
    if(screen==='resume')poller.checkNow();
    const visibility=()=>poller.visibilityChanged(),online=()=>poller.checkNow();
    document.addEventListener('visibilitychange',visibility);window.addEventListener('online',online);
    return()=>{poller.stop();if(polling.current===poller)polling.current=null;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('online',online);};
  },[session,screen]);
  function goHome(){mutation.current++;setScreen('home');setRevealed(false);setModal(null);setError('');history.replaceState(null,'',location.pathname);}
  function openRecent(game:Pick<RecentGame,"code"|"playerName"|"gameName">){
    const inMemory=current.current?.code===game.code?current.current:null;
    mutation.current++;forgetSession({keepRemembered:true});setView(null);setRevealed(false);setModal(null);setError('');setHistoryRound(null);
    const saved=inMemory||readPlayerSession(browserSessionStorage(),{code:game.code});
    if(saved){storeSession(saved);setScreen('resume');return;}
    entrance(game.code,'','',{keepRemembered:true,access:'code',preferredName:game.playerName,mode:game.playerName?'login':'choice'});
  }
  function findGame(){
    try{const target=parseGameEntry(gameEntry,location.origin);entrance(target.code,target.inviteKey,'',{keepRemembered:true,access:target.inviteKey?'invite':'code'});}catch(e){setError(e instanceof Error?e.message:'Check the game code or invite link.');}
  }
  async function enter(type:'create'|'join'|'login'){
    if(busy)return;setBusy(true);setError('');const generation=++mutation.current;
    try{const res=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,name,gameName,code:gameCode,passcode,access:entryAccess,...(type==='create'?{roundMinutes:selectedRoundMinutes,gameType:createType}:{invite:inviteKey||undefined})})});const data=await res.json() as LoginResponse;if(generation!==mutation.current)return;if(!res.ok)throw new Error(data.error);storeSession({token:data.token,code:data.view.code,passcode:data.passcode,inviteKey:data.view.inviteKey,gameName:data.view.name,expiresAt:data.view.expiresAt,playerId:data.view.me.id,playerName:data.view.me.name});accept(data.view);setRevealed(false);setScreen('game');setModal(null);setPasscode('');setHistoryRound(null);history.replaceState(null,'',`${location.pathname}?${data.view.inviteKey?'invite':'game'}=${encodeURIComponent(data.view.inviteKey||data.view.code)}`);}
    catch(e){if(generation===mutation.current)setError(e instanceof Error?e.message:'Could not join or sign in. Please try again.');}finally{setBusy(false);}
  }
  async function act(action:GameAction){
    if(!session||busy||pending.current)return false;const taskAction=['changeMission','requestMissionChange','respondMissionChange'].includes(action.type),questionAction=action.type==='mostLikelyAnswer',actingSession=current.current;setBusy(true);pending.current=true;mutation.current++;if(questionAction)setMostLikelyError('');else if(taskAction)setTaskChangeError('');else setError('');
    try{if(session.demo){if(!demoGame.current)return false;applyAction(demoGame.current,'demo-me',action);
      if(action.type==='openAttendance')for(const p of demoGame.current.players){
        if(p.id!=='demo-me'&&!p.left)applyAction(demoGame.current,p.id,{type:'ready',ready:true,round:action.round,check:demoGame.current.attendance.id});
      }
      acceptDemo(demoGame.current);}
      else{const res=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.token}`},body:JSON.stringify({...action,code:session.code})});const data=await res.json() as GameView & {error?:string};if(!res.ok)throw new Error(data.error);if(current.current!==actingSession)return false;accept(data);}
      if(questionAction){setRevealed(false);return true;}
      if(['requestMissionChange','respondMissionChange'].includes(action.type)){if(!document.hidden)setModal(previous=>previous==='changeMission'?'missionChange':previous);return true;}
      if(modal==='attendance'&&view?.me.isAdmin&&['ready','optInWaiting','setAttendanceSitOut'].includes(action.type))return true;
      if(action.type==='setFinalRound'){notify(action.enabled?'The next round will be the final round.':'The game can carry on after this round.');}if(action.type==='disputeVote'){notify('Your dispute vote is saved.');}if(action.type==='changeMission'){setTaskToChange(null);notify('Murder task changed.');}if(action.type==='ballot'){setRevealed(false);setBallotStep(1);window.scrollTo({top:0,behavior:'instant'});}if(action.type==='leave'){entrance(session.code,v.inviteKey||'',v.name);notify('You have left the game. Use your name and player code to return.');return true;}if(action.newAdminId)notify(`${v.players.find((p)=>p.id===action.newAdminId)?.name||'The chosen player'} is now the Game Master.`);setModal(null);return true;
    }catch(e){
      if(current.current!==actingSession)return false;
      if(session.demo&&demoGame.current)acceptDemo(demoGame.current);
      const showError=questionAction?setMostLikelyError:taskAction?setTaskChangeError:setError;
      showError(e instanceof Error?e.message:'Something went wrong. Try again.');
      // Successful actions already returned a fresh view. Recheck only after a conflict or lost response.
      if(questionAction||taskAction)queueMicrotask(()=>{if(current.current===actingSession)polling.current?.checkNow();});
      return false;
    }finally{setBusy(false);pending.current=false;}
  }
  async function copy(text:string,message:string){try{await navigator.clipboard.writeText(text);notify(message);}catch{setError(`Copy this: ${text}`);}}
  async function copyPlayerCode(){try{await navigator.clipboard.writeText(session!.passcode);notify('Player code copied.');}catch{notify('Copy did not work. Please note down your player code.');}}
  function openInvite(){
    setRevealed(false);
    setModal('invite');
  }
  async function shareInvite(){
    if(!canInvite)return;
    setRevealed(false);
    if(navigator.share){
      try{await navigator.share({title:v.name,url:inviteUrl});return;}
      catch(error){if(error instanceof Error&&error.name==='AbortError')return;}
    }
    await copy(inviteUrl,'Invite link copied.');
  }
  async function refreshGame(){
    if(refreshing||busy)return;
    setRefreshing(true);
    try{await polling.current?.checkNow();}finally{setRefreshing(false);}
  }
  function acceptDemo(g:DemoGame){
    accept(publicView(g,'demo-me') as GameView);
  }
  const [demoSize,setDemoSize]=useState(6);
  function demo(role:'traitor'|'faithful'){
    mutation.current++;forgetSession({keepRemembered:true});
    const g=createDemo(demoSize,role) as unknown as DemoGame;
    latestView.current=null;lastRoleRound.current='';setSeenTaskRequest('');
    setDismissedAttendance('');setMostLikelyError('');setTaskChangeError('');
    demoGame.current=g;setSession({demo:true,code:g.code,passcode:'DEMO'});acceptDemo(g);setScreen('game');setModal(null);setError('');
  }
  function answerDemoTaskRequest(acceptChange:boolean){
    const g=demoGame.current,request=g?.missionChangeRequest;if(!g||!request||request.status!=='open')return;
    try{
      for(const id of request.voters)if(g.missionChangeRequest?.status==='open'&&!Object.hasOwn(g.missionChangeRequest.votes,id))applyAction(g,id,{type:'respondMissionChange',round:g.round,missionId:g.mission.id,requestId:request.id,accept:acceptChange});
      acceptDemo(g);setTaskChangeError('');
    }catch(e){
      // An answer can land between the deadline and the next demo tick.
      acceptDemo(g);
      setTaskChangeError(e instanceof Error?e.message:'Could not answer this request.');
    }
  }
  function advanceDemo(){
    const g=demoGame.current;if(!g)return;if(g.pausedAt!==null){notify('Resume the demo before moving on.');return;}
    if(g.phase==='voting'&&(!g.active.includes('demo-me')||g.ballots['demo-me'])){
      // The demo can illustrate either strategy after the player's report.
      // Correctly identifying a simulated Killer gives them a reason to coordinate.
      const actualKillers=g.active.filter(id=>g.roles[id]==='traitor');
      const innocents=g.active.filter(id=>g.roles[id]==='faithful');
      const myReport=g.ballots['demo-me'];
      const sharedVictim=g.roles['demo-me']==='traitor'&&myReport?.targetId&&innocents.includes(myReport.targetId)?myReport.targetId:null;
      const coordinated=g.killerReveals?.['demo-me']===true?actualKillers:myReport?.killerGuesses??[];
      for(const id of actualKillers){
        if(g.phase!=='voting'||g.ballots[id])continue;
        const victim=sharedVictim
          ?coordinated.includes(id)?sharedVictim:innocents.find(other=>other!==sharedVictim)??sharedVictim
          :innocents[0];
        applyAction(g,id,{type:'ballot',target:victim,performed:true});
      }
      const suspect=actualKillers[0];
      for(const id of innocents){
        if(g.phase!=='voting'||g.ballots[id])continue;
        const spotted=suspect&&g.ballots[suspect]?.performed&&g.ballots[suspect].targetId===id;
        applyAction(g,id,{type:'ballot',target:suspect??null,suspectedAttackerIds:spotted?[suspect]:[]});
      }
    }else return;
    acceptDemo(g);setError('');
  }
  const v=view!,me=v?.me,phase=v?.phase,players=v?.players||[],gameNow=v?.paused?v.pausedAt:now+offset;
  const inviteUrl=v&&typeof window!=='undefined'?`${window.location.origin}/?${v.inviteKey?'invite':'game'}=${encodeURIComponent(v.inviteKey||v.code)}`:'';
  const canInvite=!!inviteUrl&&!session?.demo&&phase!=='ended';
  const roundChoices=players.filter((p)=>p.active&&p.id!==me?.id);
  const adminCandidates=players.filter((p)=>p.id!==me?.id&&!p.left),replacementAdmin=adminCandidates.find((p)=>p.id===replacementAdminId);
  const openDeparture=(action:'sitOut'|'leave')=>{if(busy)return;setRevealed(false);setError('');setDepartureAction(action);setReplacementAdminId('');setModal(me.isAdmin?'adminHandover':'leave');};
  const openSwitchPlayer=()=>{if(busy||pending.current)return;setRevealed(false);setError('');setModal('switchPlayer');};
  const check=v?.attendance;
  const attendanceArgs=phase==='results'?{round:v.round,check:check?.id??0}:{};
  const missing=players.filter((p)=>!p.left&&!Object.hasOwn(check?.answers??{},p.id)).length;
  const openCheck=async()=>{
    setError('');
    if(check?.open||await act({type:'openAttendance',round:v.round,check:check?.id??0}))setModal('attendance');
  };
  const attend=(ready:boolean)=>act({type:'ready',ready,...attendanceArgs});
  const markWaitingReady=()=>act({type:'optInWaiting',...attendanceArgs});
  const changeReadiness=()=>{if(busy)return;if(me.nextActive&&me.isAdmin)openDeparture('sitOut');else void act({type:'ready',ready:!me.nextActive});};
  const dismissAdminNotice=()=>{try{sessionStorage.setItem(`${STORE}.admin-notice.${v.code}.${me.id}`,String(adminNotice));}catch{}setAdminNotice(null);};
  const clock=phase==='playing'?timeLeft(v.deadline,gameNow):phase==='voting'&&v.voteDeadline?timeLeft(v.voteDeadline,gameNow):null;
  const modern=(v?.roundRulesVersion??1)>=2,penaltyRules=(v?.roundRulesVersion??1)>=3,awarenessRules=(v?.roundRulesVersion??1)>=AWARENESS_RULES_VERSION,killer=v?.secret?.role==='traitor';
  const privateKillerCount=killerCountFromSecret(v?.secret);
  const twoPlayer=v?.roundMode==='two-player',soloKiller=killer&&privateKillerCount===1;
  const multipleChoices=!killer&&(v?.accusationLimit??1)>1,hasChoice=multipleChoices?accusations.length>0:!!choice;
  const accusedNames=(ids:string[])=>{const names=ids.map(id=>players.find((p)=>p.id===id)?.name||'Unknown player');return names.length<2?names[0]||'':names.slice(0,-1).join(', ')+' and '+names.at(-1);};
  const taskChangesRemaining=killer?(v?.secret?.missionChangesRemaining??MAX_MISSION_CHANGES):0;
  const missionRequest=v?.secret?.missionChange??null;
  const requestClock=missionRequest?.status==='open'&&Number.isFinite(missionRequest.deadline)
    ?timeLeft(missionRequest.deadline,gameNow):null;
  const hidePrivatePanel=()=>{setRevealed(false);setModal(null);setError('');setTaskChangeError('');};
  const showPrivate=()=>{
    setBallotStep(1);setRoundNotice(null);setRevealed(true);polling.current?.checkNow();
    requestAnimationFrame(()=>{
      const card=document.querySelector<HTMLElement>('.game-main .role-card, .game-main .ballot-panel');
      if(card&&card.getBoundingClientRect().bottom>window.innerHeight-55)card.scrollIntoView({block:'start'});
    });
  };
  const independentRound=(v?.roundRulesVersion??1)>=INDEPENDENT_MURDERS_VERSION;
  const rates=pointsFor(v?.roundRulesVersion??ROUND_RULES_VERSION);
  const mayGuessKillers=independentRound&&killer&&!soloKiller&&!v?.secret?.killerReveal?.used;
  const needsParticipation=!independentRound&&modern&&killer&&!soloKiller&&privateKillerCount>1&&!!choice&&choice!=='none';
  const needsAwareness=awarenessRules&&v?.secret?.role==='faithful';
  const asksAwareness=needsAwareness&&choice!=='no-killer';
  const targetedAwareness=(v?.roundRulesVersion??1)>=TARGETED_AWARENESS_RULES_VERSION;
  const accusedIds=multipleChoices?accusations:choice&&choice!=='no-killer'?[choice]:[];
  const chooseVictim=(id:string)=>{if(id!==choice){setChoice(id);setPerformed(null);setSuspectedAttempt(null);setAttackerChoice(null);}};
  const ballotHint=v?.paused?'Voting is paused.':!hasChoice
    ?killer?'Choose a victim or No murder.':twoPlayer?'Choose the other player or No killer this round.':'Choose who you think is a Killer.'
    :needsParticipation&&performed===null?'Say whether you did the task yourself.'
    :asksAwareness&&(targetedAwareness?attackerChoice===null:suspectedAttempt===null)?'Choose who you think tried to murder you, or Nobody tried to murder me.':null;
  const hasFollowUp=needsParticipation||mayGuessKillers||asksAwareness;
  const followUp=ballotStep===2&&hasFollowUp;
  const ballotPanel=useRef<HTMLElement>(null);
  function moveBallot(step:number){
    setBallotStep(step);
    requestAnimationFrame(()=>{
      const panel=ballotPanel.current;
      if(!panel)return;
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'start',behavior:'instant'});
    });
  }
  const ballotAction=()=>({type:'ballot',round:v.round,...(multipleChoices?{targets:accusations}:{target:choice==='none'||choice==='no-killer'?null:choice}),...(modern&&killer?{performed:choice==='none'?false:soloKiller||independentRound?true:performed}:{}),...(asksAwareness?targetedAwareness?{suspectedAttackerIds:attackerChoice}:{suspectedAttempt}:{}),...(mayGuessKillers?{killerGuesses}:{})});
  const reviewOpen=phase==='results'&&v?.dispute?.status==='open';
  const myResult=v?.results?.players.find((p)=>p.id===me?.id);
  const personalSummary=myResult?personalResult(myResult,v.results):'';
  const results=historyRound!==null?v?.history.find((h)=>h.round===historyRound):v?.results;
  const scoreList=v?.standings??[...players].sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
  const isFinalRound=!!v?.finalRound&&v.finalRound===v.round;
  const discardedFinal=isFinalRound&&v?.results?.review?.status==='discarded';
  const finalResults=phase==='results'&&isFinalRound&&!discardedFinal;
  const cancelFinal=()=>{setError('');setFinalPlan({round:v.round,expectedFinalRound:v.finalRound??null,enabled:false});setModal('finalPlan');};
  const openRoundStart=()=>{if(busy||pending.current||phase==='results'&&!check?.open)return;setError('');const duration=v.roundMinutes??DEFAULT_ROUND_MINUTES;
    const hours=Math.floor(duration/60);
    setRoundHours(hours>24?'more':String(hours));
    setLongRoundHours(String(Math.max(25,hours)));
    setRoundMinutes(String(duration%60));
    setRoundType(v.gameType??'open');setRoundKillerChoice(suggestedKillerCount(v.readyCount,v.preferredKillerCount)??1);setRoundToStart({type:phase==='lobby'?'start':'nextRound',round:v.round,expectedFinalRound:v.finalRound??null,...(check?{check:check.id}:{})});setModal('roundStart');};
  const maximumRoundKillers=maximumKillerCount(v?.readyCount??0),chosenRoundKillers=Math.min(roundKillerChoice,maximumRoundKillers);
  const startRoundAction=(asFinal:boolean)=>({...roundToStart!,asFinal,roundMinutes:selectedRoundMinutes,gameType:roundType,readyIds:players.filter((p)=>p.nextActive).map((p)=>p.id),...(v.readyCount>=6?{killerCount:chosenRoundKillers}:{})});
  const durationFields=<fieldset className="round-duration" disabled={busy}><legend>Round length</legend><div className="round-duration-row"><div><label htmlFor="create-round-hours">Hours</label><select id="create-round-hours" value={roundHours} onChange={e=>{const hours=e.target.value;setRoundHours(hours);if(hours==='0'&&roundMinutes==='0')setRoundMinutes('15');}}>{ROUND_HOUR_OPTIONS.map(hours=><option key={hours} value={String(hours)}>{hours}</option>)}<option value="more">More…</option></select></div><div><label htmlFor="create-round-minutes">Minutes</label><select id="create-round-minutes" value={roundMinutes} onChange={e=>setRoundMinutes(e.target.value)}><option value="0" disabled={roundHours==='0'}>0</option><option value="15">15</option><option value="30">30</option><option value="45">45</option></select></div></div>{roundHours==='more'&&<><label htmlFor="create-round-more-hours">Number of hours</label><input id="create-round-more-hours" type="number" min={25} step={1} value={longRoundHours} onChange={e=>setLongRoundHours(e.target.value)} required inputMode="numeric"/></>}</fieldset>;
  const invalidHours=roundHours==='more'&&(!Number.isSafeInteger(Number(longRoundHours))||Number(longRoundHours)<25||!Number.isSafeInteger(selectedRoundMinutes*60000+now));
  const startRoundHint=invalidHours?'Enter a whole number of hours from 25 upwards.':!me?.isAdmin?'Only the Game Master can start a round.':reviewOpen?'Wait for the dispute vote to finish.':v?.paused?'Resume the game before starting a round.':phase==='results'&&(!check?.open||roundToStart?.check!==check.id)?'Open next-round setup first.':v?.readyCount<MIN_PLAYERS?'At least two players need to be ready.':!roundToStart||roundToStart.round!==v?.round||roundToStart.expectedFinalRound!==(v?.finalRound??null)?'The round has changed. Close this window and try again.':null;
  const attendanceVisible=phase==='results'&&!finalResults&&check?.open&&!players.find((p)=>p.id===me.id)?.left;
  const attendanceDisabled=busy||v?.paused||reviewOpen;
  const sittingOut=check?.excluded?.includes(me?.id);
  const attendanceChoices=attendanceVisible&&<div className="attendance-buttons">
    <button className={`button ${check.myAnswer===true?'primary':'secondary'}`} aria-pressed={check.myAnswer===true} disabled={attendanceDisabled} onClick={()=>attend(true)}>I’m playing</button>
    <button className={`button ${check.myAnswer===false?'primary':'secondary'}`} aria-pressed={check.myAnswer===false} disabled={attendanceDisabled} onClick={()=>attend(false)}>Sit out this round</button>
  </div>;
  const attendanceRoster=attendanceVisible&&<div className="attendance-roster" role="region" tabIndex={0} aria-label="Next round players">{[null,true,false].map(answer=>{
    const group=players.filter((p)=>!p.left&&(check.answers[p.id]??null)===answer);
    const label=answer===true?'Ready':answer===false?'Sitting out':'Waiting for a reply';
    if(!group.length)return null;
    return <section key={label}>
      <h3>{label} ({group.length})</h3>
      {group.length>0&&<ul>{group.map((p)=>{
        const excluded=check.excluded?.includes(p.id);
        return <li key={p.id}><span>{answer===true&&<Check size={15} aria-hidden/>} {p.name}</span>
          {me.isAdmin&&p.id!==me.id&&(answer!==false||excluded)&&<button className="text-button" aria-label={excluded?`Allow ${p.name} to play`:`Sit out ${p.name}`} disabled={attendanceDisabled}
            onClick={()=>act({type:'setAttendanceSitOut',...attendanceArgs,playerId:p.id,sitOut:!excluded})}>{excluded?'Allow to play':'Sit out'}</button>}
        </li>;
      })}</ul>}
    </section>;
  })}</div>;
  function showRoundScores(){
    const heading=document.querySelector<HTMLElement>('.game-main .results-list-heading h3');
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:'start'});
  }
  function showMyScore(){
    const row=document.querySelector<HTMLDetailsElement>('.game-main .your-result');
    if(!row)return;
    row.open=true;
    row.querySelector('summary')?.focus({preventScroll:true});
    row.scrollIntoView({block:'start'});
  }
  const resultsWaitText=reviewOpen?'Waiting for the dispute vote before continuing.':finalResults?me?.isAdmin?'Finish the game when everyone has seen the results.':'Waiting for the Game Master to finish the game.':me?.isAdmin?'Start the next round when everyone is ready.':'Waiting for the Game Master to start the next round.';
  const disputePanel=<DisputePanel inDialog={modal==='disputePrompt'} view={v} now={now+offset} busy={busy} open={()=>{setError('');setModal('openDispute');}} vote={(choice:'keep'|'discard')=>{setError('');setDisputeChoice(choice);setModal('disputeVote');}}/>;
  const finalPlanStale=!finalPlan||finalPlan.round!==v?.round||finalPlan.expectedFinalRound!==(v?.finalRound??null);
  const closeModal=()=>{if(!busy){if(modal==='disputePrompt'||modal==='disputeVote')setDismissedDispute(disputeKey);if(modal==='missionChange')setSeenTaskRequest(requestKey);if(modal==='attendance')setDismissedAttendance(attendanceKey);setModal(null);setTaskToChange(null);setError('');}};
  const openRules=()=>{setError('');setModal('rules');};
  const closedCard=me?.active&&!revealed&&(phase==='playing'||phase==='voting');
  const adminControls=me?.isAdmin&&phase!=='ended'&&phase!=='lobby'&&<><section className="admin-toolbar" aria-label="Game Master controls"><div className="admin-toolbar-actions">

          {phase==='results'&&(finalResults?<button className="button primary" disabled={busy||v.paused||reviewOpen} onClick={()=>{setError('');setModal('finishGame');}}><Trophy size={14}/> Finish game</button>:<button className="button primary" disabled={busy||v.paused||reviewOpen} onClick={openCheck}><Play size={14}/> Start next round</button>)}
          {phase==='playing'&&<button className="button secondary" disabled={busy||v.paused} onClick={()=>setModal('roundtable')}><Vote size={14}/> Call Court</button>}
          {phase==='voting'&&<button className="button secondary" disabled={busy||v.paused||!!(session?.demo&&me.active&&!v.myBallot)} onClick={()=>session?.demo?advanceDemo():setModal('finishVoting')}><CheckCheck size={14}/> Finish voting</button>}
          {(phase!=='results'||v.paused)&&<button className="button secondary" disabled={busy} onClick={()=>act({type:v.paused?'resume':'pause'})}>{v.paused?<Play size={14}/>:<Pause size={14}/>} {v.paused?'Resume':'Pause'}</button>}

        {finalResults?<button className="button secondary" disabled={busy||reviewOpen} onClick={cancelFinal}>Keep playing</button>:null}
      </div></section>{reviewOpen&&<p className="admin-dispute-note">Wait for the dispute vote to finish before starting another round or ending the game.</p>}</>;
  const courtProgress=phase==='voting'&&<section className="court-progress" aria-label="Voting progress">
        <div><b>{v.submittedCount} of {v.activeCount} submitted</b></div>
        <div className="progress-track"><span style={{width:(v.submittedCount/v.activeCount*100)+'%'}}/></div>
        {session?.demo?<p className="fine">{me.active&&!v.myBallot?'Submit your answers first. Then choose Finish voting to simulate the other players.':'Choose Finish voting to see how the other players voted.'}</p>:!v.voteDeadline&&<p className="fine">The five-minute timer starts at {Math.ceil(v.activeCount/2)} {v.activeCount===2?'submission':'submissions'}.</p>}
        <details key={v.myBallot?'sent':'waiting'} className="submission-panel"><summary>See who has voted</summary><ul tabIndex={0} aria-label="Voting status, waiting players first">{players.filter((p)=>p.active).sort((a,b)=>Number(!!a.submitted)-Number(!!b.submitted)).map((p)=><li key={p.id}><span className="avatar">{initials(p.name)}</span><b>{p.name}{p.id===me.id&&<small> YOU</small>}</b><span className={`submission-status ${p.submitted?'sent':''}`}>{p.submitted?<CheckCheck size={14}/>:<Clock size={14}/>} {p.submitted?'Submitted':'Not yet'}</span></li>)}</ul></details>
      </section>;
  return <div className={`site-shell ${screen==='game'&&['playing','voting'].includes(phase)&&me?.active&&revealed?'private-role-open':''}`}>
    <header className="site-header"><button className="logo-button" onClick={goHome} aria-label="Kill in Plain Sight home"><Logo/></button><div className="header-actions">{screen==='game'?<><button className="icon-button menu-trigger" onClick={()=>setModal('menu')} aria-label="Game menu"><MoreHorizontal size={23}/></button></>:<button aria-label="How to play" className="help-button" onClick={openRules}><HelpCircle size={17}/><span>How to play</span></button>}</div></header>
    {screen==='resume'&&<main className="entry-wrap"><section className="panel resume-panel" aria-live="polite"><LoaderCircle size={25} className={connected?'spin':''}/><h1>Returning to your game</h1><p>{connected?'Finding your saved game.':'Could not connect yet. Your sign-in is still saved.'}</p>{!connected&&<button className="button secondary" onClick={()=>polling.current?.checkNow()}>Try again</button>}</section></main>}
    {screen==='home'&&<main className="landing"><section className="hero"><div className="hero-copy"><h1>Kill in<br/>{' '}<em>Plain Sight</em></h1><RecentGames games={recent.filter(game=>game.expiresAt>now)} busy={busy} onOpen={openRecent}/>
      <p className="hero-description">
      <strong>Trust no one. Suspect everyone.</strong>
      <span>A small favour could be a murder attempt. An innocent gesture could be a secret signal.</span>
      <span>Killers carry out secret tasks while Innocents try to uncover them. Play with friends and family at a get-together, over an evening or across a weekend.</span>
    </p><div className="hero-facts"><span><Users size={15}/> 2–30 players</span></div><div className="hero-buttons"><button className="button primary" onClick={()=>{setName('');setGameName('');setPasscode('');resetRoundLength();setError('');setModal('create');}}>Create a game</button><button className="button secondary" onClick={()=>{setGameEntry('');setError('');setModal('joinGame');}}>Join a game</button></div>{session&&!session.demo&&!recent.some(game=>game.code===session.code)&&<button className="text-button return-link" onClick={()=>openRecent({code:session.code,playerName:session.playerName||'',gameName:session.gameName||''})}>Return to your game</button>}<button className="demo-link" onClick={()=>setModal('demoRole')}><Play size={12}/> Try demo</button></div></section></main>}
    {screen==='entrance'&&<main className="entrance-main"><button className="text-button back-link" onClick={goHome}><ArrowLeft size={15}/> Back</button><section className="panel entrance-panel"><h1>{entryGameName||'Game invite'}</h1>{entryLoading?<p role="status"><LoaderCircle className="spin" size={17}/> Opening invite…</p>:entryGameName?<>{entryMode==='login'&&<p>Sign in with your name and player code.</p>}<form onSubmit={e=>{e.preventDefault();if(entryMode==='choice')setEntryMode('join');else enter(entryMode);}}>
      {entryMode==='choice'?<div className="entry-options"><button type="button" className="button join-highlight full" onClick={()=>{setEntryMode('join');setPasscode('');setError('');}}><Users size={16}/> Join as a new player</button><button type="button" className="button secondary full" onClick={()=>{setEntryMode('login');setPasscode('');setError('');}}><KeyRound size={16}/> Sign back in</button></div>:<><label htmlFor="player-entry">Your name</label><input id="player-entry" name="username" value={name} onChange={e=>{setName(e.target.value);setError('');}} placeholder="Alex" autoComplete={entryMode==='login'?'username':'given-name'} maxLength={24} required/><PlayerCodeInput key={entryMode} id="entry-player-code" value={passcode} onChange={setPasscode} choosing={entryMode==='join'}/>{error&&<p role="alert" className="form-error">{error}</p>}<button type="submit" disabled={busy} className={`button ${entryMode==='join'?'join-highlight':'primary'} full`}>{busy?<LoaderCircle className="spin" size={17}/>:entryMode==='login'?'Sign in':'Join the game'}</button><button className="text-button full" type="button" onClick={()=>{setEntryMode('choice');setPasscode('');setError('');}}>Back to options</button></>}
      {entryMode==='choice'&&error&&<p className="form-error" role="alert">{error}</p>}</form>{entryMode==='choice'&&<p className="fine">Your name and player code let you return to this game.</p>}</>:error&&<p className="form-error" role="alert">{error}</p>}</section></main>}
    {screen==='game'&&v&&<main className="game-main">
      {session?.demo&&<div className="demo-banner"><span><Sparkles size={15}/><b>DEMO</b></span><button onClick={()=>setModal('demoRole')}>Restart demo <RefreshCw size={14}/></button></div>}
      {!connected&&!session?.demo&&<div className="alert" role="status">Reconnecting. This screen may not show the latest changes yet.</div>}
      <div className="game-heading"><div><span className={`eyebrow ${phase==='lobby'||phase==='ended'?'':'game-name'}`}>{phase==='lobby'?'LOBBY':phase==='ended'?'GAME ENDED':v.name}</span><h1 tabIndex={-1} className={phase==='lobby'||phase==='ended'?'':'round-heading'}>{phase==='lobby'||phase==='ended'?v.name:`Round ${v.round}`}</h1>{phase!=='ended'&&<p className="game-setting">{v.gameType==='close'?'Close Quarters':'Open Season'} · {Math.floor(v.roundMinutes/60)>0?Math.floor(v.roundMinutes/60)+' hr ':''}{v.roundMinutes%60?v.roundMinutes%60+' min':''}</p>}</div><div className="player-identity"><span>{me.name}<small>{me.isAdmin&&<span className="game-master-badge">Game Master</span>}{me.score} {Math.abs(me.score)===1?'pt':'pts'}</small></span></div></div>
      {adminNotice!==null&&me.isAdmin&&phase!=='ended'&&<div className="round-notice" role="status"><Crown size={18}/><b>You are now the Game Master.</b><button className="icon-button" aria-label="Dismiss Game Master notice" onClick={dismissAdminNotice}><X size={16}/></button></div>}
      {roundNotice!==null&&phase==='playing'&&me.active&&<span className="sr-only" role="status">Round {roundNotice} · Check your role</span>}
      {v.paused&&<div className="pause-banner"><Pause size={17}/><div><b>Game paused</b><span>{me.isAdmin?'Choose Resume when everyone is ready.':'Waiting for the Game Master to resume.'}</span></div></div>}
      {error&&<div className="alert" role="alert">{error}<button className="icon-button" onClick={()=>setError('')} aria-label="Dismiss error"><X size={15}/></button></div>}
      <>
      {!closedCard&&adminControls}
      {attendanceVisible&&!me.isAdmin&&<button className="button secondary" onClick={()=>{setError('');setModal('attendance');}}>{check.myAnswer===false?'Sitting out next round · Change':'Playing next round?'}</button>}
      {v.finalRound&&phase!=='ended'&&<div className={isFinalRound&&phase!=='results'?'final-round-banner compact':'final-round-banner'} role="status"><Flag size={17}/><div><b>{isFinalRound?'Final round':`Round ${v.finalRound} will be the final round`}</b>{(!isFinalRound||phase==='results')&&<span>{discardedFinal?'This round did not count. Start a fresh round or finish with the earlier scores.':isFinalRound?me.isAdmin?'Check the results before finishing the game.':'Check the results before the Game Master finishes the game.':phase==='lobby'?'The game will finish after its first round.':phase==='results'?'The next round will be the last. The Game Master starts it when everyone is ready.':'Finish this round as usual. The next round will be the last.'}</span>}</div>{me.isAdmin&&!finalResults&&<button className="text-button" disabled={busy||reviewOpen} onClick={cancelFinal}>{isFinalRound?'Keep playing':'Cancel plan'}</button>}</div>}
      {phase==='lobby'&&<>
        <section className="panel roster-card">
          <h2>{v.readyCount} {v.readyCount===1?'player':'players'} ready</h2>
          <div className="lobby-players">{players.map((p)=><span key={p.id} className={p.nextActive?'':'sitting-out'}><span className="avatar">{initials(p.name)}</span>{p.name}</span>)}</div>
          {v.readyCount<MIN_PLAYERS&&<p className="fine">You need at least two players.</p>}
          {me.isAdmin&&<button className="button primary full" disabled={busy||v.readyCount<MIN_PLAYERS||v.paused} onClick={openRoundStart}><Play size={14}/> Start game</button>}
          {!me.isAdmin&&<span className="waiting-pill"><span className="live-dot"/> Waiting for the Game Master</span>}{!me.nextActive&&<button className="text-button" disabled={busy} onClick={()=>act({type:'ready',ready:true})}>I am ready to play</button>}</section>
        <section className="panel lobby-panel"><h2>Invite players</h2>
          <div className="lobby-invite-actions"><button className="button secondary" disabled={!canInvite} onClick={openInvite}><QrCode size={16}/> Show QR code</button><button className="button secondary" disabled={!canInvite} onClick={shareInvite}><LinkIcon size={14}/> Share link</button></div>{canInvite&&<div className="shared-game-code lobby-game-code"><span>GAME CODE</span><strong>{v.code}</strong><button className="button secondary full" onClick={()=>copy(v.code,'Game code copied.')}>Copy game code</button></div>}
        </section>
      </>}
      {(v.roundRulesVersion??1)<ROUND_RULES_VERSION&&['playing','voting'].includes(phase)&&<p className="fine legacy-rules">This round uses older rules. The new rules start next round.</p>}
      {twoPlayer&&['playing','voting'].includes(phase)&&<p className="fine round-mode-note">Two-player round · 0 or 1 Killer</p>}
      {phase==='playing'&&<section className="clock-panel"><div><span className="clock-label"><span className="eyebrow">COURT IN</span>{!session?.demo&&<button type="button" className="icon-button refresh-game" aria-label="Refresh game" disabled={busy||refreshing} onClick={refreshGame}><RefreshCw size={17} className={refreshing?'spin':''}/></button>}</span><strong className={v.paused?'paused-clock':''}>{clock}</strong></div></section>}
      {phase==='voting'&&v.voteDeadline&&<div className="vote-deadline">Voting closes in <b>{clock}</b></div>}
      {!closedCard&&courtProgress}
      {!me.active&&['playing','voting'].includes(phase)?<section className="panel waiting-panel"><div className="round-icon"><Hourglass size={28}/></div><h2>{isFinalRound?'Watching the final round':me.nextActive?'Waiting for the next round':'Sitting out'}</h2><p>{phase==='playing'?'Waiting for this round to finish.':'Waiting for everyone to finish voting.'}</p><p className="fine">{isFinalRound?'Watch the results. If the group carries on, you can play next round.':me.nextActive?'Confirm you are playing when the Game Master asks.':'Your score is saved.'}</p>{!me.nextActive&&<button className="button secondary" disabled={busy} onClick={()=>act({type:'ready',ready:true})}>Play next round</button>}</section>:
      phase==='playing'&&v.secret&&<section className={`role-card${revealed&&killer?' killer-role-card':''}`}>
        <div className="private-heading"><span className="eyebrow"><KeyRound size={12}/> PRIVATE ROLE</span>{revealed&&<div className="role-heading-actions"><button className="text-button role-hide-inline" onClick={()=>setRevealed(false)}><EyeOff size={15}/> Hide role</button></div>}</div>
        {!revealed?<div className="sealed-role"><h2>Your role is ready</h2><p>Keep your screen private.</p><button className="button primary" onClick={showPrivate}><Eye size={16}/> Show role</button></div>:<>
          <div className="role-reveal">{killer?<Mark/>:<Shield size={28}/>}<h2 className={killer?'killer-text':''}>{killer?'Killer':'Innocent'}</h2>{killer&&<p>{v.secret.otherTraitors?`${v.secret.otherTraitors} other Killer${v.secret.otherTraitors===1?'':'s'}`:'You are the only Killer this round.'}</p>}</div>
          {killer?<>
            <div className="secret-details">
              <section className="murder-task-block"><span className="eyebrow">MURDER TASK</span><h3>{v.secret.mission.title}</h3><p className="murder-task-instruction">{v.secret.mission.instruction}</p>
              </section>
              {v.secret.signal&&<section className="recognition-block"><span className="eyebrow">RECOGNITION SIGNAL</span>{v.secret.signal.reply?<><p className="signal-question">“{v.secret.signal.prompt}”</p><p>Reply:</p><blockquote>“{v.secret.signal.reply}”</blockquote><p className="fine">All Killers have the same question and reply.</p></>:<><p className="signal-instruction">{v.secret.signal.prompt}</p></>}</section>}
              <KillerPlan killerCount={privateKillerCount} independent={independentRound}/>
              <div className="mission-actions">
                <TaskChangeControls clock={requestClock} solo={soloKiller} remaining={taskChangesRemaining} request={missionRequest} disabled={busy||v.paused} onRequest={()=>{setError('');setTaskChangeError('');setTaskToChange({round:v.round,missionId:v.secret!.mission.id,requestRevision:v.secret?.missionChangeRevision??0});setModal('changeMission');polling.current?.checkNow();}} onReview={()=>{setError('');setTaskChangeError('');setModal('missionChange');polling.current?.checkNow();}}/>
                {v.secret.killerReveal&&<KillerReveal reveal={v.secret.killerReveal} disabled={busy||v.paused} onReveal={()=>{setRevealRound(v.round);setError('');setModal('killerReveal');}}/>}
              </div>
            </div>

          </>:<>
            <div className="innocent-note">
              {twoPlayer?<p>Is the other player a Killer? Watch for a murder attempt.</p>:<p>Watch for suspicious behaviour. At Court, {multipleChoices?`choose between 1 and ${v.accusationLimit} people you suspect`:'choose a suspected Killer'}{awarenessRules?targetedAwareness?' and choose who you think tried to murder you':' and say whether someone tried to murder you':null}.</p>}
            </div>
          </>}
          {v.secret.mostLikely&&<MostLikelyQuestionCard key={`${v.code}:${me.id}:${v.round}:${v.secret.mostLikely.question.id}`} data={v.secret.mostLikely} players={roundChoices} busy={busy} paused={v.paused} error={mostLikelyError} onSkip={()=>setRevealed(false)} onClearError={()=>setMostLikelyError('')} onAnswer={target=>act({type:'mostLikelyAnswer',round:v.round,questionId:v.secret!.mostLikely!.question.id,target})}/>}
          {v.roundRulesVersion>=12?<details className="role-rules"><summary>Scoring and rules<ChevronDown size={18}/></summary><div className="role-rules-body">
            {killer&&<>{independentRound&&<section className="killer-court-note"><h4>At Court</h4><p>Report who you completed the task on, even if they spotted you, or choose No murder.{mayGuessKillers?' Earn extra points by identifying the other Killers.':''}</p></section>}</>}
            {killer&&!soloKiller&&!independentRound&&<p>Use the signal to find the other Killers. Keep your victim secret. Extra attempts may draw suspicion. At Court, say whether you did the task yourself.</p>}<CurrentScores killer={killer} rulesVersion={v.roundRulesVersion} twoPlayer={twoPlayer} solo={soloKiller} limit={v.accusationLimit}/><button className="text-button" onClick={()=>setModal('rules')}>Full rules and scoring</button></div></details>:<RoleScoring killer={killer} solo={soloKiller} twoPlayer={twoPlayer} modern={modern} suspicionRules={(v.roundRulesVersion??1)>=7} suspectedPoints={suspectedMurderPoints(v.roundRulesVersion??1)} revealRules={(v.roundRulesVersion??1)>=KILLER_REVEAL_RULES_VERSION} accusationPoints={correctAccusationPoints(v.roundRulesVersion??1)} accusationLimit={v.accusationLimit??1} awarenessRules={awarenessRules} penaltyRules={penaltyRules} targetedAwareness={targetedAwareness} onRules={openRules}/>}
          <button className="text-button full hide-secret role-hide-action" onClick={()=>setRevealed(false)}><EyeOff size={16}/> Hide role</button>
        </>}
      </section>}
      {phase==='voting'&&me.active&&v.secret&&<section ref={ballotPanel} tabIndex={-1} aria-label="Court" className="panel ballot-panel"><div className="private-heading"><span className="eyebrow"><KeyRound size={12}/> PRIVATE ANSWERS</span></div>{!revealed?<div className="sealed-ballot"><h2 aria-live="polite">{v.myBallot?<><CheckCheck size={23}/> Submitted</>:'Court is in session'}</h2><p>{v.myBallot?'Waiting for votes.':'Keep your screen private.'}</p><button className="button primary" onClick={showPrivate}><Eye size={16}/>{v.myBallot?'View my answers':'Join Court'}</button></div>:<>{!v.myBallot&&hasFollowUp&&(!twoPlayer||hasChoice)&&<div className="ballot-steps">
        {followUp&&<button className="text-button" onClick={()=>moveBallot(1)}><ArrowLeft size={16}/> {killer?'Edit report':'Edit suspects'}</button>}
        <span className="eyebrow">Step {followUp?2:1} of 2</span>
      </div>}
      {!v.myBallot&&!followUp&&<div className="ballot-intro"><span className="eyebrow">YOU ARE {killer?'A':'AN'} {roleLabel(v.secret.role).toUpperCase()}</span><h2>{killer?modern&&!soloKiller&&!independentRound?'Who did the Killers murder?':'Who did you try to murder?':twoPlayer?'Is there a Killer?':'Who do you suspect?'}</h2>{!multipleChoices&&<p>{killer?soloKiller||independentRound?'If you completed the task, name the person even if you think someone spotted you. Otherwise, choose No murder.':'Choose the victim or No murder.':twoPlayer?'Choose the other player if you suspect them, or No killer this round.':'Choose the player you suspect.'}</p>}</div>}{v.myBallot?<div className="locked-detail"><CheckCheck size={24}/><p>{multipleChoices?<>You accused <b>{accusedNames(resultAccusations({votedForIds:v.myBallot.targetIds,votedFor:v.myBallot.targetId}))}</b>.</>:v.myBallot.targetId?<>You {v.myBallot.kind==='report'?'reported':'accused'} <b>{players.find((p)=>p.id===v.myBallot.targetId)?.name}</b>.</>:v.myBallot.kind==='accusation'?<>You chose <b>No killer this round</b>.</>:<>You reported <b>No murder</b>.</>}</p>{modern&&killer&&!independentRound&&<p className="participation-summary">{v.myBallot.performed?'You did the task yourself.':'You did not do the task yourself.'}</p>}{mayGuessKillers&&<p className="participation-summary">{v.myBallot.killerGuesses?.length?<>You guessed <b>{accusedNames(v.myBallot.killerGuesses)}</b>.</>:'You made no guesses about the other Killers.'}</p>}{needsAwareness&&typeof v.myBallot.suspectedAttempt==='boolean'&&<p className="participation-summary">{targetedAwareness?v.myBallot.suspectedAttackerIds?.length?<>You think <b>{accusedNames(v.myBallot.suspectedAttackerIds)}</b> tried to murder you.</>:<>You think <b>nobody</b> tried to murder you.</>:<>You think someone tried to murder you: <b>{v.myBallot.suspectedAttempt?'Yes':'No'}</b>.</>}</p>}<span className="fine">Your answers are saved and cannot be changed.</span></div>:<>
        {!followUp?<>{multipleChoices?<AccusationChoices players={roundChoices} selected={accusations} limit={v.accusationLimit} disabled={busy||v.paused} onChange={ids=>{setAccusations(ids);if(!ids.length){setSuspectedAttempt(null);setAttackerChoice(null);}else setAttackerChoice(previous=>previous===null?null:previous.length===0?[]:previous.filter(id=>ids.includes(id)).length?previous.filter(id=>ids.includes(id)):null);}}/>:<div className="ballot-list" role="radiogroup" onKeyDown={moveBallotFocus} aria-label={killer?'Choose your murder report':twoPlayer?'Choose your vote':'Choose your vote'}>{roundChoices.map((p)=><button className={`ballot ${choice===p.id?'selected':''}`} role="radio" tabIndex={choice===p.id||!choice&&p.id===roundChoices[0]?.id?0:-1} aria-checked={choice===p.id} key={p.id} disabled={busy||v.paused} onClick={()=>chooseVictim(p.id)}><span className="avatar">{initials(p.name)}</span><b>{p.name}</b><span className="radio-dot">{choice===p.id&&<Check size={12}/>}</span></button>)}{twoPlayer&&!killer&&<button className={`ballot no-murder ${choice==='no-killer'?'selected':''}`} role="radio" tabIndex={choice==='no-killer'?0:-1} aria-checked={choice==='no-killer'} disabled={busy||v.paused} onClick={()=>chooseVictim('no-killer')}><span className="avatar"><Shield size={16}/></span><b>No killer this round</b><span className="radio-dot">{choice==='no-killer'&&<Check size={12}/>}</span></button>}{v.secret.role==='traitor'&&<button className={`ballot no-murder ${choice==='none'?'selected':''}`} role="radio" tabIndex={choice==='none'?0:-1} aria-checked={choice==='none'} disabled={busy||v.paused} onClick={()=>chooseVictim('none')}><span className="avatar"><X size={16}/></span><b>No murder</b><span className="radio-dot">{choice==='none'&&<Check size={12}/>}</span></button>}</div>}</>:<>
        {needsParticipation&&<fieldset className="participation-step" disabled={busy||v.paused}><legend>Did you personally complete the murder task on {players.find((p)=>p.id===choice)?.name}?</legend><div className="participation-options">{[true,false].map(value=><label className={`participation-option ${performed===value?'selected':''}`} key={String(value)}><input type="radio" name="performed-task" checked={performed===value} onChange={()=>setPerformed(value)}/><span>{value?'Yes':'No'}</span></label>)}</div><p className="fine">Choose Yes if you did the task, even if you think you were caught.</p></fieldset>}{mayGuessKillers&&hasChoice&&<KillerGuesses points={rates.identification} players={roundChoices} limit={privateKillerCount-1} selected={killerGuesses} disabled={busy||v.paused} onChange={setKillerGuesses}/>} {asksAwareness&&hasChoice&&(targetedAwareness?<AttackerChoices players={roundChoices.filter((p)=>accusedIds.includes(p.id))} selected={attackerChoice} disabled={busy||v.paused} onChange={setAttackerChoice}/>:<fieldset className="participation-step awareness-step" disabled={busy||v.paused}><legend>Do you think someone tried to murder you this round?</legend><div className="participation-options">{[true,false].map(value=><label className={`participation-option ${suspectedAttempt===value?'selected':''}`} key={String(value)}><input type="radio" name="suspected-attempt" checked={suspectedAttempt===value} onChange={()=>setSuspectedAttempt(value)}/><span>{value?'Yes':'No'}</span></label>)}</div><p className="fine">Spot an attempt on your life: +1. Get it wrong: −1. Correctly answer No: 0.</p></fieldset>)}</>}
        <div className="ballot-actions">
          {hasFollowUp&&!followUp?
            <button className="button primary full" disabled={busy||v.paused||!hasChoice} onClick={()=>moveBallot(2)}>
              Continue{multipleChoices&&<span aria-live="polite"> · {accusations.length} selected</span>} <ArrowRight size={16}/>
            </button>:
            <button className="button primary full" disabled={!!ballotHint||busy} onClick={()=>setModal('ballot')}>Review my {killer?'report':multipleChoices?'choices':'vote'} <KeyRound size={16}/></button>}
        </div>
      </>}<button className="text-button full hide-secret ballot-hide" onClick={()=>setRevealed(false)}><EyeOff size={15}/> Hide my answers</button></>}</section>}

      {closedCard&&<>{courtProgress}{adminControls}</>}
      {phase==='results'&&v.results&&<><section className="reveal-intro"><h2>{isFinalRound?'Final round results':'Round results'}</h2></section>{modal!=='disputePrompt'&&(reviewOpen||v.results.review)&&disputePanel}{v.results.review?.status!=='discarded'&&<section className="reveal-story"><RoundStory results={v.results}/></section>}{myResult?<button type="button" className="my-result" onClick={showMyScore}><span><span className="eyebrow">YOUR SCORE</span>{personalSummary&&<span className="score-summary">{personalSummary}</span>}<span className="score-link">View breakdown <ChevronDown size={15}/></span></span><strong className={myResult.delta<0?'negative':'positive'}>{myResult.delta>0?'+':''}{myResult.delta}<small>{myResult.score} TOTAL</small></strong></button>:<section className="waiting-result"><Hourglass size={18}/><p>You did not play this round.</p></section>}<button className="text-button round-scores-link" onClick={showRoundScores}>View round scores <ChevronDown size={16}/></button><RoundTask results={v.results}/><MostLikelyResult result={v.results.mostLikely}/><Results results={v.results} me={me.id} showMurderSummary={false}/><div className="results-followup">{v.results.players.length>=6&&<button className="text-button back-top" onClick={()=>{window.scrollTo({top:0,behavior:'instant'});document.querySelector<HTMLElement>('.game-heading h1')?.focus({preventScroll:true});}}>Back to top <ChevronDown size={16}/></button>}{!reviewOpen&&!v.results.review&&disputePanel}{needsDisputeVote?<button className="button primary full" onClick={()=>setDismissedDispute('')}>Vote on this dispute</button>:me.isAdmin?<p className="round-results-wait">{resultsWaitText}</p>:<div className="results-waiting" role="status"><Hourglass size={19} aria-hidden="true"/><span>{resultsWaitText}</span></div>}</div></>}
      {phase==='ended'&&<section className="ended-panel finish-panel"><GameFinish summary={v.finishSummary} me={me.id}/><div className="finish-actions"><button className="button primary full" onClick={()=>{setName(me.name);setGameName('');setPasscode('');resetRoundLength();setModal('create');}}>Create another game <ArrowRight size={16}/></button></div></section>}
      {canInvite&&phase!=='lobby'&&<section className="game-invite-actions" aria-label="Invite players"><button className="button secondary" onClick={openInvite}><QrCode size={16}/> Show QR code</button><button className="button secondary" onClick={shareInvite}><LinkIcon size={14}/> Share link</button></section>}
      </>
      <div className="game-bottom"><button className="text-button" onClick={()=>setModal('players')}><Users size={14}/>{players.length} player{players.length===1?'':'s'}</button><button className="text-button" onClick={()=>{setHistoryRound(null);setModal('scores');}}><Trophy size={14}/> Scores</button>{phase!=='ended'&&<button className="text-button" onClick={()=>setModal('notifications')}><Bell size={14}/> Round alerts</button>}<span className="connection"><span className={`live-dot ${!connected&&!session?.demo?'offline':''}`}/>{session?.demo?'DEMO':connected?'CONNECTED':'RECONNECTING'}</span></div>
    </main>}

    {modal&&<Modal title={modal==='demoRole'?'Try the game':modal==='disputePrompt'?'Should this round count?':modal==='create'?'Create game':modal==='joinGame'?'Join a game':modal==='rules'?'How to play':modal==='menu'?'Game menu':modal==='invite'?'Invite players':modal==='notifications'?'Round alerts':modal==='code'?'Player code':modal==='switchPlayer'?'Save your player code':modal==='players'?'Players':modal==='scores'?'Scores':modal==='killerReveal'?'Reveal other Killers?':modal==='changeMission'?(soloKiller?'Change murder task?':'Request task change?'):modal==='missionChange'?(missionRequest?.status==='accepted'?'Task changed':missionRequest?.status==='expired'||missionRequest?.status==='rejected'?'Task unchanged':missionRequest?.canRespond?'Change murder task?':missionRequest?.total===2?'Waiting for the other Killer':'Waiting for other Killers'):modal==='end'?'End game?':modal==='finishGame'?'Finish game?':modal==='finalPlan'?'Keep playing?':modal==='attendance'?'Playing next round?':modal==='roundStart'?(roundToStart?.type==='start'?'Start game?':'Start next round?'):modal==='roundtable'?'Call Court?':modal==='finishVoting'?'Finish voting?':modal==='adminHandover'?'Choose another Game Master?':modal==='leave'?'Leave game?':modal==='openDispute'?`Dispute round ${v.round}?`:modal==='disputeVote'?'Check your vote':'Check your answers'} close={closeModal} wide={modal==='rules'} concealLabel={modal==='ballot'?'Hide my answers':'Hide role'} conceal={['changeMission','missionChange','killerReveal','ballot'].includes(modal)?hidePrivatePanel:undefined}>
      {modal==='demoRole'?<div className="confirmation demo-setup">
        <fieldset className="game-types">
          <legend>Players</legend>
          <div>{DEMO_SIZES.map(size=><label key={size}>
            <input type="radio" name="demo-size" value={size} checked={size===demoSize} onChange={()=>setDemoSize(size)}/>
            <span>{size} players</span>
          </label>)}</div>
        </fieldset>
        <p>Choose your role for the first round. {demoSize===2?'The other player is simulated.':'The other players are simulated.'}</p>
        <button className="button primary full" onClick={()=>demo('traitor')}><Mark/> Play as a Killer</button>
        <button className="button secondary full" onClick={()=>demo('faithful')}><Shield size={18}/> Play as an Innocent</button>
      </div>:modal==='disputePrompt'?<>{disputePanel}<button className="text-button full" onClick={closeModal}>Check the results first</button></>:modal==='rules'?<Rules rulesVersion={v?.roundRulesVersion>=12&&v.round>0?v.roundRulesVersion:undefined}/>:modal==='joinGame'?<form onSubmit={e=>{e.preventDefault();findGame();}}><p className="modal-description">Enter the game code or paste the invite link.</p><label htmlFor="find-game">Game code or invite link</label><input id="find-game" value={gameEntry} onChange={e=>setGameEntry(e.target.value)} placeholder="ABC234" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={2048} required/>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" type="submit" disabled={busy}>Find game</button></form>:modal==='create'?<form onSubmit={e=>{e.preventDefault();enter('create');}}><label htmlFor="create-name">Your name</label><input id="create-name" value={name} onChange={e=>setName(e.target.value)} placeholder="Alex" maxLength={24} required autoComplete="given-name"/><label htmlFor="create-game">Game name</label><input id="create-game" value={gameName} onChange={e=>{setGameName(e.target.value);setError('');}} placeholder="Saturday game" maxLength={40} required/><PlayerCodeInput id="create-player-code" value={passcode} onChange={setPasscode} choosing/><GameTypeSelect value={createType} onChange={setCreateType} disabled={busy}/>{durationFields}{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" type="submit" disabled={busy}>{busy?<LoaderCircle className="spin" size={17}/>:<>Create the game <ArrowRight size={17}/></>}</button><p className="fine centred">2–30 players</p><p className="fine retention-note">Game names are reserved for seven days from creation. After that, the game and scores are deleted.</p></form>:
      modal==='menu'?<div className="menu-list"><button onClick={()=>setModal('code')}><KeyRound size={18}/> My player code <ArrowRight size={15}/></button><button onClick={openInvite}><LinkIcon size={18}/> Invite someone <ArrowRight size={15}/></button><button onClick={()=>setModal('players')}><Users size={18}/> Players <ArrowRight size={15}/></button><button onClick={()=>{setHistoryRound(null);setModal('scores');}}><Trophy size={18}/> Scores and past rounds <ArrowRight size={15}/></button>{phase!=='ended'&&<button onClick={()=>setModal('notifications')}><Bell size={18}/> Round alerts <ArrowRight size={15}/></button>}<button onClick={()=>setModal('rules')}><HelpCircle size={18}/> How to play <ArrowRight size={15}/></button><button onClick={openSwitchPlayer}><LogOut size={18}/> Switch player <ArrowRight size={15}/></button>{phase!=='ended'&&<button onClick={()=>openDeparture('leave')}><LogOut size={18}/> Leave game <ArrowRight size={15}/></button>}{me.isAdmin&&phase!=='ended'&&!finalResults&&<button className="button secondary end-game" disabled={busy||reviewOpen} onClick={()=>setModal('end')}>End game</button>}</div>:
      modal==='notifications'?<RoundAlerts session={session!}/>:
      modal==='invite'?<div className="code-dialog"><p>{canInvite?phase==='lobby'?`Scan to join ${v.name} or share the link.`:`Scan to join ${v.name}, share the link or use the game code.`:session?.demo?'Joining is available in a real game.':'This game has ended.'}</p>{canInvite&&<div className="invite-qr"><QRCodeSVG value={inviteUrl} size={224} level="M" marginSize={4} bgColor="#ffffff" fgColor="#111111" role="img" aria-label={`QR code to join ${v.name}`} title={`Join ${v.name}`}/></div>}<button className="button primary full" disabled={!canInvite} onClick={shareInvite}><LinkIcon size={16}/> Share link</button>{canInvite&&phase!=='lobby'&&<div className="shared-game-code"><span>GAME CODE</span><strong>{v.code}</strong><button className="button secondary full" onClick={()=>copy(v.code,'Game code copied.')}>Copy game code</button></div>}<p className="fine">Share this with your group. Keep your player code private.</p></div>:
      modal==='code'?<div className="code-dialog"><p>Use this code to return as <b>{me.name}</b> in <b>{v.name}</b>. Keep this code private.</p><PlayerCode code={session!.passcode} demo={session!.demo} onCopy={copyPlayerCode}/>{me.isAdmin&&<p className="fine">Your code also unlocks the Game Master controls.</p>}<button className="button secondary full" onClick={closeModal}><EyeOff size={15}/> Hide my code</button></div>:
      modal==='switchPlayer'?<div className="confirmation exit-code-dialog"><p>Save your code to return as <b>{me.name}</b> in <b>{v.name}</b>. Switching players keeps your place in the game.</p><PlayerCode code={session!.passcode} demo={session!.demo} onCopy={copyPlayerCode}/><button className="button primary full" disabled={busy} onClick={()=>entrance(session!.code,v.inviteKey||'',v.name)}>Continue</button><button className="button secondary full" disabled={busy} onClick={closeModal}>Cancel</button></div>:
      modal==='players'?<><p className="modal-description">{phase==='lobby'?'Ready players join when the Game Master starts.':'Changes apply to the next round.'}</p><div className="roster">{players.map((p)=><div key={p.id}><span className="avatar">{initials(p.name)}</span><div><b>{p.name}{p.id===me.id&&<small> YOU</small>}{p.isAdmin&&<small> GAME MASTER</small>}</b><span>{p.left?'Left the game':check?.open?(check.answers[p.id]===true?'Playing next round':check.answers[p.id]===false?'Sitting out next round':'Waiting for a reply'):phase==='lobby'?(p.nextActive?'Ready to play':'Sitting out'):p.active?'In this round':'Waiting for the next round'}{!check?.open&&!p.left&&!p.nextActive&&['playing','voting'].includes(phase)?' · sitting out next':''}</span></div><strong>{p.score}<small>PTS</small></strong></div>)}</div>{!['results','ended'].includes(phase)&&<button className="button secondary full" disabled={busy} onClick={changeReadiness}>{me.nextActive?'Sit out next round':'Play next round'}</button>}</>:
      modal==='scores'?<><p className="leaderboard-note fine">Highest total first. Rounds played includes finished rounds that count towards your score.</p><Scoreboard players={scoreList} me={me.id}/>{v.history.length>0&&<div className="past-rounds"><label htmlFor="past-round">Past round</label><select id="past-round" value={historyRound??v.history[v.history.length-1].round} onChange={e=>setHistoryRound(Number(e.target.value))}>{[...v.history].reverse().map((h)=><option value={h.round} key={h.round}>Round {h.round}{h.review?.status==='discarded'?' · Discarded':''}</option>)}</select><Results results={results||v.history[v.history.length-1]} me={me.id}/></div>}{!v.history.length&&<p className="fine">Scores appear after the first round.</p>}</>:
      modal==='attendance'?attendanceVisible?<div className="attendance-dialog"><p className="attendance-count">{v.readyCount} of {players.filter((p)=>!p.left).length} ready</p>
        {me.isAdmin?check.myAnswer===null?<div className="attendance-buttons">
          <button className="button secondary" disabled={attendanceDisabled} onClick={()=>attend(true)}>I’m playing</button>
          <button className="button secondary" disabled={attendanceDisabled} onClick={()=>attend(false)}>Sit out this round</button>
        </div>:<>
          <button className="button primary full attendance-start" disabled={attendanceDisabled||v.readyCount<MIN_PLAYERS} onClick={openRoundStart}>Start game</button>
          {v.readyCount<MIN_PLAYERS&&<p className="fine">At least two players need to be ready.</p>}
        </>:<>
          {sittingOut&&<p className="fine">The Game Master marked you as sitting out. If you are ready, choose I’m playing.</p>}
          {attendanceChoices}
        </>}
        {me.isAdmin&&(!check.waitingPlayersMarked||missing>0)&&<button className="button secondary full attendance-mark-waiting" disabled={attendanceDisabled||missing===0} onClick={markWaitingReady}>Mark waiting players ready</button>}
        {attendanceRoster}
        {me.isAdmin&&check.myAnswer!==null&&<div className="attendance-footer">
          <button className="text-button" disabled={attendanceDisabled} onClick={()=>attend(check.myAnswer!==true)}>{check.myAnswer?'Sit out this round':'I’m playing'}</button>
        </div>}
        {error&&<p className="form-error" role="alert">{error}</p>}
      </div>:null:
      modal==='roundStart'?<div className="confirmation round-start-choice"><p><b>Round {(roundToStart?.round??v.round)+1}</b> · {v.readyCount} players ready</p>{discardedFinal&&<p className="fine">The discarded round does not count. New roles will be drawn.</p>}{phase==='results'&&missing>0&&<p className="fine">{missing} {missing===1?'player has':'players have'} yet to reply and will sit out if you start now.</p>}<GameTypeSelect value={roundType} onChange={setRoundType} disabled={busy}/>{durationFields}{v.readyCount>=6?<><label htmlFor="round-killer-count">Killers this round</label><select id="round-killer-count" value={chosenRoundKillers} disabled={busy} onChange={e=>{setRoundKillerChoice(Number(e.target.value));setError('');}}>{Array.from({length:maximumRoundKillers},(_,i)=><option key={i+1} value={i+1}>{i+1} {i===0?'Killer':'Killers'}</option>)}</select></>:<p className="fine">{v.readyCount===2?'There may be one Killer, or you could both be Innocent.':'There will be one Killer.'}</p>}<div className="round-start-buttons"><button className="button primary full" disabled={busy||!!startRoundHint} onClick={()=>act(startRoundAction(false))}><Play size={16}/> Start</button><button className="button secondary full" disabled={busy||!!startRoundHint} onClick={()=>act(startRoundAction(true))}><Flag size={16}/> Start as final round</button></div>{startRoundHint&&<p className="form-error" role="status">{startRoundHint}</p>}{error&&<p className="form-error" role="alert">{error}</p>}</div>:
      modal==='finalPlan'?<div className="confirmation"><p>Play another round?</p><p className="fine">The game will stay open. Choose Start next round when everyone is ready.</p>{finalPlanStale&&<p className="form-error" role="alert">The round has changed. Go back and choose again.</p>}{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||finalPlanStale||!me.isAdmin||phase==='ended'} onClick={()=>act({type:'setFinalRound',...finalPlan})}>Keep playing <Play size={16}/></button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      modal==='finishGame'?<div className="confirmation"><p>Finish the game and confirm the final scores?</p><p className="fine">Check the results together first. Finishing is final: you cannot play more rounds or dispute these results afterwards.</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||!finalResults||reviewOpen||!me.isAdmin} onClick={()=>act({type:'finishGame',round:v.round})}><Trophy size={16}/> Confirm finish</button><button className="text-button full" disabled={busy} onClick={closeModal}>Review results</button></div>:
      modal==='openDispute'?<div className="confirmation"><p>Talk through what happened, then vote on whether this round should count.</p><p className="fine">The vote lasts up to two minutes and can happen once per round. A completed task can count even if the person did not notice it.</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||v.paused||phase!=='results'||!!v.dispute} onClick={()=>act({type:'openDispute',round:v.round})}>Open dispute vote <Vote size={16}/></button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      modal==='disputeVote'?<div className="confirmation"><p>You are choosing <b>{disputeChoice==='discard'?'Discard this round':'Keep this round'}</b>.</p><p className="fine">{disputeChoice==='discard'?'Discarding removes this round from the scores. Earlier points stay the same.':'Keeping this round leaves its scores as shown.'} Your vote cannot be changed.</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||!disputeChoice||!reviewOpen||!!v.dispute?.myVote||now+offset>=v.dispute!.deadline} onClick={()=>act({type:'disputeVote',round:v.round,choice:disputeChoice})}>Submit my vote <Check size={16}/></button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      modal==='killerReveal'?<div className="confirmation killer-reveal-dialog"><p>Only you will see {privateKillerCount===2?'the other Killer’s name':'their names'}. You lose <b>{v.secret?.killerReveal?.cost??rates.revealCost} points</b> at the Court results, even if the murder fails.</p>{mayGuessKillers&&<p>At Court, you skip the question about your fellow {privateKillerCount===2?'Killer':'Killers'} and cannot earn points for identifying them.</p>}{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||v.paused||phase!=='playing'||!killer||privateKillerCount<2||revealRound!==v.round||!v.secret?.killerReveal||v.secret.killerReveal.used} onClick={()=>act({type:'revealKillers',round:revealRound})}>{busy?<LoaderCircle className="spin" size={17}/>:<Eye size={16}/>} Reveal for {v.secret?.killerReveal?.cost??rates.revealCost} points</button><button className="button secondary full" disabled={busy} onClick={closeModal}>Keep using the signal</button></div>:
      modal==='changeMission'?<div className="confirmation task-change-dialog"><p>{soloKiller?'Replace your murder task?':<>{v.traitorCount===2?'The other Killer':'Both other Killers'} must accept within <b>{TASK_CHANGE_MS/1000} seconds</b> and before Court opens. If anyone rejects or time runs out, you keep this task for the rest of the round.</>}</p><p className="fine">A new task may be harder. You cannot go back. {soloKiller?'Only change it before you do the task.':'Only ask if nobody has done the task yet.'}</p>{taskChangeError&&<p className="form-error" role="alert">{taskChangeError}</p>}<button className="button primary full" disabled={busy||v.paused||phase!=='playing'||!killer||taskChangesRemaining===0||!taskToChange||taskToChange.round!==v.round||taskToChange.missionId!==v.secret?.mission?.id||!soloKiller&&(missionRequest?.status==='open'||taskToChange.requestRevision!==(v.secret?.missionChangeRevision??0))} onClick={()=>act({type:soloKiller?'changeMission':'requestMissionChange',...taskToChange})}>{busy?<LoaderCircle className="spin" size={17}/>:<RefreshCw size={16}/>} {soloKiller?'Change task':'Request change'}</button><button className="text-button full" disabled={busy} onClick={closeModal}>Keep task</button><button className="text-button full" onClick={hidePrivatePanel}><EyeOff size={15}/> Hide role</button></div>:
      modal==='missionChange'?<TaskChangeDialog clock={requestClock} request={missionRequest} task={v.secret?.mission} remaining={taskChangesRemaining} paused={v.paused} busy={busy} error={taskChangeError} onDecision={accept=>{setModal('missionChange');return act({type:'respondMissionChange',round:v.round,missionId:v.secret!.mission.id,requestId:missionRequest?.id,accept})}} onClose={closeModal} onHide={hidePrivatePanel} onDemoDecision={session?.demo?answerDemoTaskRequest:undefined}/>:
      modal==='adminHandover'?<div className="confirmation admin-handover">
        <p>{departureAction==='sitOut'?'You can stay Game Master while sitting out, or pass control to another player.':'Choose another Game Master before you leave.'}</p>
        {departureAction==='leave'&&<PlayerCode code={session!.passcode} demo={session!.demo} onCopy={copyPlayerCode}/>}
        {adminCandidates.length>0?<>
          <label htmlFor="replacement-admin">New Game Master</label><select id="replacement-admin" value={replacementAdminId} onChange={e=>{setReplacementAdminId(e.target.value);setError('');}}><option value="">Choose a player</option>{adminCandidates.map((p)=><option key={p.id} value={p.id}>{p.name}{!p.nextActive?' (sitting out)':''}</option>)}</select>
          <p className="fine">They will take over the controls. Your player codes and scores stay the same.</p>
          {replacementAdminId&&!replacementAdmin&&<p className="form-error" role="alert">That player is no longer available. Choose another Game Master.</p>}
          {error&&<p className="form-error" role="alert">{error}</p>}
          <button className="button primary full" disabled={busy||!replacementAdmin||!me.isAdmin||phase==='ended'} onClick={()=>act({type:departureAction==='leave'?'leave':'ready',...(departureAction==='sitOut'?{ready:false,...attendanceArgs}:{}),newAdminId:replacementAdminId})}>{busy?<LoaderCircle className="spin" size={17}/>:<Crown size={16}/>} {replacementAdmin?`Make ${replacementAdmin.name} the Game Master and ${departureAction==='leave'?'leave':'sit out'}`:'Choose a player to continue'}</button>
        </>:<p className="fine">No other players are available to take over.</p>}
        {departureAction==='sitOut'?<button className="button secondary full" disabled={busy||!me.isAdmin} onClick={()=>act({type:'ready',ready:false,...attendanceArgs})}>Sit out and stay Game Master</button>:<>
          {['playing','voting'].includes(phase)&&<p className="fine">This round still counts. Missing the vote or murder report still loses points.</p>}
          <button className="button secondary full" disabled={busy||!me.isAdmin} onClick={()=>{setError('');setModal('end');}}>End game instead</button>
        </>}
        <button className="text-button full" disabled={busy} onClick={closeModal}>Cancel</button>
      </div>:
      modal==='leave'?<div className="confirmation exit-code-dialog"><p>Leave the game and sit out future rounds? Your score is kept.</p><PlayerCode code={session!.passcode} demo={session!.demo} onCopy={copyPlayerCode}/>{['playing','voting'].includes(phase)&&<p className="fine">This round still counts. Missing the vote or murder report still loses points.</p>}{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy} onClick={()=>act({type:'leave'})}>Continue</button><button className="button secondary full" disabled={busy} onClick={closeModal}>Cancel</button></div>:
      modal==='finishVoting'?<div className="confirmation"><p>Finish voting now?</p><p className="fine">{v.submittedCount} of {v.activeCount} have submitted. Players who have not answered will get the missed-vote or missed-report penalty.</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||v.paused||phase!=='voting'} onClick={()=>act({type:'finishVoting'})}>{busy?<LoaderCircle className="spin" size={17}/>:<CheckCheck size={16}/>} Finish voting</button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      modal==='roundtable'?<div className="confirmation"><p>End this round early and open Court?</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||v.paused||phase!=='playing'} onClick={()=>act({type:'roundtable'})}>{busy?<LoaderCircle className="spin" size={17}/>:<Vote size={16}/>} Call Court</button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      <div className="confirmation"><p>{modal==='end'?'End the game for everyone? Completed scores are kept. Unfinished rounds are not scored.':<>You are {choice==='no-killer'?'choosing':v.secret?.role==='traitor'?'reporting':'accusing'} <b>{multipleChoices?accusedNames(accusations):choice==='none'?'No murder':choice==='no-killer'?'No killer this round':players.find((p)=>p.id===choice)?.name}</b>. {multipleChoices?'These choices cannot be changed.':'This choice cannot be changed.'}</>}</p>{modal==='ballot'&&modern&&killer&&!independentRound&&<p className="participation-summary">{choice!=='none'&&(soloKiller||performed===true)?'You did the task yourself.':'You did not do the task yourself.'}</p>}{modal==='ballot'&&mayGuessKillers&&<p className="participation-summary">{killerGuesses.length?<>You think <b>{accusedNames(killerGuesses)}</b> {killerGuesses.length===1?'is another Killer':'are other Killers'}.</>:'You made no guesses about the other Killers.'}</p>}{modal==='ballot'&&asksAwareness&&<p className="participation-summary">{targetedAwareness?attackerChoice?.length?<>You think <b>{accusedNames(attackerChoice)}</b> tried to murder you.</>:<>You think <b>nobody</b> tried to murder you.</>:<>You think someone tried to murder you: <b>{suspectedAttempt?'Yes':'No'}</b>.</>}</p>}{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||modal!=='end'&&(v.paused||needsParticipation&&performed===null||asksAwareness&&(targetedAwareness?attackerChoice===null:suspectedAttempt===null))} onClick={()=>act(modal==='end'?{type:'end'}:ballotAction())}>{busy?<LoaderCircle className="spin" size={17}/>:modal==='end'?'End the game':'Submit my answers'}<Check size={16}/></button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>}
    </Modal>}
    {toast&&<div className="toast" role="status"><Check size={16}/>{toast}</div>}
  </div>;
}
