'use client';
import {useEffect,useRef,useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {roleLabel,scoreBreakdown,resultDetails,resultOutcome,personalResult,roundSummary,pointsLabel} from '../lib/game/presentation.mjs';
import {createGamePoller,POLL_REQUEST_TIMEOUT_MS} from '../lib/game/polling.mjs';
import {DAGGER_HANDLE,DAGGER_PATHS,DAGGER_TRANSFORM} from '../lib/dagger.mjs';
import {detachNotifications} from '../lib/notifications/client.mjs';
import {RoundAlerts} from '../components/round-alerts';
import {TaskChangeControls,TaskChangeDialog} from '../components/task-changes';
import {PlayerCode} from '../components/player-code';
import {PlayerCodeInput} from '../components/player-code-input';
import {RecentGames} from '../components/recent-games';
import {RECENT_GAMES_KEY,recentGames,forgetRecentGame,parseGameEntry} from '../lib/game/recent-games.mjs';
import {RoundTask} from '../components/round-task';
import {MostLikelyQuestionCard,MostLikelyResult} from '../components/most-likely';
import {TAB_SESSION_KEY,DEVICE_SESSION_KEY,browserSessionStorage,readPlayerSession,rememberPlayerSession,forgetPlayerSession,rememberedPlayerForGame,samePlayerSession} from '../lib/game/sessions.mjs';
import {ArrowLeft,ArrowRight,Bell,Check,CheckCheck,ChevronDown,Clock,Copy,Crown,Eye,EyeOff,Flag,HelpCircle,Hourglass,KeyRound,Link as LinkIcon,LoaderCircle,LogOut,MoreHorizontal,Pause,Play,QrCode,RefreshCw,Shield,Skull,Sparkles,Swords,Trophy,Users,Vote,X} from 'lucide-react';
import {makeGame,addPlayer,startRound,applyAction,publicView,tick,traitorCountFor,DEFAULT_ROUND_MINUTES,ROUND_RULES_VERSION,AWARENESS_RULES_VERSION,MIN_PLAYERS,MAX_MISSION_CHANGES} from '../lib/game/engine.mjs';
type Any=any;
const STORE=TAB_SESSION_KEY;
const ROUND_HOUR_OPTIONS=Array.from({length:25},(_,i)=>i);
const initials=(name:string)=>name.split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase();
const timeLeft=(end:number|null,now:number)=>{const seconds=Math.max(0,Math.ceil(((end??now)-now)/1000));return `${Math.floor(seconds/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`;};
function moveBallotFocus(event:React.KeyboardEvent<HTMLDivElement>){
  if(!['ArrowDown','ArrowRight','ArrowUp','ArrowLeft','Home','End'].includes(event.key))return;
  const choices=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]:not(:disabled)'));
  const currentChoice=choices.findIndex(button=>button===document.activeElement);
  if(currentChoice<0)return;
  event.preventDefault();
  const next=event.key==='Home'?0:event.key==='End'?choices.length-1:(currentChoice+(['ArrowDown','ArrowRight'].includes(event.key)?1:choices.length-1))%choices.length;
  choices[next].focus();choices[next].click();
}
function Mark(){return <svg className="mark" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><g transform={DAGGER_TRANSFORM}><rect {...DAGGER_HANDLE} fill="currentColor"/>{DAGGER_PATHS.map(({d,...attributes})=><path key={d} d={d} {...attributes}/>)}</g></svg>;}
function Logo(){return <span className="brand"><Mark/><span>KILL IN PLAIN SIGHT</span></span>;}
function Modal({title,close,children,wide=false,conceal}:{title:string;close:()=>void;children:React.ReactNode;wide?:boolean;conceal?:()=>void}){
  const ref=useRef<HTMLDivElement>(null),closeRef=useRef(close);closeRef.current=close;
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement;
    const key=(event:KeyboardEvent)=>{
      if(event.key==='Escape')closeRef.current();
      if(event.key!=='Tab')return;
      const items=Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary,[tabindex]:not([tabindex="-1"])')??[]).filter(item=>item.tabIndex>=0&&item.getClientRects().length>0);
      if(!items.length)return;
      const first=items[0],last=items[items.length-1],outside=!ref.current?.contains(document.activeElement);
      if(outside||event.shiftKey&&document.activeElement===first||!event.shiftKey&&document.activeElement===last){event.preventDefault();(event.shiftKey?last:first).focus();}
    };
    document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);if(previous?.isConnected)previous.focus();};
  },[]);
  useEffect(()=>{ref.current?.querySelector<HTMLElement>('button[aria-label="Close dialog"]')?.focus();},[title]);
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}><div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={`modal ${wide?'wide':''}`}><div className="modal-top"><span className="eyebrow">KILL IN PLAIN SIGHT</span><div className="modal-top-actions">{conceal&&<button className="text-button" onClick={conceal}><EyeOff size={15}/> Hide role</button>}<button className="icon-button" onClick={close} aria-label="Close dialog"><X size={20}/></button></div></div><h2>{title}</h2>{children}</div></div>;
}
function Rules(){return <div className="rules">
  <p className="rules-intro">Keep your role secret. If you’re a Killer, carry out your murder task. If you’re Innocent, work out who the Killers are. Earn points each round.</p>
  <h3>A round in six steps</h3>
  <ol className="rules-steps">
    <li><b>Get everyone in.</b> Create a game and share its link, QR code or game code. You need at least two players. The Game Master starts when everyone is ready.</li>
    <li><b>Check your role.</b> You will be a Killer or an Innocent. Your role can change each round. With three or more players, everyone also gets a fun question about the group.</li>
    <li><b>Play.</b> Killers carry out their secret murder task. If there are other Killers, use the shared signal to find each other and choose a victim together. Innocents watch for suspicious behaviour.</li>
    <li><b>Time for Court.</b> When time is up, Court opens. Discuss who seems suspicious, then submit your answers privately. Innocents choose a suspected Killer. Killers report their murder.</li>
    <li><b>See the results.</b> Everyone’s roles, murders and points are revealed. Find out who got away with it.</li>
    <li><b>Go again.</b> New players can join during the game and start playing next round. Choose whether to join in or sit out. When everyone is ready, the Game Master starts the next round and new roles are drawn. Your points carry over.</li>
  </ol>
  <details className="rules-section"><summary>Roles and two-player games<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p><b>Innocents:</b> try to spot a Killer and notice if someone carries out a murder task on you.</p>
    <p><b>A question for you:</b> Everyone gets the same Most Likely To question each round with three or more players. Choose anyone else playing that round, including a Killer. There are no points or correct answers. Only the top name or names are revealed with the Court results. Individual answers stay private. The question never holds up the round.</p>
    <p><b>Killers:</b> complete your murder task without giving yourself away. Other Killers get the same task and recognition signal, but you won’t be told their names. Only one of you needs to do the task; more can take part.</p>
    <table><thead><tr><th>Players this round</th><th>Killers</th></tr></thead><tbody><tr><td>2</td><td>0 or 1</td></tr><tr><td>3–5</td><td>1</td></tr><tr><td>6–9</td><td>2</td></tr><tr><td>10–30</td><td>3</td></tr></tbody></table>
    <p><b>Just two of you?</b> There may be one Killer, or you could both be Innocent. You won’t find out how many Killers there are until the results. An Innocent can vote for the other player or choose <b>No killer this round</b>. Choosing No killer skips the question about a murder attempt on you.</p>
    <p><b>Changing a task:</b> The Killers share a limit of two changes per round. A solo Killer can change the task directly. With other Killers, one requests a change and every other Killer must accept. This means all three must agree in a three-Killer round. One rejection keeps the current task and stops all further task-change requests that round.</p><p>Only change a task before anyone has completed it. While a request is waiting, wait before attempting a murder. Reject if you have already completed the current task. A replacement may be harder, and you cannot return to an earlier task. Court closes unanswered requests. Task changes and responses stop while the game is paused.</p>
    <p>Roles are picked again each round.</p>
  </div></details>
  <details className="rules-section"><summary>Voting and murder results<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p>A default round lasts 60 minutes, but the round length is decided when the game is created. The Game Master can call Court early.</p>
    <p>Once Court is called, players can submit their votes. There is no time limit until half the players have submitted. Everyone else then has <b>five minutes</b> to vote. Results appear when everyone has submitted, time runs out, or the Game Master finishes voting.</p>
    <h4>Reporting a murder</h4>
    <p>Killers choose the person they targeted, or <b>No murder</b>. With more than one Killer, each also says whether they personally did the task. A solo Killer only needs to name their victim or choose No murder.</p>
    <p>For a murder to succeed:</p>
    <ul><li><b>One Killer:</b> complete the task on an Innocent and report that person.</li><li><b>Two Killers:</b> at least one must complete the task, and <b>both must report the same Innocent</b>. Different reports mean the murder fails.</li><li><b>Three Killers:</b> <b>at least two must report the same Innocent</b>. At least one of the Killers naming that person must have completed the task on them. A different target is shown as a failed attempt.</li></ul>
    <p>With two or three Killers, two matching reports are still needed if a Killer misses the vote. Other targets are shown as failed attempts. A Killer cannot be murdered.</p>
    <h4>What counts as a murder attempt?</h4>
    <p>A Killer must complete the task on their chosen person. Starting the task, or simply naming someone, does not count. Each Killer may complete the task on only one person per round.</p>
    <p>A completed task still counts as an attempt if the murder fails because the Killer reports do not match. It can count even if the person did not notice or remember it. Play honestly and discuss any genuine mistake after the results.</p>
    <h4>What does “caught” mean?</h4>
    <p>The player with the most votes from Innocents is caught. Ties count too. If nobody gets a vote, nobody is caught.</p>
  </div></details>
  <details className="rules-section"><summary>Innocent points<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <table><thead><tr><th>Your vote</th><th>Points</th></tr></thead><tbody><tr><td>Vote for a Killer</td><td>+4</td></tr><tr><td>Vote for another Innocent</td><td>−1</td></tr><tr><td>Correctly choose No killer this round (two players only)</td><td>+2</td></tr><tr><td>Choose No killer when there is a Killer</td><td>−1</td></tr><tr><td>Miss the vote</td><td>−2</td></tr></tbody></table>
    <p>With three or more players, getting the most votes from Innocents costs <b>1 extra point</b>, including ties. This penalty doesn’t apply in two-player rounds. Being murdered doesn’t cost points by itself.</p>
    <h4>Did someone try to murder you?</h4>
    <p>You’ll also answer <b>“Do you think someone tried to murder you this round?”</b></p>
    <table><thead><tr><th>Your answer</th><th>What happened</th><th>Points</th></tr></thead><tbody><tr><td>Yes</td><td>A Killer did the task on you</td><td>+1</td></tr><tr><td>Yes</td><td>Nobody did the task on you</td><td>−1</td></tr><tr><td>No</td><td>A Killer did the task on you</td><td>−1</td></tr><tr><td>No</td><td>Nobody did the task on you</td><td>0</td></tr></tbody></table>
    <p>These points are added to your vote score. A failed murder attempt counts if a Killer reports actually doing the task on you. Simply naming you doesn’t count.</p>
    <p>Choose <b>No killer this round</b> and this question is skipped, with no extra points or penalties. If you miss the vote, you only get the usual −2.</p>
  </div></details>
  <details className="rules-section"><summary>Killer points<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p>If a murder succeeds and you reported that victim, your points depend on whether you did the task yourself.</p>
    <table className="killer-scoring"><thead><tr><th>What happened</th><th>You did the task</th><th>You didn’t</th></tr></thead><tbody><tr><td>No Killer is caught</td><td>+6</td><td>+2</td></tr><tr><td>Another Killer is caught, but you escape</td><td>+4</td><td>0</td></tr><tr><td>You are caught</td><td>+1</td><td>0</td></tr><tr><td>No Innocents submit a vote</td><td>+4</td><td>0</td></tr></tbody></table>
    <p>The first row includes a <b>+2 team bonus</b>. You only get this bonus if no Killer is caught and at least one Innocent submits a vote. A No killer vote counts as a submission too.</p>
    <p>If several Killers do the task on the person who was murdered, each gets the full points for doing it.</p>
    <h4>If you don’t help with a successful murder</h4>
    <p>This includes a failed attempt, reporting a different victim or choosing No murder.</p>
    <table><tbody><tr><td>You escape</td><td>0</td></tr><tr><td>You are caught</td><td>−2</td></tr><tr><td>You miss your report</td><td>−2</td></tr></tbody></table>
    <p>Missing your report costs −2 even if you’re caught; there’s no second penalty for being caught.</p>
    <h4>Targeting another Killer by mistake</h4>
    <table><tbody><tr><td>You do the task on another Killer</td><td>−2 extra</td></tr><tr><td>Another Killer does the task on you</td><td>−1 extra</td></tr></tbody></table>
    <p>These penalties apply when the attacker reports doing the task. Just naming another Killer doesn’t count. Each attacker loses 2 points. The targeted Killer loses 1 point per round, even if several Killers target them. These penalties add to your other points.</p>
  </div></details>
  <details className="rules-section"><summary>Disputing a round<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p>If there is a genuine mistake or disagreement, any player from that round can choose <b>Dispute this round</b> before the next round starts. There is no need for the victim to approve every task.</p>
    <p>Discuss it together, then choose <b>Keep this round</b> or <b>Discard this round</b>. Only players from the disputed round can vote, including Killers and victims. Your choice is private and cannot be changed.</p>
    <p>The vote lasts up to <b>two minutes</b>. Discarding needs more than half of all players from that round, even if some do not vote. Either choice reaching that majority can finish the vote early.</p>
    <p>When everyone has voted or time runs out, a tied vote gives the Game Master one extra point for their submitted choice. That choice must still reach the required majority. In a two-player tie, the Game Master decides. If the Game Master did not play that round or does not vote, there is no extra point. The tie-breaker is fixed when the dispute opens, even if Game Master controls are passed on.</p>
    <p>Without a majority to discard, the round is kept. A discarded round earns no points or penalties. Earlier scores stay the same. The Game Master can then start a fresh round with new roles.</p>
    <p>There is one dispute vote per round. The next round and End game must wait until it finishes. Once the vote is settled, or the next round starts, that result is final.</p>
  </div></details>
  <details className="rules-section"><summary>Joining, sitting out and sharing a device<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p><b>Joining late:</b> wait until the next round to get a role. You can follow the countdown and results while you wait.</p>
    <p><b>Sitting out:</b> choose Sit out next round while the results are showing. You keep your points and can still watch the game.</p>
    <p><b>Leaving:</b> Leave game sits you out and takes you back to the join screen. Use your name and player code to return, then choose Play next round.</p>
    <p><b>Sharing a device:</b> use Switch player, then sign in with your own name and player code. Switching does not sit anyone out.</p>
    <p>Everyone chooses a private four-digit player code when joining or creating a game. Return using your name and that code. Your device remembers your sign-in, with your role hidden when you return. Recent games on the home page help you find games again, including after signing out. Switch player or Leave game shows your code before you continue. You can also find it under My player code in the game menu. Keep your player code private. Use the shared game code or invite to find the game. Share only with people playing.</p>
    <p>Changes to who is playing take effect next round. The number of Killers adjusts automatically. At least two players must be ready before the Game Master can start another round.</p>
  </div></details>
  <details className="rules-section"><summary>Game Master controls and ending the game<ChevronDown size={18} aria-hidden="true"/></summary><div className="rules-section-body">
    <p>The person who creates the game is the first admin. The current Game Master signs in with their own name and player code to access these controls:</p>
    <ul><li><b>Start game / Start next round:</b> choose Start for a normal round, or Start as final round for the last one. Everyone playing gets a new role. There is no time limit between rounds, apart from an open dispute vote.</li><li><b>Call court:</b> end the current round early and open voting.</li><li><b>Finish voting:</b> show results using the votes submitted so far. Players who haven’t submitted get the missed-vote penalty.</li><li><b>Pause / Resume:</b> stop or restart the timers and voting.</li><li><b>End game:</b> finish when the group is ready. Completed scores stay; an unfinished round earns no points.</li></ul>
    <p>When sitting out, the Game Master can keep these controls or pass them to another player. Before leaving, they must choose another Game Master or end the game. There is one Game Master at a time, and player codes stay the same.</p>
    <h4>A final round and a proper finish</h4>
    <p>When the Game Master chooses <b>Start next round</b>, they can choose <b>Start</b> or <b>Start as final round</b>. The same choice appears for <b>Start game</b> in the lobby. Everyone sees when a final round has started.</p>
    <p>After the final round, review the results and settle any dispute. The Game Master then chooses <b>Finish game</b> to confirm the winner and final standings. To continue, choose <b>Keep playing</b> and start another round. If the final round is discarded, choose how to start a new round, or end with the earlier scores.</p>
    <p>The highest total wins. Equal totals share a place. Only players who completed a counted round can win; players with no counted rounds are unranked. Rounds played includes completed rounds where you had a role, even if you missed the vote. Sitting out, joining late and unfinished or discarded rounds do not add to that count.</p>
    <p>Awards recognise the most successful murders personally completed, correct accusations of Killers and murder attempts correctly spotted. Accomplice reports and No killer votes are not correct accusations or completed murders. Only counted rounds contribute. Ties share an award, with no extra points.</p>
    <p>Games and scores expire 7 days after creation and are automatically deleted.</p>
  </div></details>
</div>;}
export default function Home(){
  const [screen,setScreen]=useState<'home'|'entrance'|'game'|'resume'>('home');
  const [view,setView]=useState<Any>(null),[session,setSession]=useState<Any>(null),[modal,setModal]=useState<string|null>(null);
  const [taskToChange,setTaskToChange]=useState<Any>(null),[taskChangeError,setTaskChangeError]=useState('');
  const seenTaskRequest=useRef('');
  const [mostLikelyError,setMostLikelyError]=useState('');
  const [finalPlan,setFinalPlan]=useState<Any>(null),[roundToStart,setRoundToStart]=useState<Any>(null);
  const [disputeChoice,setDisputeChoice]=useState<'keep'|'discard'|null>(null);
  const [departureAction,setDepartureAction]=useState<'sitOut'|'leave'>('sitOut'),[replacementAdminId,setReplacementAdminId]=useState(''),[adminNotice,setAdminNotice]=useState<number|null>(null);
  const [name,setName]=useState(''),[gameName,setGameName]=useState(''),[gameCode,setGameCode]=useState(''),[passcode,setPasscode]=useState(''),[entryMode,setEntryMode]=useState<'choice'|'login'|'join'>('choice');
  const [gameEntry,setGameEntry]=useState(''),[entryAccess,setEntryAccess]=useState<'invite'|'code'>('invite'),[recent,setRecent]=useState<Any[]>([]);
  const [inviteKey,setInviteKey]=useState(''),[entryGameName,setEntryGameName]=useState(''),[entryLoading,setEntryLoading]=useState(false);
  const [roundHours,setRoundHours]=useState(String(DEFAULT_ROUND_MINUTES/60)),[roundMinutes,setRoundMinutes]=useState('0'),[longRoundHours,setLongRoundHours]=useState('25'),[roundNotice,setRoundNotice]=useState<number|null>(null);
  const selectedRoundMinutes=(roundHours==='more'?Number(longRoundHours):Number(roundHours))*60+Number(roundMinutes);
  const resetRoundLength=()=>{setRoundHours(String(DEFAULT_ROUND_MINUTES/60));setRoundMinutes('0');setLongRoundHours('25');};
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[toast,setToast]=useState(''),[connected,setConnected]=useState(true);
  const [now,setNow]=useState(Date.now()),[offset,setOffset]=useState(0),[revealed,setRevealed]=useState(false),[choice,setChoice]=useState(''),[performed,setPerformed]=useState<boolean|null>(null),[suspectedAttempt,setSuspectedAttempt]=useState<boolean|null>(null),[historyRound,setHistoryRound]=useState<number|null>(null);
  const current=useRef<Any>(null),demoGame=useRef<Any>(null),mutation=useRef(0),pending=useRef(false),lastRoleRound=useRef(''),latestView=useRef<Any>(null),polling=useRef<ReturnType<typeof createGamePoller>|null>(null),serverOffset=useRef(0);
  const accept=(v:Any)=>{const received=Date.now();latestView.current=v;serverOffset.current=v.serverTime-received;setNow(received);setOffset(serverOffset.current);setView(v);setConnected(true);polling.current?.updated();};
  const notify=(s:string)=>{setToast(s);setTimeout(()=>setToast(''),3500);};
  const storeSession=(s:Any)=>{if(current.current?.code!==s.code)void detachNotifications(current.current);current.current=s;setSession(s);const saved=rememberPlayerSession(s,browserSessionStorage());setRecent(recentGames(browserSessionStorage().remembered));if(!saved.deviceSaved)notify('This browser cannot remember your sign-in. Save your code from the game menu.');};
  const forgetSession=(options:Any={})=>{void detachNotifications(current.current);forgetPlayerSession(current.current,browserSessionStorage(),options);seenTaskRequest.current='';setTaskToChange(null);setTaskChangeError('');setMostLikelyError('');setAdminNotice(null);setReplacementAdminId('');polling.current?.stop();polling.current=null;latestView.current=null;lastRoleRound.current='';setRoundNotice(null);current.current=null;setSession(null);};
  function entrance(code='',key='',knownName='',options:Any={}){
    const generation=++mutation.current;forgetSession(options);demoGame.current=null;setView(null);setRevealed(false);setChoice('');setPerformed(null);setSuspectedAttempt(null);setPasscode('');setName(options.preferredName||'');setEntryAccess(options.access||(key?'invite':'code'));setGameCode(code);setInviteKey(key);setEntryGameName(knownName);setEntryMode(options.mode||'choice');setModal(null);setError('');setRecent(recentGames(browserSessionStorage().remembered));setScreen('entrance');
    if(knownName){setEntryLoading(false);return;}
    if(!code&&!key){setEntryLoading(false);setError('Enter a game code, open an invite link or scan a QR code.');return;}
    setEntryLoading(true);
    const query=new URLSearchParams({preview:'1',...(key?{invite:key}:{code,access:options.access||'code'})});
    fetch(`/api/game?${query}`,{cache:'no-store'}).then(async res=>{const data:Any=await res.json();if(generation!==mutation.current)return;if(!res.ok){if(res.status===404&&code)setRecent(forgetRecentGame(code,browserSessionStorage().remembered));throw new Error(data.error);}setGameCode(data.code);setEntryGameName(data.name);}).catch(e=>{if(generation===mutation.current)setError(e instanceof Error?e.message:'Could not open the invite. Try again.');}).finally(()=>{if(generation===mutation.current)setEntryLoading(false);});
  }
  useEffect(()=>{
    const query=new URL(location.href).searchParams,key=query.get('invite'),legacy=query.get('game')||query.get('room');
    const saved=readPlayerSession(browserSessionStorage(),{inviteKey:key,code:legacy});
    setRecent(recentGames(browserSessionStorage().remembered));
    if(saved){rememberPlayerSession(saved,browserSessionStorage());setRecent(recentGames(browserSessionStorage().remembered));current.current=saved;setSession(saved);setScreen(key!==null||legacy?'resume':'home');}
    else if(key!==null||legacy){entrance(legacy?.toUpperCase()||'',key||'');}
    const timer=setInterval(()=>setNow(Date.now()),1000);
    const conceal=()=>{setRevealed(false);setModal(previous=>['code','switchPlayer','leave','adminHandover','changeMission','missionChange'].includes(previous||'')?null:previous);};
    const hide=()=>{if(document.hidden)conceal();},restore=(event:PageTransitionEvent)=>{if(event.persisted)conceal();};
    document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',conceal);window.addEventListener('pageshow',restore);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',conceal);window.removeEventListener('pageshow',restore);};
  },[]);
  useEffect(()=>{
    const changed=(event:StorageEvent)=>{
      if(event.key===RECENT_GAMES_KEY){setRecent(recentGames(browserSessionStorage().remembered));return;}
      const s=current.current;if(event.key!==DEVICE_SESSION_KEY||!s?.token)return;
      const next=rememberedPlayerForGame(browserSessionStorage().remembered,s.code);
      if(!samePlayerSession(s,next)){entrance(s.code,s.inviteKey||'',s.gameName||'');return;}
      if(next.token!==s.token){mutation.current++;current.current=next;setSession(next);setRevealed(false);setModal(null);readPlayerSession(browserSessionStorage(),{code:s.code});}
    };
    window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
  },[]);
  useEffect(()=>{
    if(!('serviceWorker' in navigator))return;
    const message=(event:MessageEvent)=>{
      if(event.data?.type==='which-game')event.ports[0]?.postMessage({game:current.current?.code});
      if(event.data?.type==='roundtable-opened'&&event.data.game===current.current?.code)polling.current?.checkNow();
    };
    navigator.serviceWorker.addEventListener('message',message);return()=>navigator.serviceWorker.removeEventListener('message',message);
  },[]);
  useEffect(()=>{setRevealed(false);setChoice('');setPerformed(null);setSuspectedAttempt(null);setMostLikelyError('');setModal(previous=>['ballot','roundtable','finishVoting','changeMission','missionChange','roundStart'].includes(previous||'')?null:previous);},[view?.code,view?.me.id,view?.round,view?.phase]);
  useEffect(()=>{
    if(!view?.me.isAdmin){setAdminNotice(null);setModal(previous=>['adminHandover','roundtable','finishVoting','end','finalPlan','finishGame','roundStart'].includes(previous||'')?null:previous);return;}
    if(modal==='leave'){setDepartureAction('leave');setReplacementAdminId('');setModal('adminHandover');}
    const revision=view.me.adminRevision??0;if(!revision){setAdminNotice(null);return;}
    let acknowledged='';try{acknowledged=sessionStorage.getItem(`${STORE}.admin-notice.${view.code}.${view.me.id}`)||'';}catch{}
    setAdminNotice(acknowledged===String(revision)?null:revision);
  },[view?.code,view?.me.id,view?.me.isAdmin,view?.me.adminRevision]);
  useEffect(()=>{
    if(!view||view.phase!=='playing'||!view.me.active){setRoundNotice(null);return;}
    const key=`${view.code}:${view.round}:${view.me.id}`;
    if(lastRoleRound.current!==key){lastRoleRound.current=key;setRoundNotice(view.round);}
  },[view?.code,view?.round,view?.phase,view?.me.id,view?.me.active]);
  useEffect(()=>{setTaskToChange(null);setModal(previous=>previous==='changeMission'?null:previous);},[view?.secret?.mission?.id]);
  useEffect(()=>{
    if(!revealed){setModal(previous=>['changeMission','missionChange'].includes(previous||'')?null:previous);return;}
    const request=view?.secret?.missionChange;
    if(screen!=='game'||view?.phase!=='playing'||view?.secret?.role!=='traitor'||request?.status!=='open'||modal&&modal!=='changeMission')return;
    const key=`${view.code}:${view.round}:${request.id}`;
    if(seenTaskRequest.current!==key){seenTaskRequest.current=key;setError('');setTaskChangeError('');setModal('missionChange');}
  },[screen,view?.code,view?.round,view?.phase,view?.secret?.role,view?.secret?.missionChange?.id,view?.secret?.missionChange?.status,revealed,modal]);

  useEffect(()=>{setModal(previous=>(previous==='openDispute'&&(view?.phase!=='results'||view?.dispute))||(previous==='disputeVote'&&(view?.dispute?.status!=='open'||view?.dispute?.myVote))||(['end','roundStart'].includes(previous||'')&&view?.dispute?.status==='open')?null:previous);setDisputeChoice(null);},[view?.round,view?.phase,view?.dispute?.status,view?.dispute?.myVote]);
  useEffect(()=>{setModal(previous=>(previous==='finalPlan'&&(view?.phase==='ended'||!view?.me.isAdmin))||(previous==='finishGame'&&(view?.phase!=='results'||view?.finalRound!==view?.round||view?.dispute?.status==='open'||view?.results?.review?.status==='discarded'))?null:previous);},[view?.round,view?.phase,view?.finalRound,view?.me.isAdmin,view?.dispute?.status,view?.results?.review?.status]);
  useEffect(()=>{if(roundNotice===null)return;const id=setTimeout(()=>setRoundNotice(null),15000);return()=>clearTimeout(id);},[roundNotice]);
  useEffect(()=>{
    if(!session||session.demo||!['game','resume'].includes(screen))return;
    const poller=createGamePoller({getState:()=>latestView.current??(screen==='resume'?{phase:'lobby',paused:false}:null),refresh:signal=>load(session,screen==='resume',signal),isVisible:()=>!document.hidden,isBusy:()=>pending.current,now:()=>Date.now()+serverOffset.current});
    polling.current=poller;
    poller.checkNow();
    const visibility=()=>poller.visibilityChanged(),online=()=>poller.checkNow();
    document.addEventListener('visibilitychange',visibility);window.addEventListener('online',online);
    return()=>{poller.stop();if(polling.current===poller)polling.current=null;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('online',online);};
  },[session,screen]);
  useEffect(()=>{if(!session?.demo||screen!=='game')return;const id=setInterval(()=>{tick(demoGame.current);setView(publicView(demoGame.current,'demo-me'));},1000);return()=>clearInterval(id);},[session,screen]);
  async function load(s:Any,resume=false,signal?:AbortSignal){
    if(signal?.aborted)return 'ignored';
    const generation=mutation.current,request=new AbortController(),abort=()=>request.abort();
    const currentRequest=()=>!signal?.aborted&&current.current?.token===s.token&&generation===mutation.current;
    signal?.addEventListener('abort',abort,{once:true});
    const timeout=setTimeout(abort,POLL_REQUEST_TIMEOUT_MS);
    try{
      let res=await fetch(`/api/game?code=${encodeURIComponent(s.code)}`,{headers:{Authorization:`Bearer ${s.token}`},cache:'no-store',signal:request.signal});
      let data:Any=await res.json(),next=s;
      if(!currentRequest())return 'ignored';
      if(res.status===401&&s.passcode){
        setRevealed(false);
        res=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'login',code:s.code,name:s.playerName||'',passcode:s.passcode,invite:s.inviteKey||undefined,access:s.inviteKey?'invite':'code'}),signal:request.signal});
        data=await res.json();if(!currentRequest())return 'ignored';
        if(res.ok){
          if(data.view.code!==s.code||s.playerId&&data.view.me.id!==s.playerId){entrance(s.code,s.inviteKey||'',s.gameName||'',{exactToken:true,preferredName:s.playerName,mode:'login'});setError('Sign in again with your name and player code.');return 'ignored';}
          next={...s,token:data.token,passcode:data.passcode};data=data.view;
        }
      }
      if(!res.ok){
        if([400,401,404,410].includes(res.status)){
          if([404,410].includes(res.status))setRecent(forgetRecentGame(s.code,browserSessionStorage().remembered));
          entrance(s.code,s.inviteKey||'',[404,410].includes(res.status)?'':s.gameName||'',{exactToken:true,preferredName:s.playerName,mode:'login'});setError(data.error);return 'ignored';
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
  function goHome(){mutation.current++;setScreen('home');setRevealed(false);setModal(null);setError('');history.replaceState(null,'',location.pathname);}
  function openRecent(game:Any){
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
    try{const res=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,name,gameName,code:gameCode,passcode,access:entryAccess,...(type==='create'?{roundMinutes:selectedRoundMinutes}:{invite:inviteKey||undefined})})});const data:Any=await res.json();if(generation!==mutation.current)return;if(!res.ok)throw new Error(data.error);storeSession({token:data.token,code:data.view.code,passcode:data.passcode,inviteKey:data.view.inviteKey,gameName:data.view.name,expiresAt:data.view.expiresAt,playerId:data.view.me.id,playerName:data.view.me.name});accept(data.view);setRevealed(false);setScreen('game');setModal(null);setPasscode('');setHistoryRound(null);history.replaceState(null,'',`${location.pathname}?${data.view.inviteKey?'invite':'game'}=${encodeURIComponent(data.view.inviteKey||data.view.code)}`);}
    catch(e){if(generation===mutation.current)setError(e instanceof Error?e.message:'Could not enter the game. Try again.');}finally{setBusy(false);}
  }
  async function act(action:Any){
    if(busy||pending.current)return false;const taskAction=['changeMission','requestMissionChange','respondMissionChange'].includes(action.type),questionAction=action.type==='mostLikelyAnswer',actingSession=current.current;setBusy(true);pending.current=true;mutation.current++;if(questionAction)setMostLikelyError('');else if(taskAction)setTaskChangeError('');else setError('');
    try{if(session?.demo){applyAction(demoGame.current,'demo-me',action);accept(publicView(demoGame.current,'demo-me'));}
      else{const res=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.token}`},body:JSON.stringify({...action,code:session.code})});const data:Any=await res.json();if(!res.ok)throw new Error(data.error);if(questionAction&&current.current?.token!==actingSession?.token)return false;accept(data);}
      if(questionAction){setRevealed(false);return true;}
      if(['requestMissionChange','respondMissionChange'].includes(action.type))return true;
      if(action.type==='setFinalRound'){notify(action.enabled?'The next round is marked as the final round.':'The final-round plan has been cancelled.');}if(action.type==='disputeVote'){notify('Your dispute vote is locked.');}if(action.type==='changeMission'){setTaskToChange(null);notify('Murder task changed.');}if(action.type==='ballot'){setRevealed(false);notify('Your submission is locked.');}if(action.type==='leave'){entrance(session.code,v.inviteKey||'',v.name);notify('You have left the game. Use your player code to return.');return true;}if(action.newAdminId)notify(`${v.players.find((p:Any)=>p.id===action.newAdminId)?.name||'The chosen player'} is now the admin.`);setModal(null);return true;
    }catch(e){if(!questionAction||current.current===actingSession)(questionAction?setMostLikelyError:taskAction?setTaskChangeError:setError)(e instanceof Error?e.message:'Something went wrong. Try again.');return false;}finally{setBusy(false);pending.current=false;if(questionAction||['requestMissionChange','respondMissionChange'].includes(action.type))polling.current?.checkNow();}
  }
  async function copy(text:string,message:string){try{await navigator.clipboard.writeText(text);notify(message);}catch{setError(`Copy this: ${text}`);}}
  async function copyPlayerCode(){try{await navigator.clipboard.writeText(session.passcode);notify('Player code copied.');}catch{notify('Copy did not work. Please note down your player code.');}}
  async function shareInvite(){if(canInvite)await copy(inviteUrl,'Invite link copied.');}
  function demo(){
    mutation.current++;forgetSession({keepRemembered:true});const g:Any=makeGame('DEMO24','Saturday game',{id:'demo-me',name:'You'});
    ['Alice','Ben','Charlie','Isla','Jamie','Grace','Noah'].forEach((n,i)=>addPlayer(g,{id:`demo-${i}`,name:n}));startRound(g,Date.now(),n=>n-1);
    demoGame.current=g;setSession({demo:true,code:g.code,passcode:'DEMO'});accept(publicView(g,'demo-me'));setScreen('game');setModal(null);setError('');
  }
  function answerDemoTaskRequest(acceptChange:boolean){
    const g=demoGame.current,request=g?.missionChangeRequest;if(!request||request.status!=='open')return;
    try{
      for(const id of request.voters)if(g.missionChangeRequest.status==='open'&&!Object.hasOwn(g.missionChangeRequest.votes,id))applyAction(g,id,{type:'respondMissionChange',round:g.round,missionId:g.mission.id,requestId:request.id,accept:acceptChange});
      accept(publicView(g,'demo-me'));setTaskChangeError('');
    }catch(e){setTaskChangeError(e instanceof Error?e.message:'Could not answer this request.');}
  }
  function advanceDemo(){
    const g=demoGame.current;if(g.pausedAt!==null){notify('Resume the demo before moving on.');return;}
    if(g.phase==='playing'){g.deadline=Date.now()-1;tick(g);}
    else if(g.phase==='voting'){
      const reported=g.active.find((id:string)=>g.roles[id]==='traitor'&&g.ballots[id]?.targetId&&g.roles[g.ballots[id].targetId]==='faithful');
      const victim=reported?g.ballots[reported].targetId:g.active.find((id:string)=>g.roles[id]==='faithful'),suspect=g.active.find((id:string)=>g.roles[id]==='traitor');
      for(const id of g.active)if(g.phase==='voting'&&!g.ballots[id]){const killer=g.roles[id]==='traitor',target=killer?victim:suspect;applyAction(g,id,{type:'ballot',target,...(killer?{performed:g.traitorCount===1||!g.active.some((other:string)=>g.roles[other]==='traitor'&&g.ballots[other]?.targetId===victim&&g.ballots[other].performed===true)}:{suspectedAttempt:id===victim})});}
    }else if(g.phase==='results'){openRoundStart();return;}else{demo();return;}
    accept(publicView(g,'demo-me'));setError('');
  }
  const v=view,me=v?.me,phase=v?.phase,players=v?.players||[],gameNow=v?.paused?v.pausedAt:now+offset;
  const inviteUrl=v&&typeof window!=='undefined'?`${window.location.origin}/?${v.inviteKey?'invite':'game'}=${encodeURIComponent(v.inviteKey||v.code)}`:'';
  const canInvite=!!inviteUrl&&!session?.demo&&phase!=='ended';
  const roundChoices=players.filter((p:Any)=>p.active&&p.id!==me?.id);
  const adminCandidates=players.filter((p:Any)=>p.id!==me?.id&&!p.left),replacementAdmin=adminCandidates.find((p:Any)=>p.id===replacementAdminId);
  const openDeparture=(action:'sitOut'|'leave')=>{if(busy)return;setRevealed(false);setError('');setDepartureAction(action);setReplacementAdminId('');setModal(me.isAdmin?'adminHandover':'leave');};
  const openSwitchPlayer=()=>{if(busy||pending.current)return;setRevealed(false);setError('');setModal('switchPlayer');};
  const changeReadiness=()=>{if(busy)return;if(me.nextActive&&me.isAdmin)openDeparture('sitOut');else void act({type:'ready',ready:!me.nextActive});};
  const dismissAdminNotice=()=>{try{sessionStorage.setItem(`${STORE}.admin-notice.${v.code}.${me.id}`,String(adminNotice));}catch{}setAdminNotice(null);};
  const clock=phase==='playing'?timeLeft(v.deadline,gameNow):phase==='voting'&&v.voteDeadline?timeLeft(v.voteDeadline,gameNow):null;
  const modern=(v?.roundRulesVersion??1)>=2,penaltyRules=(v?.roundRulesVersion??1)>=3,awarenessRules=(v?.roundRulesVersion??1)>=AWARENESS_RULES_VERSION,killer=v?.secret?.role==='traitor';
  const twoPlayer=v?.roundMode==='two-player',soloKiller=killer&&(twoPlayer||v?.traitorCount===1);
  const taskChangesRemaining=killer?(v?.secret?.missionChangesRemaining??MAX_MISSION_CHANGES):0;
  const missionRequest=v?.secret?.missionChange??null;
  const hidePrivateTask=()=>{setRevealed(false);setModal(null);setError('');setTaskChangeError('');};
  const showPrivate=()=>{setRevealed(true);polling.current?.checkNow();};
  const needsParticipation=modern&&killer&&!soloKiller&&v?.traitorCount>1&&!!choice&&choice!=='none';
  const needsAwareness=awarenessRules&&v?.secret?.role==='faithful';
  const asksAwareness=needsAwareness&&choice!=='no-killer';
  const chooseVictim=(id:string)=>{if(id!==choice){setChoice(id);setPerformed(null);setSuspectedAttempt(null);}};
  const ballotHint=v?.paused?'Voting is paused. Wait for the Game Master to resume.':!choice
    ?killer?'Choose a person or No murder to continue.':twoPlayer?'Choose the other player or No killer this round to continue.':'Choose the player you suspect to continue.'
    :needsParticipation&&performed===null?'Answer whether you personally completed the task to continue.'
    :asksAwareness&&suspectedAttempt===null?'Answer whether someone tried to murder you to continue.':null;
  const needsBallotAnswer=!!choice&&(needsParticipation&&performed===null||asksAwareness&&suspectedAttempt===null);
  const ballotAction=()=>({type:'ballot',target:choice==='none'||choice==='no-killer'?null:choice,...(modern&&killer?{performed:choice==='none'?false:soloKiller?true:performed}:{}),...(asksAwareness?{suspectedAttempt}:{})});
  const reviewOpen=phase==='results'&&v?.dispute?.status==='open';
  const myResult=v?.results?.players.find((p:Any)=>p.id===me?.id);
  const results=historyRound!==null?v?.history.find((h:Any)=>h.round===historyRound):v?.results;
  const scoreList=v?.standings??[...players].sort((a:Any,b:Any)=>b.score-a.score||a.name.localeCompare(b.name));
  const isFinalRound=!!v?.finalRound&&v.finalRound===v.round;
  const discardedFinal=isFinalRound&&v?.results?.review?.status==='discarded';
  const finalResults=phase==='results'&&isFinalRound&&!discardedFinal;
  const cancelFinal=()=>{setError('');setFinalPlan({round:v.round,expectedFinalRound:v.finalRound??null,enabled:false});setModal('finalPlan');};
  const openRoundStart=()=>{if(busy||pending.current)return;setError('');setRoundToStart({type:phase==='lobby'?'start':'nextRound',round:v.round,expectedFinalRound:v.finalRound??null});setModal('roundStart');};
  const startRoundHint=!me?.isAdmin?'Only the Game Master can start a round.':reviewOpen?'Wait for the dispute vote to finish.':v?.paused?'Resume the game before starting a round.':v?.readyCount<MIN_PLAYERS?'At least two players need to be ready.':!roundToStart||roundToStart.round!==v?.round||roundToStart.expectedFinalRound!==(v?.finalRound??null)?'The round has changed. Close this window and try again.':null;
  const resultsWaitText=reviewOpen?'A dispute vote is open. The finish and next round will wait.':finalResults?me?.isAdmin?'Review the results, then finish the game when everyone is ready.':'Waiting for the Game Master to finish the game.':me?.isAdmin?'Start the next round when everyone is ready.':'Waiting for the Game Master to start the next round.';
  const finalPlanStale=!finalPlan||finalPlan.round!==v?.round||finalPlan.expectedFinalRound!==(v?.finalRound??null);
  const closeModal=()=>{if(!busy){setModal(null);setTaskToChange(null);setError('');}};
  const openRules=()=>{setError('');setModal('rules');};
  return <div className={`site-shell ${screen==='game'&&phase==='playing'&&me?.active&&revealed?'private-role-open':''}`}>
    <header className="site-header"><button className="logo-button" onClick={goHome} aria-label="Kill in Plain Sight home"><Logo/></button><div className="header-actions">{screen==='game'?<><button aria-label="Switch player" className="switch-button" onClick={openSwitchPlayer}><LogOut size={14}/><span>Switch player</span></button><button className="icon-button menu-trigger" onClick={()=>setModal('menu')} aria-label="Game menu"><MoreHorizontal size={23}/></button></>:<button aria-label="How to play" className="help-button" onClick={openRules}><HelpCircle size={17}/><span>How to play</span></button>}</div></header>
    {screen==='resume'&&<main className="entry-wrap"><section className="panel resume-panel" aria-live="polite"><LoaderCircle size={25} className={connected?'spin':''}/><h1>Returning to your game</h1><p>{connected?'Checking your saved sign-in.':'Could not connect. Your saved sign-in has been kept.'}</p>{!connected&&<button className="button secondary" onClick={()=>polling.current?.checkNow()}>Try again</button>}</section></main>}
    {screen==='home'&&<main className="landing"><section className="hero"><div className="hero-copy"><h1>Kill in<br/>{' '}<em>Plain Sight</em></h1><RecentGames games={recent.filter(game=>game.expiresAt>now)} busy={busy} onOpen={openRecent}/><p className="hero-description"><strong>Kill or be killed.</strong><span>A small favour could hide a secret murder. A social deduction game of everyday actions and suspicious intentions, where Killers carry out secret tasks and Innocents try to spot them. Play with friends and family at a get-together, over an evening or across a weekend.</span></p><div className="hero-buttons"><button className="button primary" onClick={()=>{setName('');setGameName('');setPasscode('');resetRoundLength();setError('');setModal('create');}}>Create a game <ArrowRight size={17}/></button><button className="button secondary" onClick={()=>{setGameEntry('');setError('');setModal('joinGame');}}>Join a game</button></div>{session&&!session.demo&&!recent.some(game=>game.code===session.code)&&<button className="text-button return-link" onClick={()=>openRecent({code:session.code,playerName:session.playerName||'',gameName:session.gameName})}>Return to your game</button>}<button className="demo-link" onClick={demo}><Play size={12}/> Try demo</button><div className="hero-facts"><span><Users size={15}/> 2–30 players</span></div></div></section></main>}
    {screen==='entrance'&&<main className="entrance-main"><button className="text-button back-link" onClick={goHome}><ArrowLeft size={15}/> Back</button><section className="panel entrance-panel"><h1>{entryGameName||'Game invite'}</h1>{entryLoading?<p role="status"><LoaderCircle className="spin" size={17}/> Opening invite…</p>:entryGameName?<><p>{entryMode==='login'?'Enter your name and private player code.':entryMode==='join'?'Enter your name to join.':'Join this game or return with your name and player code.'}</p><form onSubmit={e=>{e.preventDefault();if(entryMode==='choice')setEntryMode('join');else enter(entryMode);}}>
      {entryMode==='choice'?<div className="entry-options"><button type="button" className="button join-highlight full" onClick={()=>{setEntryMode('join');setPasscode('');setError('');}}><Users size={16}/> Join as a new player</button><button type="button" className="button secondary full" onClick={()=>{setEntryMode('login');setPasscode('');setError('');}}><KeyRound size={16}/> Return to my player</button></div>:<><label htmlFor="player-entry">Your name</label><input id="player-entry" name="username" value={name} onChange={e=>setName(e.target.value)} placeholder="Alex" autoComplete={entryMode==='login'?'username':'given-name'} maxLength={24} required/><PlayerCodeInput key={entryMode} id="entry-player-code" value={passcode} onChange={setPasscode} choosing={entryMode==='join'}/>{error&&<p role="alert" className="form-error">{error}</p>}<button type="submit" disabled={busy} className={`button ${entryMode==='join'?'join-highlight':'primary'} full`}>{busy?<LoaderCircle className="spin" size={17}/>:entryMode==='login'?'Return to my game':'Join the game'}</button><button className="text-button full" type="button" onClick={()=>{setEntryMode('choice');setPasscode('');setError('');}}>Choose another option</button></>}
      {entryMode==='choice'&&error&&<p className="form-error" role="alert">{error}</p>}</form><p className="fine">{entryMode==='join'?'Choose a code you will remember. Your role starts with the next round.':'Use the game code or invite, then your name and player code to return.'}</p></>:error&&<p className="form-error" role="alert">{error}</p>}<p className="fine retention-note">Games and scores expire 7 days after creation and are automatically deleted.</p></section></main>}
    {screen==='game'&&v&&<main className="game-main">
      {session?.demo&&<div className="demo-banner"><span><Sparkles size={15}/><b>DEMO</b></span>{phase!=='results'&&<button onClick={advanceDemo}>{phase==='playing'?'Call court':phase==='voting'?'Fill remaining submissions':'Restart demo'} <ArrowRight size={14}/></button>}</div>}
      {!connected&&!session?.demo&&<div className="alert" role="status">Reconnecting. The information below may be out of date.</div>}
      <div className="game-heading"><div><span className={`eyebrow ${phase==='lobby'||phase==='ended'?'':'game-name'}`}>{phase==='lobby'?'LOBBY':phase==='ended'?'GAME ENDED':v.name}</span><h1 className={phase==='lobby'||phase==='ended'?'':'round-heading'}>{phase==='lobby'||phase==='ended'?v.name:`Round ${v.round}`}</h1></div><div className="player-identity"><span className="avatar">{initials(me.name)}</span><span>{me.name}<small>{me.isAdmin&&<span className="game-master-badge">GAME MASTER</span>}{me.score} POINTS</small></span></div></div>
      {adminNotice!==null&&me.isAdmin&&phase!=='ended'&&<div className="round-notice" role="status"><Crown size={18}/><b>You are now the admin.</b><button className="icon-button" aria-label="Dismiss Game Master notice" onClick={dismissAdminNotice}><X size={16}/></button></div>}
      {roundNotice!==null&&phase==='playing'&&me.active&&<div className="round-notice" role="status"><Sparkles size={18}/><b>Round {roundNotice} · Check your role</b><button className="icon-button" aria-label="Dismiss new round notice" onClick={()=>setRoundNotice(null)}><X size={16}/></button></div>}
      {v.paused&&<div className="pause-banner"><Pause size={17}/><div><b>Game paused</b><span>Waiting for the Game Master to resume.</span></div></div>}
      {error&&<div className="alert" role="alert">{error}<button className="icon-button" onClick={()=>setError('')} aria-label="Dismiss error"><X size={15}/></button></div>}
      <>
      {canInvite&&phase!=='lobby'&&<section className="game-invite-actions" aria-label="Invite players"><button className="button secondary" onClick={()=>setModal('invite')}><QrCode size={16}/> Show QR code</button><button className="button secondary" onClick={shareInvite}><LinkIcon size={14}/> Share link</button></section>}
      {me.isAdmin&&phase!=='ended'&&<><section className="admin-toolbar" aria-label="Game Master controls"><span className="admin-toolbar-label"><Crown size={14}/> Game Master</span><div className={`admin-toolbar-actions ${['playing','voting'].includes(phase)||v.paused?'three-actions':'two-actions'}`}>
        {phase==='lobby'?<button className="button primary" disabled={busy||v.readyCount<MIN_PLAYERS||v.paused} onClick={openRoundStart}><Play size={14}/> Start game</button>:<>
          {phase==='results'&&(finalResults?<button className="button primary" disabled={busy||v.paused||reviewOpen} onClick={()=>{setError('');setModal('finishGame');}}><Trophy size={14}/> Finish game</button>:<button className="button primary" disabled={busy||v.readyCount<MIN_PLAYERS||v.paused||reviewOpen} onClick={openRoundStart}><Play size={14}/> Start next round</button>)}
          {phase==='playing'&&<button className="button secondary" disabled={busy||v.paused} onClick={()=>setModal('roundtable')}><Vote size={14}/> Call court</button>}
          {phase==='voting'&&<button className="button secondary" disabled={busy||v.paused} onClick={()=>setModal('finishVoting')}><CheckCheck size={14}/> Finish voting</button>}
          {(phase!=='results'||v.paused)&&<button className="button secondary" disabled={busy} onClick={()=>act({type:v.paused?'resume':'pause'})}>{v.paused?<Play size={14}/>:<Pause size={14}/>} {v.paused?'Resume':'Pause'}</button>}
        </>}
        {finalResults?<button className="button secondary" disabled={busy||reviewOpen} onClick={openRoundStart}>Keep playing</button>:<button className="button secondary end-game" disabled={busy||reviewOpen} onClick={()=>setModal('end')}>End game</button>}
      </div></section>{reviewOpen&&<p className="admin-dispute-note">Wait for the dispute vote to finish before starting another round or ending the game.</p>}</>}
      {v.finalRound&&phase!=='ended'&&<div className="final-round-banner" role="status"><Flag size={17}/><div><b>{isFinalRound?'Final round':`Round ${v.finalRound} will be the final round`}</b><span>{discardedFinal?'This round was discarded. Start another round with new roles, or end the game with the earlier scores.':isFinalRound?phase==='results'?'Review the results before the Game Master confirms the finish.':'One last round. Every point counts.':phase==='lobby'?'The game will finish after its first round.':phase==='results'?'The next round will be the last. The Game Master starts it when everyone is ready.':'Finish this round as usual. The next round will be the last.'}</span></div>{me.isAdmin&&!finalResults&&<button className="text-button" disabled={busy||reviewOpen} onClick={cancelFinal}>{isFinalRound?'Keep playing':'Cancel plan'}</button>}</div>}
      {phase==='lobby'&&<section className="panel lobby-panel"><div className="round-icon"><Users size={29}/></div><h2>Waiting for players</h2><p>{me.isAdmin?'Share the invite link or QR code. Start when everyone has joined.':'Share the invite link or QR code with people playing.'}</p><div className="lobby-invite-actions"><button className="button secondary" disabled={!canInvite} onClick={()=>setModal('invite')}><QrCode size={16}/> Show QR code</button><button className="button secondary" disabled={!canInvite} onClick={shareInvite}><LinkIcon size={14}/> Share link</button></div><div className="lobby-players">{players.map((p:Any)=><span key={p.id} className={p.nextActive?'':'sitting-out'}><span className="avatar">{initials(p.name)}</span>{p.name}</span>)}</div><p className="ready-summary"><b>{v.readyCount} ready</b>{v.readyCount>=MIN_PLAYERS?(v.readyCount===2?' · two-player rules: 0 or 1 Killer':` · ${v.nextTraitorCount} killer${v.nextTraitorCount===1?'':'s'} in the next round`):' · at least 2 needed'}</p>{!me.isAdmin&&<span className="waiting-pill"><span className="live-dot"/> Waiting for the Game Master</span>}{!me.nextActive&&<button className="text-button" disabled={busy} onClick={()=>act({type:'ready',ready:true})}>I’m ready to play</button>}</section>}
      {(v.roundRulesVersion??1)<ROUND_RULES_VERSION&&['playing','voting'].includes(phase)&&<p className="fine legacy-rules">This round uses the previous rules. Updated rules start next round.</p>}
      {twoPlayer&&['playing','voting'].includes(phase)&&<p className="fine round-mode-note">Two-player round · 0 or 1 Killer</p>}{['playing','voting'].includes(phase)&&<section className="clock-panel"><div><span className="eyebrow">{phase==='playing'?'COURT IN':v.voteDeadline?'VOTING CLOSES IN':'WAITING FOR SUBMISSIONS'}</span>{clock?<strong className={v.paused?'paused-clock':''}>{clock}</strong>:<strong className="submission-clock">{v.submittedCount}<span> / {v.activeCount}</span></strong>}</div>{phase==='voting'&&<p>{v.voteDeadline?'Voting ends when everyone submits or the timer expires.':`The timer starts at ${Math.ceil(v.activeCount/2)} submission${Math.ceil(v.activeCount/2)===1?'':'s'}.`}</p>}{phase==='voting'&&<div className="vote-progress"><div className="progress-track"><span style={{width:`${v.submittedCount/v.activeCount*100}%`}}/></div><span>{v.submittedCount} of {v.activeCount} submitted</span></div>}</section>}
      {!me.active&&['playing','voting'].includes(phase)?<section className="panel waiting-panel"><div className="round-icon"><Hourglass size={28}/></div><h2>{isFinalRound?'Watching the final round':me.nextActive?'Joining next round':'Sitting out'}</h2><p>{phase==='playing'?'Waiting for this round to finish.':'Waiting for the current round’s votes.'}</p><p className="fine">{isFinalRound?'You can follow the results. If the group keeps playing, you can join the next round.':me.nextActive?'You will get your role when the Game Master starts the next round.':'Your score is saved.'}</p>{!me.nextActive&&<button className="button secondary" disabled={busy} onClick={()=>act({type:'ready',ready:true})}>Play next round</button>}</section>:
      phase==='playing'&&<section className={`role-card${revealed&&killer?' killer-role-card':''}`}>
        <div className="private-heading"><span className="eyebrow"><KeyRound size={12}/> PRIVATE ROLE</span><div className="role-heading-actions"><span>ROUND {v.round}</span>{revealed&&<button className="text-button role-hide-inline" onClick={()=>setRevealed(false)}><EyeOff size={15}/> Hide role</button>}</div></div>
        {!revealed?<div className="sealed-role"><div className="seal"><Mark/></div><h2>Your role</h2><p>Keep your screen private.</p><button className="button primary" onClick={showPrivate}><Eye size={16}/> Show role</button></div>:<>
          <div className="role-reveal">{killer?<Swords size={28}/>:<Shield size={28}/>}<h2 className={killer?'killer-text':''}>{killer?'Killer':'Innocent'}</h2>{killer&&<p>{v.secret.otherTraitors?`${v.secret.otherTraitors} other killer${v.secret.otherTraitors===1?'':'s'}`:'You are the only killer.'}</p>}</div>
          {killer?<>
            <div className="secret-details">
              {v.secret.signal&&<section className="recognition-block"><span className="eyebrow">RECOGNITION SIGNAL</span>{v.secret.signal.reply?<><p className="signal-question">“{v.secret.signal.prompt}”</p><p>Reply:</p><blockquote>“{v.secret.signal.reply}”</blockquote><p className="fine">All Killers have this question and reply.</p></>:<><p className="signal-instruction">{v.secret.signal.prompt}</p><p className="fine">Use this signal to find the other Killers.</p></>}</section>}
              <section className="murder-task-block"><span className="eyebrow">MURDER TASK</span><h3>{v.secret.mission.title}</h3><p className="murder-task-instruction">{v.secret.mission.instruction}</p>
                <div className="mission-note killer-team-note"><p className="matching-report-rule">Choose one victim per round and keep them secret until results. {soloKiller?'Complete the task, then report your victim at Court.':<><b>{v.traitorCount===2?'Both Killers':'At least two of the three Killers'} must report that victim at Court</b>, including at least one who completed the task.</>}</p></div>
              </section>
            </div>
            <TaskChangeControls solo={soloKiller} remaining={taskChangesRemaining} request={missionRequest} disabled={busy||v.paused} onRequest={()=>{setError('');setTaskChangeError('');setTaskToChange({round:v.round,missionId:v.secret.mission.id,requestRevision:v.secret.missionChangeRevision??0});setModal('changeMission');polling.current?.checkNow();}} onReview={()=>{setError('');setTaskChangeError('');setModal('missionChange');polling.current?.checkNow();}}/>
          </>:<>
            <div className="innocent-note"><span className="eyebrow">AT COURT</span>
              {twoPlayer?<><p>Is there a Killer, or are you both Innocent? Be ready for an attempt on your life.</p><p>Vote for the other player or choose <b>No killer this round</b>.</p></>:<p>Watch for suspicious behaviour, then vote for the player you suspect is a Killer.</p>}
              {awarenessRules&&<p>{twoPlayer?'If you accuse the other player, you’ll also answer':'You’ll also answer'} whether you think someone tried to murder you.</p>}
              <p className="fine">You can still vote if you’ve been murdered.</p>
            </div>
          </>}
          {v.secret.mostLikely&&<MostLikelyQuestionCard key={`${v.code}:${me.id}:${v.round}:${v.secret.mostLikely.question.id}`} data={v.secret.mostLikely} players={roundChoices} busy={busy} paused={v.paused} error={mostLikelyError} onClearError={()=>setMostLikelyError('')} onAnswer={target=>act({type:'mostLikelyAnswer',round:v.round,questionId:v.secret.mostLikely.question.id,target})}/>}
          {killer?<>
            <details className="role-rules"><summary>Scoring and rules<ChevronDown size={18} aria-hidden="true"/></summary><div className="role-rules-body">
              {!soloKiller&&<p>{v.traitorCount===2?'Both Killers must report the same victim for a murder to count.':'At least two of the three Killers must report the same victim for a murder to count.'} At least one Killer reporting that victim must have completed the task on them.{modern?' Each Killer must say whether they personally completed the task.':''}</p>}
              {modern?<><p>Carry out a successful murder: <b>+4</b> if you escape, or <b>+1</b> if you’re caught. Simply reporting the same victim earns <b>0</b>.</p><p>There’s a <b>+2 team bonus</b> for everyone who reports the successful murder if no Killer is caught and at least one Innocent votes.</p><p>Without a successful murder, you earn <b>0</b> if you escape or lose <b>2 points</b> if caught. Missing your report loses <b>2 points</b>.</p></>:<p>This round uses previous scoring rules. See How to play for the current rules.</p>}
              {penaltyRules&&v.traitorCount>1&&<p>Completing the task on another killer costs you <b>2 extra points</b>. A killer targeted this way loses <b>1 extra point</b>, once per round.</p>}
              <p>The Killers share two task changes per round before Court. {soloKiller?'You can change the task directly.':'Every Killer must accept, including all three in a three-Killer round.'} Only change it before anyone has completed it. You cannot return to an earlier task. {!soloKiller&&'A rejection stops all further requests that round.'}</p>
              <button className="text-button" onClick={openRules}>Full rules and scoring <ArrowRight size={14}/></button>
            </div></details>
          </>:<>
            <details className="role-rules"><summary>Scoring and rules<ChevronDown size={18} aria-hidden="true"/></summary><div className="role-rules-body">
              <p>A correct vote earns <b>4 points</b>. A wrong vote loses <b>1 point</b>. Missing the vote loses <b>{modern?'2 points':'1 point'}</b>.</p>
              {twoPlayer?<p>Correctly choose <b>No killer this round</b> to earn <b>2 points</b>. Choosing it skips the murder-attempt question.</p>:<p>Receiving the most accusations costs <b>1 extra point</b>, including ties.</p>}
              {awarenessRules&&<p>Spotting an attempt on your life earns <b>1 extra point</b>; get it wrong and lose <b>1 point</b>. Saying No when nobody tries earns <b>0</b>.</p>}
              <button className="text-button" onClick={openRules}>Full rules and scoring <ArrowRight size={14}/></button>
            </div></details>
          </>}
          <button className="text-button full hide-secret role-hide-action" onClick={()=>setRevealed(false)}><EyeOff size={16}/> Hide role</button>
        </>}
      </section>}
      {phase==='voting'&&me.active&&<section className="panel ballot-panel"><div className="private-heading"><span className="eyebrow"><KeyRound size={12}/> PRIVATE BALLOT</span></div>{!revealed?<div className="sealed-ballot"><div className="round-icon">{v.myBallot?<CheckCheck size={28}/>:<Vote size={28}/>}</div><h2>{v.myBallot?'Submitted':'Court'}</h2><p>{v.myBallot?'Waiting for votes.':'Keep your screen private.'}</p><button className="button primary" onClick={showPrivate}><Eye size={16}/>{v.myBallot?'View my submission':'Open my ballot'}</button></div>:<><div className="ballot-intro"><span className="eyebrow">YOU ARE {killer?'A':'AN'} {roleLabel(v.secret.role).toUpperCase()}</span><h2>{killer?modern&&!soloKiller?'Who did the killers murder?':'Who did you murder?':twoPlayer?'Is there a Killer?':'Who do you suspect?'}</h2><p>{killer?modern&&soloKiller?'Choose the person you completed the task on, or No murder.':'Choose a victim or No murder. A majority must report the same Innocent.':twoPlayer?'Choose the other player if you suspect them, or No killer this round.':'Choose the player you suspect.'}</p></div>{v.myBallot?<div className="locked-detail"><CheckCheck size={24}/><p>{v.myBallot.targetId?<>You {v.myBallot.kind==='report'?'reported':'accused'} <b>{players.find((p:Any)=>p.id===v.myBallot.targetId)?.name}</b>.</>:v.myBallot.kind==='accusation'?<>You chose <b>No killer this round</b>.</>:<>You reported <b>No murder</b>.</>}</p>{modern&&killer&&<p className="participation-summary">{v.myBallot.performed?'You personally completed the task.':'You did not personally complete the task.'}</p>}{needsAwareness&&typeof v.myBallot.suspectedAttempt==='boolean'&&<p className="participation-summary">You think someone tried to murder you: <b>{v.myBallot.suspectedAttempt?'Yes':'No'}</b>.</p>}<span className="fine">Your choice is final.</span></div>:<><div className="ballot-list" role="radiogroup" onKeyDown={moveBallotFocus} aria-label={killer?'Choose your murder report':twoPlayer?'Choose your vote':'Choose your accusation'}>{roundChoices.map((p:Any)=><button className={`ballot ${choice===p.id?'selected':''}`} role="radio" tabIndex={choice===p.id||!choice&&p.id===roundChoices[0]?.id?0:-1} aria-checked={choice===p.id} key={p.id} disabled={busy||v.paused} onClick={()=>chooseVictim(p.id)}><span className="avatar">{initials(p.name)}</span><b>{p.name}</b><span className="radio-dot">{choice===p.id&&<Check size={12}/>}</span></button>)}{twoPlayer&&!killer&&<button className={`ballot no-murder ${choice==='no-killer'?'selected':''}`} role="radio" tabIndex={choice==='no-killer'?0:-1} aria-checked={choice==='no-killer'} disabled={busy||v.paused} onClick={()=>chooseVictim('no-killer')}><span className="avatar"><Shield size={16}/></span><b>No killer this round</b><span className="radio-dot">{choice==='no-killer'&&<Check size={12}/>}</span></button>}{v.secret.role==='traitor'&&<button className={`ballot no-murder ${choice==='none'?'selected':''}`} role="radio" tabIndex={choice==='none'?0:-1} aria-checked={choice==='none'} disabled={busy||v.paused} onClick={()=>chooseVictim('none')}><span className="avatar"><X size={16}/></span><b>No murder</b><span className="radio-dot">{choice==='none'&&<Check size={12}/>}</span></button>}</div>{needsBallotAnswer&&<p className="ballot-next-step" role="status">Now answer the question below.</p>}{needsParticipation&&<fieldset className="participation-step" disabled={busy||v.paused}><legend>Did you personally complete the murder task on {players.find((p:Any)=>p.id===choice)?.name}?</legend><div className="participation-options">{[true,false].map(value=><label className={`participation-option ${performed===value?'selected':''}`} key={String(value)}><input type="radio" name="performed-task" checked={performed===value} onChange={()=>setPerformed(value)}/><span>{value?'Yes, I did.':'No, I didn’t.'}</span></label>)}</div></fieldset>}{asksAwareness&&!!choice&&<fieldset className="participation-step awareness-step" disabled={busy||v.paused}><legend>Do you think someone tried to murder you this round?</legend><div className="participation-options">{[true,false].map(value=><label className={`participation-option ${suspectedAttempt===value?'selected':''}`} key={String(value)}><input type="radio" name="suspected-attempt" checked={suspectedAttempt===value} onChange={()=>setSuspectedAttempt(value)}/><span>{value?'Yes':'No'}</span></label>)}</div><p className="fine">Spot an attempt on your life: +1. Get it wrong: −1. Correctly answer No: 0.</p></fieldset>}<p id="ballot-guidance" className="ballot-guidance" role="status">{busy?'Submitting…':ballotHint||'Ready to submit. You’ll review your choice next.'}</p><button className="button primary full" aria-describedby="ballot-guidance" disabled={!!ballotHint||busy} onClick={()=>setModal('ballot')}>Lock my {killer?'report':twoPlayer?'vote':'accusation'} <KeyRound size={16}/></button><p className="fine centred">Your submission cannot be changed.</p></>}<button className="text-button full hide-secret" onClick={()=>setRevealed(false)}><EyeOff size={15}/> Hide my ballot</button></>}</section>}
      {phase==='voting'&&<section className="submission-panel" aria-label="Voting submissions"><div className="submission-heading"><h2>Submissions</h2><span>{v.submittedCount} of {v.activeCount}</span></div><ul>{players.filter((p:Any)=>p.active).map((p:Any)=><li key={p.id}><span className="avatar">{initials(p.name)}</span><b>{p.name}{p.id===me.id&&<small> YOU</small>}</b><span className={`submission-status ${p.submitted?'sent':''}`}>{p.submitted?<CheckCheck size={14}/>:<Clock size={14}/>} {p.submitted?'Submitted':'Not yet'}</span></li>)}</ul></section>}
      {phase==='results'&&<><section className="reveal-intro"><h2>{isFinalRound?'Final round results':'Round results'}</h2>{me.isAdmin?<p className="round-results-wait">{resultsWaitText}</p>:<div className="results-waiting" role="status"><Hourglass size={19} aria-hidden="true"/><span>{resultsWaitText}</span></div>}</section><DisputePanel view={v} now={now+offset} busy={busy} open={()=>{setError('');setModal('openDispute');}} vote={(choice:'keep'|'discard')=>{setError('');setDisputeChoice(choice);setModal('disputeVote');}}/>{v.results.review?.status!=='discarded'&&<section className="reveal-story"><RoundStory results={v.results}/></section>}<RoundTask results={v.results}/><MostLikelyResult result={v.results.mostLikely}/>{myResult?<section className="my-result"><div><span className="eyebrow">YOUR SCORE</span><p>{personalResult(myResult,v.results)}</p></div><strong className={myResult.delta<0?'negative':'positive'}>{myResult.delta>0?'+':''}{myResult.delta}<small>{myResult.score} TOTAL</small></strong></section>:<section className="waiting-result"><Hourglass size={18}/><p>You did not play this round.</p></section>}<Results results={v.results} me={me.id} showMurderSummary={false}/>{!finalResults&&<section className="next-round"><div><b>{me.nextActive?'Playing next round':'Sitting out next round'}</b><span>{v.readyCount} ready · {v.readyCount===2?'two-player rules next round':v.readyCount<MIN_PLAYERS?'at least 2 players needed':`${v.nextTraitorCount} killer${v.nextTraitorCount===1?'':'s'} next round`}</span></div><button className="button secondary" disabled={busy} onClick={changeReadiness}>{me.nextActive?'Sit out next round':'Play next round'}</button></section>}</>}
      {phase==='ended'&&<section className="ended-panel finish-panel"><GameFinish summary={v.finishSummary} me={me.id}/><div className="finish-actions"><button className="button primary full" onClick={()=>{setName(me.name);setGameName('');setPasscode('');resetRoundLength();setModal('create');}}>Create another game <ArrowRight size={16}/></button></div></section>}
      </>
      <div className="game-bottom"><button className="text-button" onClick={()=>setModal('players')}><Users size={14}/>{players.length} player{players.length===1?'':'s'}</button><button className="text-button" onClick={()=>{setHistoryRound(null);setModal('scores');}}><Trophy size={14}/> Scores</button>{phase!=='ended'&&<button className="text-button" onClick={()=>setModal('notifications')}><Bell size={14}/> Round alerts</button>}<span className="connection"><span className={`live-dot ${!connected&&!session?.demo?'offline':''}`}/>{session?.demo?'DEMO':connected?'CONNECTED':'RECONNECTING'}</span></div>
    </main>}
    {screen!=='game'&&<footer><span>KILL IN PLAIN SIGHT</span></footer>}
    {modal&&<Modal title={modal==='create'?'Create game':modal==='joinGame'?'Join a game':modal==='rules'?'How to play':modal==='menu'?'Game menu':modal==='invite'?'Invite players':modal==='notifications'?'Round alerts':modal==='code'?'Player code':modal==='switchPlayer'?'Save your player code':modal==='players'?'Players':modal==='scores'?'Scores':modal==='changeMission'?(soloKiller?'Change murder task?':'Request task change?'):modal==='missionChange'?(missionRequest?.status==='accepted'?'Task changed':missionRequest?.status==='rejected'?'Task kept':missionRequest?.canRespond?'Change murder task?':missionRequest?.total===2?'Waiting for the other Killer':'Waiting for other Killers'):modal==='end'?'End game?':modal==='finishGame'?'Finish game?':modal==='finalPlan'?'Keep playing?':modal==='roundStart'?(roundToStart?.type==='start'?'Start game?':'Start next round?'):modal==='roundtable'?'Call court?':modal==='finishVoting'?'Finish voting?':modal==='adminHandover'?'Choose another Game Master?':modal==='leave'?'Leave game?':modal==='openDispute'?`Dispute round ${v.round}?`:modal==='disputeVote'?'Confirm dispute vote':'Confirm choice'} close={closeModal} wide={modal==='rules'} conceal={['changeMission','missionChange'].includes(modal)?hidePrivateTask:undefined}>
      {modal==='rules'?<Rules/>:modal==='joinGame'?<form onSubmit={e=>{e.preventDefault();findGame();}}><p className="modal-description">Enter the shared game code or paste an invite link.</p><label htmlFor="find-game">Game code or invite link</label><input id="find-game" value={gameEntry} onChange={e=>setGameEntry(e.target.value)} placeholder="ABC234" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={2048} required/>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" type="submit" disabled={busy}>Find game</button></form>:modal==='create'?<form onSubmit={e=>{e.preventDefault();enter('create');}}><p className="modal-description">You will be the Game Master and can play too.</p><label htmlFor="create-name">Your name</label><input id="create-name" value={name} onChange={e=>setName(e.target.value)} placeholder="Alex" maxLength={24} required autoComplete="given-name"/><label htmlFor="create-game">Game name</label><input id="create-game" value={gameName} onChange={e=>setGameName(e.target.value)} placeholder="Saturday game" maxLength={40} required/><PlayerCodeInput id="create-player-code" value={passcode} onChange={setPasscode} choosing/><fieldset className="round-duration"><legend>Round length</legend><div className="round-duration-row"><div><label htmlFor="create-round-hours">Hours</label><select id="create-round-hours" value={roundHours} onChange={e=>{const hours=e.target.value;setRoundHours(hours);if(hours==='0'&&roundMinutes==='0')setRoundMinutes('30');}}>{ROUND_HOUR_OPTIONS.map(hours=><option key={hours} value={String(hours)}>{hours}</option>)}<option value="more">More…</option></select></div><div><label htmlFor="create-round-minutes">Minutes</label><select id="create-round-minutes" value={roundMinutes} onChange={e=>setRoundMinutes(e.target.value)}><option value="0" disabled={roundHours==='0'}>0</option><option value="30">30</option></select></div></div>{roundHours==='more'&&<><label htmlFor="create-round-more-hours">Number of hours</label><input id="create-round-more-hours" type="number" min={25} step={1} value={longRoundHours} onChange={e=>setLongRoundHours(e.target.value)} required inputMode="numeric"/></>}</fieldset>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" type="submit" disabled={busy}>{busy?<LoaderCircle className="spin" size={17}/>:<>Create the game <ArrowRight size={17}/></>}</button><p className="fine centred">2–30 players · killer numbers adjust automatically</p><p className="fine retention-note">Games and scores expire 7 days after creation and are automatically deleted.</p></form>:
      modal==='menu'?<div className="menu-list"><button onClick={()=>setModal('code')}><KeyRound size={18}/> My player code <ArrowRight size={15}/></button><button onClick={()=>setModal('invite')}><LinkIcon size={18}/> Invite someone <ArrowRight size={15}/></button><button onClick={()=>setModal('players')}><Users size={18}/> Players <ArrowRight size={15}/></button><button onClick={()=>{setHistoryRound(null);setModal('scores');}}><Trophy size={18}/> Scores & past rounds <ArrowRight size={15}/></button>{phase!=='ended'&&<button onClick={()=>setModal('notifications')}><Bell size={18}/> Round alerts <ArrowRight size={15}/></button>}<button onClick={()=>setModal('rules')}><HelpCircle size={18}/> How to play <ArrowRight size={15}/></button><button onClick={openSwitchPlayer}><LogOut size={18}/> Switch player <ArrowRight size={15}/></button>{phase!=='ended'&&<button onClick={()=>openDeparture('leave')}><LogOut size={18}/> Leave game <ArrowRight size={15}/></button>}</div>:
      modal==='notifications'?<RoundAlerts session={session}/>:
      modal==='invite'?<div className="code-dialog"><p>{canInvite?`Scan to join ${v.name}, share the link or use the game code.`:session?.demo?'Joining is available in a real game.':'This game has ended.'}</p>{canInvite&&<div className="invite-qr"><QRCodeSVG value={inviteUrl} size={224} level="M" marginSize={4} bgColor="#ffffff" fgColor="#111111" role="img" aria-label={`QR code to join ${v.name}`} title={`Join ${v.name}`}/></div>}<button className="button primary full" disabled={!canInvite} onClick={shareInvite}><LinkIcon size={16}/> Share link</button>{canInvite&&<div className="shared-game-code"><span>GAME CODE</span><strong>{v.code}</strong><button className="button secondary full" onClick={()=>copy(v.code,'Game code copied.')}>Copy game code</button></div>}<p className="fine">Share only with people playing. Keep your player code private.</p></div>:
      modal==='code'?<div className="code-dialog"><p>This returns you to <b>{me.name}</b> in <b>{v.name}</b>. Keep this code private.</p><PlayerCode code={session.passcode} demo={session.demo} onCopy={copyPlayerCode}/>{me.isAdmin&&<p className="fine">Your code also unlocks the Game Master controls.</p>}<button className="button secondary full" onClick={closeModal}><EyeOff size={15}/> Hide my code</button></div>:
      modal==='switchPlayer'?<div className="confirmation exit-code-dialog"><p>Save your code to return as <b>{me.name}</b> in <b>{v.name}</b>. Switching players keeps your place in the game.</p><PlayerCode code={session.passcode} demo={session.demo} onCopy={copyPlayerCode}/><button className="button primary full" disabled={busy} onClick={()=>entrance(session.code,v.inviteKey||'',v.name)}>Continue</button><button className="button secondary full" disabled={busy} onClick={closeModal}>Cancel</button></div>:
      modal==='players'?<><p className="modal-description">{phase==='lobby'?'Ready players join when the Game Master starts.':'Changes apply to the next round.'}</p><div className="roster">{players.map((p:Any)=><div key={p.id}><span className="avatar">{initials(p.name)}</span><div><b>{p.name}{p.id===me.id&&<small> YOU</small>}{p.isAdmin&&<small> GAME MASTER</small>}</b><span>{p.left?'Left the game':phase==='lobby'?(p.nextActive?'Ready to play':'Sitting out'):p.active?'In this round':'Waiting for the next round'}{!p.left&&!p.nextActive&&phase!=='lobby'?' · sitting out next':''}</span></div><strong>{p.score}<small>PTS</small></strong></div>)}</div>{phase!=='ended'&&<button className="button secondary full" disabled={busy} onClick={changeReadiness}>{me.nextActive?'Sit out next round':'Play next round'}</button>}</>:
      modal==='scores'?<><p className="leaderboard-note fine">Ranked by total points. Only completed, counted rounds appear in rounds played.</p><Scoreboard players={scoreList} me={me.id}/>{v.history.length>0&&<div className="past-rounds"><label htmlFor="past-round">Past round</label><select id="past-round" value={historyRound??v.history[v.history.length-1].round} onChange={e=>setHistoryRound(Number(e.target.value))}>{[...v.history].reverse().map((h:Any)=><option value={h.round} key={h.round}>Round {h.round}{h.review?.status==='discarded'?' · Discarded':''}</option>)}</select><Results results={results||v.history[v.history.length-1]} me={me.id}/></div>}{!v.history.length&&<p className="fine">Points appear after the first reveal.</p>}</>:
      modal==='roundStart'?<div className="confirmation round-start-choice"><p>Choose how to start <b>Round {(roundToStart?.round??v.round)+1}</b>.</p>{discardedFinal&&<p className="fine">The discarded round stays out of the score. Everyone playing gets a new role.</p>}<div className="round-start-buttons"><button className="button primary full" disabled={busy||!!startRoundHint} onClick={()=>act({...roundToStart,asFinal:false})}><Play size={16}/> Start</button><button className="button secondary full" disabled={busy||!!startRoundHint} onClick={()=>act({...roundToStart,asFinal:true})}><Flag size={16}/> Start as final round</button></div>{startRoundHint&&<p className="form-error" role="status">{startRoundHint}</p>}{error&&<p className="form-error" role="alert">{error}</p>}</div>:
      modal==='finalPlan'?<div className="confirmation"><p>Carry on for as long as the group wants?</p><p className="fine">This removes the final-round designation. It does not start another round or change any points.</p>{finalPlanStale&&<p className="form-error" role="alert">The round has changed. Go back and choose again.</p>}{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||finalPlanStale||!me.isAdmin||phase==='ended'} onClick={()=>act({type:'setFinalRound',...finalPlan})}>Keep playing <Play size={16}/></button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      modal==='finishGame'?<div className="confirmation"><p>Finish the game and confirm the final scores?</p><p className="fine">Check that everyone is happy with the results. Once confirmed, this game cannot continue and no more disputes can be opened.</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||!finalResults||reviewOpen||!me.isAdmin} onClick={()=>act({type:'finishGame',round:v.round})}><Trophy size={16}/> Confirm finish</button><button className="text-button full" disabled={busy} onClick={closeModal}>Review results</button></div>:
      modal==='openDispute'?<div className="confirmation"><p>Talk through what happened, then let the players from this round decide whether its scores should count.</p><p className="fine">The vote lasts up to two minutes. It can only be opened once per round. A task can still count if the person did not notice or remember it.</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||v.paused||phase!=='results'||!!v.dispute} onClick={()=>act({type:'openDispute',round:v.round})}>Open dispute vote <Vote size={16}/></button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      modal==='disputeVote'?<div className="confirmation"><p>You are choosing <b>{disputeChoice==='discard'?'Discard this round':'Keep this round'}</b>.</p><p className="fine">{disputeChoice==='discard'?'If the round is discarded, all its points and penalties are removed. Earlier scores stay the same.':'If the round is kept, its results and points stay as shown.'} Your vote cannot be changed.</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||!disputeChoice||!reviewOpen||!!v.dispute?.myVote||now+offset>=v.dispute.deadline} onClick={()=>act({type:'disputeVote',round:v.round,choice:disputeChoice})}>Lock my vote <Check size={16}/></button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      modal==='changeMission'?<div className="confirmation task-change-dialog"><p>{soloKiller?'Replace your murder task?':'Request a different shared murder task?'}</p>{!soloKiller&&<p>{v.traitorCount===2?'The other Killer must accept.':'Both other Killers must accept.'} A rejection keeps the current task and stops further requests this round.</p>}<p className="fine">A new task may be harder, and you cannot go back. Only change it before {soloKiller?'you have':'any Killer has'} completed the current task on anyone.</p>{taskChangeError&&<p className="form-error" role="alert">{taskChangeError}</p>}<button className="button primary full" disabled={busy||v.paused||phase!=='playing'||!killer||taskChangesRemaining===0||!taskToChange||taskToChange.round!==v.round||taskToChange.missionId!==v.secret?.mission?.id||!soloKiller&&(missionRequest?.status==='open'||taskToChange.requestRevision!==(v.secret?.missionChangeRevision??0))} onClick={()=>act({type:soloKiller?'changeMission':'requestMissionChange',...taskToChange})}>{busy?<LoaderCircle className="spin" size={17}/>:<RefreshCw size={16}/>} {soloKiller?'Change task':'Request change'}</button><button className="text-button full" disabled={busy} onClick={closeModal}>Keep task</button><button className="text-button full" onClick={hidePrivateTask}><EyeOff size={15}/> Hide role</button></div>:
      modal==='missionChange'?<TaskChangeDialog request={missionRequest} task={v.secret?.mission} remaining={taskChangesRemaining} paused={v.paused} busy={busy} error={taskChangeError} onDecision={accept=>act({type:'respondMissionChange',round:v.round,missionId:v.secret.mission.id,requestId:missionRequest?.id,accept})} onClose={closeModal} onHide={hidePrivateTask} onDemoDecision={session?.demo?answerDemoTaskRequest:undefined}/>:
      modal==='adminHandover'?<div className="confirmation admin-handover">
        <p>{departureAction==='sitOut'?'You can stay Game Master while sitting out, or pass control to another player.':'Choose another Game Master before you leave.'}</p>
        {departureAction==='leave'&&<PlayerCode code={session.passcode} demo={session.demo} onCopy={copyPlayerCode}/>}
        {adminCandidates.length>0?<>
          <label htmlFor="replacement-admin">New Game Master</label><select id="replacement-admin" value={replacementAdminId} onChange={e=>{setReplacementAdminId(e.target.value);setError('');}}><option value="">Choose a player</option>{adminCandidates.map((p:Any)=><option key={p.id} value={p.id}>{p.name}{!p.nextActive?' (sitting out)':''}</option>)}</select>
          <p className="fine">The new Game Master gets the controls and you give them up. Your player codes and scores stay the same.</p>
          {replacementAdminId&&!replacementAdmin&&<p className="form-error" role="alert">That player is no longer available. Choose another admin.</p>}
          {error&&<p className="form-error" role="alert">{error}</p>}
          <button className="button primary full" disabled={busy||!replacementAdmin||!me.isAdmin||phase==='ended'} onClick={()=>act({type:departureAction==='leave'?'leave':'ready',...(departureAction==='sitOut'?{ready:false}:{}),newAdminId:replacementAdminId})}>{busy?<LoaderCircle className="spin" size={17}/>:<Crown size={16}/>} {replacementAdmin?`Make ${replacementAdmin.name} the Game Master and ${departureAction==='leave'?'leave':'sit out'}`:'Choose a player to continue'}</button>
        </>:<p className="fine">No other players are available to take over.</p>}
        {departureAction==='sitOut'?<button className="button secondary full" disabled={busy||!me.isAdmin} onClick={()=>act({type:'ready',ready:false})}>Sit out and stay Game Master</button>:<>
          {['playing','voting'].includes(phase)&&<p className="fine">This round will still be scored, including any missed-ballot penalty.</p>}
          <button className="button secondary full" disabled={busy||!me.isAdmin} onClick={()=>{setError('');setModal('end');}}>End game instead</button>
        </>}
        <button className="text-button full" disabled={busy} onClick={closeModal}>Cancel</button>
      </div>:
      modal==='leave'?<div className="confirmation exit-code-dialog"><p>Leave the game and sit out future rounds? Your score is kept.</p><PlayerCode code={session.passcode} demo={session.demo} onCopy={copyPlayerCode}/>{['playing','voting'].includes(phase)&&<p className="fine">This round will still be scored, including any missed-ballot penalty.</p>}{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy} onClick={()=>act({type:'leave'})}>Continue</button><button className="button secondary full" disabled={busy} onClick={closeModal}>Cancel</button></div>:
      modal==='finishVoting'?<div className="confirmation"><p>Finish voting now?</p><p className="fine">{v.submittedCount} of {v.activeCount} have submitted. Players who haven’t submitted will receive the missed-vote or missed-report penalty.</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||v.paused||phase!=='voting'} onClick={()=>act({type:'finishVoting'})}>{busy?<LoaderCircle className="spin" size={17}/>:<CheckCheck size={16}/>} Finish voting</button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      modal==='roundtable'?<div className="confirmation"><p>Call Court and open voting for everyone?</p>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||v.paused||phase!=='playing'} onClick={()=>act({type:'roundtable'})}>{busy?<LoaderCircle className="spin" size={17}/>:<Vote size={16}/>} Call court</button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>:
      <div className="confirmation"><p>{modal==='end'?'End the game for everyone? Completed scores are kept. Unfinished rounds are not scored.':<>You’re {choice==='no-killer'?'choosing':v.secret?.role==='traitor'?'reporting':'accusing'} <b>{choice==='none'?'No murder':choice==='no-killer'?'No killer this round':players.find((p:Any)=>p.id===choice)?.name}</b>. This choice cannot be changed.</>}</p>{modal==='ballot'&&modern&&killer&&<p className="participation-summary">{choice!=='none'&&(soloKiller||performed===true)?'You personally completed the task.':'You did not personally complete the task.'}</p>}{modal==='ballot'&&asksAwareness&&<p className="participation-summary">You think someone tried to murder you: <b>{suspectedAttempt?'Yes':'No'}</b>.</p>}{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary full" disabled={busy||modal!=='end'&&(v.paused||needsParticipation&&performed===null||asksAwareness&&suspectedAttempt===null)} onClick={()=>act(modal==='end'?{type:'end'}:ballotAction())}>{busy?<LoaderCircle className="spin" size={17}/>:modal==='end'?'End the game':'Lock my submission'}<Check size={16}/></button><button className="text-button full" disabled={busy} onClick={closeModal}>Go back</button></div>}
    </Modal>}
    {toast&&<div className="toast" role="status"><Check size={16}/>{toast}</div>}
  </div>;
}
function Scoreboard({players,me}:{players:Any[];me:string}){return <div className="leaderboard">{players.map(p=><div key={p.id}><span className="rank" aria-label={p.rank?`Place ${p.rank}`:'Not ranked'}>{p.rank===1?<Crown size={16}/>:p.rank??'·'}</span><span className="avatar">{initials(p.name)}</span><div className="leaderboard-identity"><b>{p.name}{p.id===me&&<small> YOU</small>}</b><span>{p.roundsPlayed??0} {(p.roundsPlayed??0)===1?'round':'rounds'} played</span></div><strong>{p.score}<small>POINTS</small></strong></div>)}</div>;}
function GameFinish({summary,me}:{summary:Any;me:string}){
  if(!summary)return null;
  const winners=summary.winners,awards=summary.awards.filter((award:Any)=>award.value>0);
  return <>
    <section className="winner-panel" aria-label="Game winner"><Trophy size={34} aria-hidden="true"/><span className="eyebrow">{winners.length>1?'JOINT WINNERS':winners.length?'WINNER':'GAME ENDED'}</span>
      {winners.length?<><h2>{winners.map((p:Any)=><span key={p.id}>{p.name}{p.id===me&&<small> YOU</small>}</span>)}</h2><p className="winning-score">{winners[0].score} {Math.abs(winners[0].score)===1?'point':'points'}</p><p>{summary.completedRounds} {summary.completedRounds===1?'round':'rounds'} completed.</p></>:<><h2>No rounds completed</h2><p>There are no counted rounds to name a winner.</p></>}
    </section>
    <section className="final-standings" aria-labelledby="final-standings-title"><h2 id="final-standings-title">Final standings</h2><Scoreboard players={summary.standings} me={me}/><p className="fine">Ranked by total points. {summary.hasDiscardedRounds?'Discarded rounds do not count towards rounds played or awards.':'Only completed rounds count towards rounds played.'} Players with no counted rounds are unranked.</p></section>
    {awards.length>0&&<section className="game-awards" aria-labelledby="game-awards-title"><div className="awards-heading"><h2 id="game-awards-title">Awards</h2><p className="fine">A little recognition. No extra points.</p></div>{awards.map((award:Any)=><div className="award-card" key={award.id}><span className="eyebrow">{award.title}</span><div className="award-result"><div>{award.winners.map((p:Any)=><b key={p.id}>{p.name}{p.id===me&&<small> YOU</small>}</b>)}</div><strong>{award.value}</strong></div>{award.winners.length>1&&<span className="fine">Shared award</span>}</div>)}</section>}
  </>;
}
function ReviewNotice({results}:{results:Any}){
  const review=results?.review;if(!review)return null;
  return <div className="review-notice" role="status"><b>{review.status==='discarded'?'Round discarded by group vote':'Round kept'}</b><p>{review.status==='discarded'?'All points and penalties from this round have been removed. Earlier scores are unchanged.':'The results and points from this round stand.'}</p><span className="fine">{review.keepVotes} keep · {review.discardVotes} discard · {review.submittedCount} of {review.totalEligible} voted.{review.adminTieBreak?' The Game Master tie-break decided the vote.':review.resolution==='timeout'?' No majority to discard was reached before time ran out.':''}</span></div>;
}
function DisputePanel({view,now,busy,open,vote}:{view:Any;now:number;busy:boolean;open:()=>void;vote:(choice:'keep'|'discard')=>void}){
  const d=view.dispute,review=view.results.review;
  if(review)return <ReviewNotice results={view.results}/>;
  if(!d)return view.results.players.some((p:Any)=>p.id===view.me.id)?<div className="dispute-entry"><span>Something went wrong this round?</span><button className="text-button" disabled={busy||view.paused} onClick={open}>Dispute this round <Vote size={15}/></button></div>:null;
  if(d.status!=='open')return null;
  const expired=now>=d.deadline;
  return <section className="dispute-panel" aria-labelledby="dispute-heading">
    <div className="dispute-heading"><div><span className="eyebrow">ROUND {d.round} · DISPUTE VOTE</span><h2 id="dispute-heading">Should this round count?</h2></div><span className="dispute-clock" aria-label={`${timeLeft(d.deadline,now)} remaining`}>{timeLeft(d.deadline,now)}</span></div>
    <p>Talk it through, then decide together. Discarding needs <b>{d.majority} of {d.totalEligible}</b> players from this round.</p>
    <p className="fine">{d.tieBreakAdminName?`${d.tieBreakAdminName} has one extra point only when the vote closes in a tie. `:''}Without a majority to discard, the round is kept.</p>
    {d.eligible?d.myVote?<div className="dispute-locked" role="status"><CheckCheck size={18}/><span>Your vote: <b>{d.myVote==='keep'?'Keep this round':'Discard this round'}</b>. Waiting for the decision.</span></div>:<div className="dispute-actions"><button className="button primary" disabled={busy||expired} onClick={()=>vote('keep')}>Keep this round</button><button className="button secondary" disabled={busy||expired} onClick={()=>vote('discard')}>Discard this round</button></div>:<p className="dispute-locked">Only players from this round can vote. You can join the next round.</p>}
    <p className="dispute-progress" role="status">{expired?'Closing the vote…':`${d.submittedCount} of ${d.totalEligible} voted. Choices stay private.`}</p>
  </section>;
}
function MurderedBadge(){return <span className="murdered-badge"><Mark/> Murdered</span>;}
function RoundStory({results}:{results:Any}){
  if(results.review?.status==='discarded')return null;
  const story=roundSummary(results);
  return <div className="round-story">
    <h3>{story.headline}</h3>
    <p>{story.body}</p>
    {story.notes.map((note:string,i:number)=><p className="story-note" key={i}>{note}</p>)}
    <p className="story-court">{story.court}</p>
  </div>;
}
function Results({results,me,showMurderSummary=true}:{results:Any;me:string;showMurderSummary?:boolean}){
  if(!results)return null;
  return <section className="results-list" aria-label={`Round ${results.round} results`}>
    <div className="results-list-heading"><span className="eyebrow">ROUND {results.round} · RESULTS</span><span>{results.submittedCount} / {results.totalActive} submitted</span></div>
    {(results.rulesVersion??1)<ROUND_RULES_VERSION&&<p className="fine legacy-rules">Scored using the previous rules.</p>}
    {showMurderSummary&&<><ReviewNotice results={results}/><RoundStory results={results}/><RoundTask results={results}/><MostLikelyResult result={results.mostLikely}/></>}
    <p className="results-help">Tap a player to see their vote and points breakdown.</p>
    {[...results.players].sort((a:Any,b:Any)=>(a.role==='traitor'?0:1)-(b.role==='traitor'?0:1)||b.delta-a.delta).map((p:Any)=><details key={`${results.round}:${p.id}`} className={`result-row ${p.id===me?'your-result':''}`} open={p.id===me}>
      <summary className="result-person">
        <span className="avatar">{initials(p.name)}</span>
        <span className="result-identity"><span className="result-name"><b>{p.name}{p.id===me&&<small> YOU</small>}</b>{p.murdered&&results.review?.status!=='discarded'&&<MurderedBadge/>}</span><span className={`result-role ${roleLabel(p.role).toLowerCase()}`}>{p.role==='traitor'?<Swords size={12}/>:<Shield size={12}/>} {roleLabel(p.role)}</span></span>
        <span className="result-points"><strong className={p.delta<0?'negative':p.delta>0?'positive':''}>{pointsLabel(p.delta)}<span className="sr-only"> points this round</span></strong><span>{p.score} total</span></span>
        <ChevronDown size={17} className="result-chevron" aria-hidden="true"/>
      </summary>
      <div className="result-expanded">
        <p className="result-outcome">{resultOutcome(p,results,me)}</p>
        <ul className="score-breakdown" aria-label={`Points breakdown for ${p.name}`}>{scoreBreakdown(p,results,me).map((line:Any,i:number)=><li key={i}><span>{line.text}.</span><strong>{pointsLabel(line.points)}</strong></li>)}</ul>
        <div className="result-detail">{resultDetails(p,results,me).map((detail:string,i:number)=><span key={i}>{detail}</span>)}</div>
      </div>
    </details>)}
  </section>;
}
