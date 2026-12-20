import {CheckCheck,ChevronDown,Crown,Shield,Trophy,Vote} from 'lucide-react';
import {roleLabel,scoreBreakdown,resultDetails,resultOutcome,roundSummary,pointsLabel,playerOutcomeBadges,killerVerdict} from '../lib/game/presentation.mjs';
import {VICTIM_SPOTTED_SCORING_VERSION} from '../lib/game/independent-murders.mjs';
import {ROUND_RULES_VERSION} from '../lib/game/engine.mjs';
import type {GameView,Standing,Finish,RoundResult} from '../lib/game/contracts';
import {initials,timeLeft} from '../lib/game/display';
import {Mark} from './mark';
import {MostLikelyResult} from './most-likely';
import {RoundTask} from './round-task';

export function Scoreboard({players,me}:{players:Standing[];me:string}){return <div className="leaderboard">{players.map(p=><div key={p.id}><span className="rank" aria-label={p.rank?`Place ${p.rank}`:'Not ranked'}>{p.rank===1?<Crown size={16}/>:p.rank??'·'}</span><span className="avatar">{initials(p.name)}</span><div className="leaderboard-identity"><b>{p.name}{p.id===me&&<small> YOU</small>}</b><span>{p.roundsPlayed??0} {(p.roundsPlayed??0)===1?'round':'rounds'} played</span></div><strong>{p.score}<small>POINTS</small></strong></div>)}</div>;}
export function GameFinish({summary,me}:{summary:Finish|null;me:string}){
  if(!summary)return null;
  const winners=summary.winners,awards=summary.awards.filter((award)=>award.value>0);
  return <>
    <section className="winner-panel" aria-label="Game winner"><Trophy size={34} aria-hidden="true"/><span className="eyebrow">{winners.length>1?'JOINT WINNERS':winners.length?'WINNER':'GAME ENDED'}</span>
      {winners.length?<><h2>{winners.map((p)=><span key={p.id}>{p.name}{p.id===me&&<small> YOU</small>}</span>)}</h2><p className="winning-score">{winners[0].score} {Math.abs(winners[0].score)===1?'point':'points'}</p><p>{summary.completedRounds} {summary.completedRounds===1?'round':'rounds'} completed.</p></>:<><h2>No rounds completed</h2><p>No completed rounds counted towards the scores, so there is no winner.</p></>}
    </section>
    <section className="final-standings" aria-labelledby="final-standings-title"><h2 id="final-standings-title">Final standings</h2><Scoreboard players={summary.standings} me={me}/><p className="fine">Ranked by total points. {summary.hasDiscardedRounds?'Discarded rounds do not count towards rounds played or awards.':'Only completed rounds count towards rounds played.'} Play at least one counted round to be ranked.</p></section>
    {awards.length>0&&<section className="game-awards" aria-labelledby="game-awards-title"><div className="awards-heading"><h2 id="game-awards-title">Awards</h2><p className="fine">A little recognition. No extra points.</p></div>{awards.map((award)=><div className="award-card" key={award.id}><span className="eyebrow">{award.title}</span><div className="award-result"><div>{award.winners.map((p)=><b key={p.id}>{p.name}{p.id===me&&<small> YOU</small>}</b>)}</div><strong>{award.value}</strong></div>{award.winners.length>1&&<span className="fine">Shared award</span>}</div>)}</section>}
  </>;
}
function ReviewNotice({results}:{results:RoundResult}){
  const review=results?.review;if(!review)return null;
  return <div className="review-notice" role="status"><b>{review.status==='discarded'?'Round discarded by group vote':'Round kept'}</b><p>{review.status==='discarded'?'This round has been removed from the scores. Earlier points stay the same.':'This round and its points still count.'}</p><span className="fine">{review.keepVotes} keep · {review.discardVotes} discard · {review.submittedCount} of {review.totalEligible} voted.{review.adminTieBreak?' The Game Master tie-break decided the vote.':review.resolution==='timeout'?' There were not enough votes to discard the round.':''}</span></div>;
}
export function DisputePanel({view,now,busy,open,vote,inDialog=false}:{inDialog?:boolean;view:GameView;now:number;busy:boolean;open:()=>void;vote:(choice:'keep'|'discard')=>void}){
  const d=view.dispute,review=view.results?.review;
  if(!view.results)return null;
  if(review)return <ReviewNotice results={view.results}/>;
  if(!d)return view.results.players.some((p)=>p.id===view.me.id)?<div className="dispute-entry"><span>Think something went wrong?</span><button className="text-button" disabled={busy||view.paused} onClick={open}>Dispute this round <Vote size={15}/></button></div>:null;
  if(d.status!=='open')return null;
  const expired=now>=d.deadline;
  return <section className="dispute-panel" aria-label={inDialog?"Dispute vote":undefined} aria-labelledby={inDialog?undefined:"dispute-heading"}>
    <div className="dispute-heading"><div><span className="eyebrow">ROUND {d.round} · DISPUTE VOTE</span>{!inDialog&&<h2 id="dispute-heading">Should this round count?</h2>}</div><span className="dispute-clock" aria-label={`${timeLeft(d.deadline,now)} remaining`}>{timeLeft(d.deadline,now)}</span></div>
    <p>Talk it through, then decide together. Discarding needs <b>{d.majority} of {d.totalEligible}</b> players from this round.</p>
    <p className="fine">{d.tieBreakAdminName?`${d.tieBreakAdminName} gets one extra vote only if this vote ends in a tie. `:''}Without a majority to discard, the round is kept.</p>
    {d.eligible?d.myVote?<div className="dispute-locked" role="status"><CheckCheck size={18}/><span>Your vote: <b>{d.myVote==='keep'?'Keep this round':'Discard this round'}</b>. Waiting for the result.</span></div>:<div className="dispute-actions"><button className="button primary" disabled={busy||expired} onClick={()=>vote('keep')}>Keep this round</button><button className="button secondary" disabled={busy||expired} onClick={()=>vote('discard')}>Discard this round</button></div>:<p className="dispute-locked">Only players from this round can vote. You can join the next round.</p>}
    <p className="dispute-progress" role="status">{expired?'Closing the vote…':`${d.submittedCount} of ${d.totalEligible} voted. Choices stay private.`}</p>
  </section>;
}
function VictimBadge({kind}:{kind:string}){
  const label=kind==='murdered'?'Murdered':kind==='mistaken'?'Mistaken attack':'Attempted murder';
  return <span className={`victim-badge ${kind}`}><Mark/> {label}</span>;
}

