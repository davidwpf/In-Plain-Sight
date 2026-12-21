import {pointsFor} from '../lib/game/points.mjs';
import {INDEPENDENT_MURDERS_VERSION,VICTIM_SPOTTED_SCORING_VERSION} from '../lib/game/independent-murders.mjs';
import {TASK_SCORING_VERSION,groupTaskPoints} from '../lib/game/task-scoring.mjs';
import {pointsLabel} from '../lib/game/presentation.mjs';
import {MISTAKEN_TARGET_VERSION,ROUND_RULES_VERSION,DUEL_SCORING_RULES_VERSION} from '../lib/game/engine.mjs';
import {ChevronDown} from 'lucide-react';

type ScoreRow={label:string;points:string};

function ScoreTable({title,rows}:{title:string;rows:ScoreRow[]}){
  return <table className="role-score-table">
    <caption>{title}</caption>
    <thead className="sr-only"><tr><th scope="col">Outcome</th><th scope="col">Points</th></tr></thead>
    <tbody>{rows.map(row=><tr key={row.label}><th scope="row">{row.label}</th><td>{row.points}</td></tr>)}</tbody>
  </table>;
}

export function KillerSuccessScores({solo=false,suspectedPoints=4}:{solo?:boolean;suspectedPoints?:number}){
  const rows=[
    {label:solo?'No votes against you':'No votes against you; no Killer caught',did:'+6',didNot:'+2'},
    ...(!solo?[{label:'No votes against you; another Killer caught',did:'+4',didNot:'0'}]:[]),
    {label:'You are suspected, but not caught',did:`+${suspectedPoints}`,didNot:'0'},
    {label:'You are caught',did:'+1',didNot:'−1'},
    {label:'No Innocents submit a vote',did:'+4',didNot:'0'},
  ];
  return <>
    <table className="role-score-table killer-score-table">
      <caption>Successful murder</caption>
      <thead><tr><th scope="col">What happened</th><th scope="col">{solo?'Points':'You did the task'}</th>{!solo&&<th scope="col">You did not</th>}</tr></thead>
      <tbody>{rows.map(row=><tr key={row.label}><th scope="row">{row.label}</th><td>{row.did}</td>{!solo&&<td>{row.didNot}</td>}</tr>)}</tbody>
    </table>
    <p><b>Caught:</b> you receive the most votes from Innocents, including a tie. <b>Suspected:</b> at least one Innocent votes for you, but someone else receives more votes.</p>
  </>;
}

export function RoleScoring({killer,solo,twoPlayer,modern,suspicionRules,suspectedPoints=4,revealRules=false,accusationPoints,accusationLimit=1,awarenessRules,penaltyRules,targetedAwareness=false,onRules}:{
  killer:boolean;solo:boolean;twoPlayer:boolean;modern:boolean;suspicionRules:boolean;suspectedPoints?:number;revealRules?:boolean;accusationPoints:number;accusationLimit?:number;awarenessRules:boolean;penaltyRules:boolean;targetedAwareness?:boolean;onRules:()=>void;
}){
  return <details className="role-rules">
    <summary>Scoring and rules<ChevronDown size={18} aria-hidden="true"/></summary>
    <div className="role-rules-body">
      {killer?modern?<>
        {suspicionRules?<>
          <p>These points apply only if a murder succeeds and you report that victim.</p>
          <KillerSuccessScores solo={solo} suspectedPoints={suspectedPoints}/>
          <p>The first row includes a +2 team bonus. You need no votes against you, no Killer caught, and at least one Innocent vote.</p>
        </>:<>
        <ScoreTable title="Murder points" rows={[
          {label:'Complete a successful murder and escape',points:'+4'},
          {label:'Complete a successful murder but get caught',points:'+1'},
          ...(!solo?[{label:'Report the same victim without doing the task',points:'0'}]:[]),
        ]}/>
        <ScoreTable title="Team bonus" rows={[{label:'No Killer is caught',points:'+2'}]}/>
        <p>Only if you report the successful murder and at least one Innocent votes.</p>
        </>}
        <ScoreTable title="If your report does not lead to a murder" rows={[
          {label:suspicionRules?'You are not caught, even if suspected':'You escape',points:'0'},
          {label:'You are caught',points:'−2'},
        ]}/>
        <ScoreTable title="Penalties" rows={[
          {label:'Miss your murder report',points:'−2'},
          ...(revealRules&&!solo?[{label:'Reveal the other Killers',points:'−2 extra'}]:[]),
          ...(penaltyRules&&!solo?[
            {label:'Do the task on another Killer',points:'−2 extra'},
            {label:'Another Killer does the task on you',points:'−1 extra'},
          ]:[]),
        ]}/>
        <p>Missing your report costs −2, even if you are caught.{penaltyRules&&!solo?' A task completed on another Killer must be reported for the extra penalties to apply. The target loses 1 point once per round.':''}</p>
        {revealRules&&!solo&&<p>Revealing the other Killers costs you 2 points once per round, deducted at the Court results. This applies even if the murder fails or you are caught.</p>}
      </>:<p>This round uses previous scoring rules. See How to play for the current rules.</p>:<>
        {accusationLimit>1?<>
          <p>Choose between 1 and {accusationLimit} different suspects.</p>
          <ScoreTable title="Your accusations" rows={[
            {label:'Identify one Killer',points:'+3'},
            {label:'Identify two Killers',points:'+4'},
            ...(accusationLimit===3?[{label:'Identify three Killers',points:'+5'}]:[]),
            {label:'Each Innocent you accuse',points:'−2 each'},
            {label:'Miss the vote',points:'−2'},
          ]}/>
          <p>Add the reward for your correct choices, then subtract the penalties for wrong choices.</p>
        </>:<ScoreTable title="Your vote" rows={[
          {label:'Vote for a Killer',points:`+${accusationPoints}`},
          {label:'Vote for an Innocent',points:'−1'},
          ...(twoPlayer?[
            {label:'Correctly choose No killer this round',points:'+2'},
            {label:'Choose No killer when there is a Killer',points:'−1'},
          ]:[]),
          {label:'Miss the vote',points:modern?'−2':'−1'},
        ]}/>}
        {awarenessRules&&<>
          <ScoreTable title="Murder attempts" rows={targetedAwareness?[
            {label:'Correctly name at least one attacker, with no wrong names',points:'+1'},
            {label:'Include a wrong attacker',points:'−1'},
            {label:'Choose Nobody when someone did the task on you',points:'−1'},
            {label:'Correctly choose Nobody',points:'0'},
          ]:[
            {label:'Correctly answer Yes',points:'+1'},
            {label:'Answer incorrectly',points:'−1'},
            {label:'Correctly answer No',points:'0'},
          ]}/>
          {targetedAwareness&&<p>Choose from the people you accused. Naming one real attacker is enough, but every name you select must have completed the task on you. The bonus is awarded once.</p>}
          {twoPlayer&&<p>Choosing No killer this round skips this question, with no extra points or penalties.</p>}
        </>}
        {!twoPlayer&&<ScoreTable title="Other penalties" rows={[
          {label:'Receive the most votes, including ties',points:'−1 extra'},
        ]}/>}
      </>}
      <button className="text-button" onClick={onRules}>Full rules and scoring</button>
    </div>
  </details>;
}