export function RoundStory({results}:{results:RoundResult}){
  if(results.review?.status==='discarded')return null;
  const story=roundSummary(results);
  if('sections' in story&&story.sections)return <section className="round-story structured-story" aria-label="Round outcome">
    {story.sections.map((section,index)=><div className="story-part" key={index}>
      <h3 className={`murder-outcome-title outcome-${section.kind}`}>
        {section.daggers>0&&<span className="outcome-daggers" aria-hidden="true">
          {Array.from({length:section.daggers},(_,i)=><Mark key={i}/>)}
        </span>}
        {section.title}
      </h3>
      <p className="story-body">{section.text}</p>
    </div>)}
  </section>;
  const attempted=!story.hasMurder&&story.title==='Attempted murder';
  return <section className="round-story" aria-label="Round outcome">
    <h3 className={`murder-outcome-title${story.hasMurder?' has-murder':attempted?' outcome-attempt':''}`}>{(story.hasMurder||attempted)&&<Mark/>}{story.title}</h3>
    <p className="story-body">{story.body}</p>
    {story.notes.map((note:string,i:number)=><p className="story-note" key={i}>{note}</p>)}
  </section>;
}

function ResultRow({player:p,results,me}:{player:RoundResult['players'][number];results:RoundResult;me:string}){
  const role=roleLabel(p.role),killer=role==='Killer';
  const badges=playerOutcomeBadges(p,results);
  const counted=results.review?.status!=='discarded';
  const verdict=killer&&counted?killerVerdict(p,results):'';
  // Current Innocent point lines already name their suspects and explain each choice.
  const outcome=counted&&(killer||(results.rulesVersion??1)<VICTIM_SPOTTED_SCORING_VERSION)?resultOutcome(p,results,me):'';
  return <details key={`${results.round}:${p.id}`} className={`result-row ${p.id===me?'your-result':''}`} open={p.id===me}>
    <summary className="result-person">
      <span className="avatar">{initials(p.name)}</span>
      <span className="result-identity">
        <span className="result-name"><b>{p.name}{p.id===me&&<small> YOU</small>}</b></span>
        <span className="result-meta">
          <span className={`result-role ${role.toLowerCase()}`}>{killer?<Mark/>:<Shield size={16}/>} {role}</span>
          <span className="result-vote-count">{p.votes??0} {(p.votes??0)===1?'vote':'votes'}</span>
        </span>
        {verdict&&<span className="result-verdict">{verdict}</span>}
        {!!badges.length&&<span className="victim-badges">{badges.map(kind=><VictimBadge key={kind} kind={kind}/>)}</span>}
      </span>
      <span className="result-points"><strong>{pointsLabel(p.delta)}<span className="sr-only"> {Math.abs(p.delta)===1?'point':'points'} this round</span></strong><span>{p.score} total</span></span>
      <ChevronDown size={17} className="result-chevron" aria-hidden="true"/>
    </summary>
    <div className="result-expanded">
      {outcome&&<p className="result-outcome">{outcome}</p>}
      <ul className="score-breakdown" aria-label={`Points breakdown for ${p.name}`}>{scoreBreakdown(p,results,me).map((line:{text:string;points:number},i:number)=><li key={i}><span>{line.text}.</span><strong>{pointsLabel(line.points)}</strong></li>)}
        <li className="round-total"><span>Round total</span><strong>{pointsLabel(p.delta)}</strong></li>
      </ul>
      <div className="result-detail">{resultDetails(p,results,me,false).map((detail:string,i:number)=><span key={i}>{detail}</span>)}</div>
    </div>
  </details>;
}
export function Results({results,me,showMurderSummary=true}:{results:RoundResult;me:string;showMurderSummary?:boolean}){
  if(!results)return null;
  const groups=[{label:'Killers',players:results.players.filter(p=>roleLabel(p.role)==='Killer')},{label:'Innocents',players:results.players.filter(p=>roleLabel(p.role)==='Innocent')}];
  return <section className="results-list" aria-label={`Round ${results.round} results`}>
    <div className="results-list-heading"><h3 tabIndex={-1}>Round {results.round} scores</h3><span>{results.submittedCount} / {results.totalActive} submitted</span></div>
    {(results.rulesVersion??1)<ROUND_RULES_VERSION&&<p className="fine legacy-rules">Scored using the previous rules.</p>}
    {showMurderSummary&&<><ReviewNotice results={results}/><RoundStory results={results}/><RoundTask results={results}/><MostLikelyResult result={results.mostLikely}/></>}
    <p className="results-help">Tap a player for their points breakdown.</p>
    {groups.filter(group=>group.players.length).map(group=><div className="result-group" key={group.label}>
      <h4 className="result-group-heading">{group.label}<span>{group.players.length}</span></h4>
      {[...group.players].sort((a,b)=>b.delta-a.delta).map(player=><ResultRow key={`${results.round}:${player.id}`} player={player} results={results} me={me}/>)}
    </div>)}
  </section>;
}