export function CurrentScores({killer,twoPlayer=false,solo=false,limit=3,allModes=false,rulesVersion=ROUND_RULES_VERSION}:{killer:boolean;twoPlayer?:boolean;solo?:boolean;limit?:number;allModes?:boolean;rulesVersion?:number}){
  const current=rulesVersion>=TASK_SCORING_VERSION;
  const rates=pointsFor(rulesVersion);
  const {independent,solo:soloPoints,duel:duelTaskPoints}=rates;
  const duelPoints=rulesVersion>=DUEL_SCORING_RULES_VERSION?rates.duelVerdict:3;
  const verdict=(points:number)=>pointsLabel(points)+' / '+pointsLabel(rates.wrong);
  if(!killer)return <>
    <ScoreTable title={allModes?"Accusations (3+ players)":"Accusations"} rows={[
      ...(!twoPlayer?[
        {label:'Identify one Killer',points:pointsLabel(rates.accusation[1])},
        ...(limit>=2?[{label:'Identify two Killers in total',points:pointsLabel(rates.accusation[2])}]:[]),
        ...(limit>=3?[{label:'Identify three Killers in total',points:pointsLabel(rates.accusation[3])}]:[]),
        {label:'Accuse one person and get it wrong',points:pointsLabel(rates.wrong)},
        ...(limit>=2?[{label:'Each wrong name when accusing several players',points:pointsLabel(rates.wrongMultiple)}]:[]),
      ]:[{label:'Accuse the other player (right / wrong)',points:verdict(duelPoints)}]),
      ...(twoPlayer?[{label:'Choose No killer this round (right / wrong)',points:verdict(duelPoints)}]:[]),
      {label:'Miss your vote',points:pointsLabel(rates.missed)},
      ...(!twoPlayer?[{label:current?'Get the most votes, including ties (at least two votes)':'Most votes against you, including ties (3+ players)',points:'−1'}]:[]),
    ]}/>
    {!twoPlayer&&limit>1&&<p>Use the total for the Killers you identified, then subtract any penalties for wrong names.</p>}
    {allModes&&<ScoreTable title="Verdict (2 players)" rows={[
      {label:'Accuse the other player (right / wrong)',points:verdict(duelPoints)},
      {label:'Choose No killer this round (right / wrong)',points:verdict(duelPoints)},
      {label:'Miss your vote',points:pointsLabel(rates.missed)},
    ]}/>}
    <ScoreTable title="Murder attempts" rows={[
      {label:allModes?'Each attacker you spot in a group game':'Each attacker you spot',points:pointsLabel(twoPlayer?rates.duelSpot:rates.spot)},
      ...(allModes?[{label:'Spot the attacker in a two-player game',points:pointsLabel(rates.duelSpot)}]:[]),
      {label:'Each person you wrongly name as an attacker',points:pointsLabel(rates.wrongAttacker)},
      {label:limit===1?'Answer No and miss an attempt':'Miss an attempt by choosing No or Nobody',points:pointsLabel(rates.wrongAttacker)},
      {label:limit===1?'Correctly answer No':'Correctly choose No or Nobody',points:'0'},
    ]}/>
    {twoPlayer
      ?<p>Choosing No killer skips the question about an attempt on you.</p>
      :<p>Choose from your suspects. Only a Killer who personally attempted to murder you counts. If you name someone, you lose no points for leaving out another attacker.</p>}
  </>;
  const spottedRules=rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION;
  if(rulesVersion>=INDEPENDENT_MURDERS_VERSION)return <>
    {(!solo&&!twoPlayer||allModes)&&<>
      <table className="role-score-table killer-score-table task-points">
        <caption>Murder and attempted murder{allModes?' (multiple Killers)':''}</caption>
        <thead><tr><th scope="col">Outcome</th><th scope="col">Alone</th><th scope="col">Together</th></tr></thead>
        <tbody>{[
          {label:'No votes against you, and Innocents voted',points:independent.clear},
          {label:spottedRules?'Suspected by Court, attempt unnoticed':'Suspected, but got away',points:independent.suspected},
          {label:spottedRules?'Identified by Court, attempt unnoticed':'Caught, including ties',points:independent.caught},
          ...(spottedRules?[{label:'Attempt spotted by victim',points:independent.spotted,bonus:rates.spottedCoordination}]:[]),
          {label:'No Innocents voted',points:independent.noVotes},
        ].map(row=><tr key={row.label}><th scope="row">{row.label}</th><td>{pointsLabel(row.points)}</td><td>{pointsLabel(row.points+('bonus' in row?row.bonus!:rates.coordination))}</td></tr>)}</tbody>
      </table>
      <p>{spottedRules?`Together includes the bonus for completing the task on the same Innocent. Each Killer gets ${rates.coordination} extra points if unnoticed or ${rates.spottedCoordination} if spotted. A spotted attempt takes priority over Court votes.`:'When at least two Killers do the task on the same Innocent, each earns the coordination bonus. These points still count if the victim spots the attempt.'}</p>
    </>}
    {(allModes||solo&&!twoPlayer)&&<ScoreTable title="Only Killer in a group game" rows={[
      {label:'No votes against you, and Innocents voted',points:pointsLabel(soloPoints.clear)},
      {label:spottedRules?'Suspected by Court, attempt unnoticed':'Suspected, but got away',points:pointsLabel(soloPoints.suspected)},
      {label:spottedRules?'Identified by Court, attempt unnoticed':'Caught',points:pointsLabel(soloPoints.caught)},
      ...(spottedRules?[{label:'Attempt spotted by victim',points:pointsLabel(soloPoints.spotted)}]:[]),
      {label:'No Innocents voted',points:pointsLabel(soloPoints.noVotes)},
    ]}/>}
    {solo&&!twoPlayer&&spottedRules&&<p>The spotted-attempt score takes priority over Court votes.</p>}
    {(allModes||twoPlayer)&&<ScoreTable title={allModes?'Murder and attempted murder (2 players)':'Murder and attempted murder'} rows={[
      {label:'The Innocent chose No killer this round',points:pointsLabel(duelTaskPoints.escaped)},
      {label:'Accused you but missed the attempt',points:pointsLabel(duelTaskPoints.caughtUnspotted)},
      {label:'Accused you and spotted the attempt',points:pointsLabel(duelTaskPoints.spotted)},
      {label:'The Innocent missed the vote',points:pointsLabel(duelTaskPoints.missedVote)},
    ]}/>}
    <ScoreTable title="Other outcomes" rows={[
      {label:spottedRules?'No murder and no Court identification':'No murder and you escape',points:'0'},
      {label:spottedRules?'No murder and identified by Court':'No murder and you get caught',points:pointsLabel(rates.noMurderIdentified)},
      {label:'Miss your murder report',points:pointsLabel(rates.missed)},
      ...(!solo&&!twoPlayer||allModes?[
        {label:'Attempt to murder another Killer',points:pointsLabel(rates.mistakenAttack)+' extra'},
        ...(rulesVersion>=MISTAKEN_TARGET_VERSION?[{label:'Targeted by another Killer (once per round)',points:'−1 extra'}]:[]),
        {label:'Reveal the other Killers',points:pointsLabel(-rates.revealCost)+' extra'},
      ]:[]),
    ]}/>
    {(!solo&&!twoPlayer||allModes)&&<>
      <ScoreTable title="Identify the other Killers" rows={[
        {label:'Each correct guess',points:pointsLabel(rates.identification)},
        {label:'Each wrong guess',points:pointsLabel(-rates.identification)},
        {label:'Choose I do not know',points:'0'},
      ]}/>
      <p>If you reveal the other Killers, you cannot earn identification points. Guesses do not count towards Court votes.</p>
    </>}
  </>;
  const group = current ? groupTaskPoints : {
    ...groupTaskPoints,
    teammateCaught: {performer:4, accomplice:2},
    caught: {performer:1, accomplice:-1},
    noVotes: {performer:4, accomplice:1},
  };
  const rows = [
    {label:'Innocents voted. No votes for you and no Killer caught', ...group.clear},
    ...(!solo ? [{label:'No votes for you but another Killer was caught', ...group.teammateCaught}] : []),
    {label:'You received votes but someone got more', ...group.suspected},
    {label:'Court caught you, including ties', ...group.caught},
    {label:'No Innocents voted', ...group.noVotes},
  ];
  return <>
    {(!twoPlayer||allModes)&&<>
      <table className="role-score-table killer-score-table task-points">
        <caption>Completed murder task{allModes?' (3+ players)':''}</caption>
        <thead><tr><th scope="col">Court outcome</th><th scope="col">{solo?'Points':'Did task'}</th>{!solo&&<th scope="col">Helped</th>}</tr></thead>
        <tbody>{rows.map(row=><tr key={row.label}>
          <th scope="row">{row.label}</th>
          <td>{pointsLabel(row.performer)}</td>
          {!solo&&<td>{pointsLabel(row.accomplice)}</td>}
        </tr>)}</tbody>
      </table>
      {solo
        ?<p>Complete the task on an Innocent and report them at Court. You still earn points if they spot the attempt.</p>
        :<p>Enough Killers must report the same Innocent, and at least one must do the task on them. If you reported that victim without doing the task, you score as an accomplice under <b>Helped</b>. These points still count if the victim spotted the attempt.</p>}
    </>}
    {(twoPlayer||allModes)&&(current
      ?<ScoreTable title={allModes?'Completed murder task (2 players)':'Completed murder task'} rows={[
        {label:'The Innocent chose No killer this round',points:pointsLabel(duelTaskPoints.escaped)},
        {label:'The Innocent accused you but missed the attempt',points:pointsLabel(duelTaskPoints.caughtUnspotted)},
        {label:'The Innocent accused you and spotted the attempt',points:pointsLabel(duelTaskPoints.spotted)},
        {label:'The Innocent missed the vote',points:pointsLabel(duelTaskPoints.missedVote)},
      ]}/>
      :rulesVersion>=DUEL_SCORING_RULES_VERSION
        ?<ScoreTable title="Two players" rows={[{label:'Complete and report the task, uncaught / caught',points:'+3 / −1'}]}/>
        :<p>With two players, complete and report the task for +3. Earn 1 more if the Innocent voted No killer.</p>)}
    <ScoreTable title="Other outcomes" rows={[
      {label:solo?'Report No murder and escape':'No confirmed victim in your report and you escape',points:'0'},
      {label:solo?'Report No murder and get caught':'No confirmed victim in your report and you get caught',points:'−2'},
      {label:'Miss your report, even if caught',points:'−2'},
      ...(!solo?[{label:'Reveal the other Killers once this round',points:'−2 extra'},{label:'Do the task on another Killer',points:'−2 extra'}]:[]),
    ]}/>
    {!solo&&<p>Choosing No murder, naming another Killer or reporting a different victim earns no task points.</p>}
  </>;
}
