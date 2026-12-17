import {DUEL_SCORING_RULES_VERSION} from '../lib/game/engine.mjs';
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

export function CurrentScores({killer,twoPlayer=false,solo=false,limit=3,allModes=false,rulesVersion=DUEL_SCORING_RULES_VERSION}:{killer:boolean;twoPlayer?:boolean;solo?:boolean;limit?:number;allModes?:boolean;rulesVersion?:number}){
  const duelPoints=rulesVersion>=DUEL_SCORING_RULES_VERSION?2:3;
  if(!killer)return <>
    <ScoreTable title="Accusations" rows={[
      {label:allModes?'Group game: name one person, correct / wrong':'Name one person: correct / wrong',points:`+${twoPlayer?duelPoints:3} / −1`},
      ...(allModes?[{label:'Two players: accuse the other player, correct / wrong',points:`+${duelPoints} / −1`}]:[]),
      ...(limit>1?[{label:'Name several: find one, two or three Killers',points:'+3 / +4 / +5'},{label:'Each wrong name on a multiple accusation',points:'−2'}]:[]),
      ...(twoPlayer||allModes?[{label:'Two players: choose No killer, correct / wrong',points:`+${duelPoints} / −1`}]:[]),
      {label:'Miss your vote',points:'−2'},
      ...(!twoPlayer?[{label:'Most votes against you, including ties (3+ players)',points:'−1'}]:[]),
    ]}/>
    <ScoreTable title="Murder attempts" rows={[
      {label:'Each named suspect who did the task on you',points:'+1'},
      {label:'Each named suspect who did not',points:'−1'},
      {label:'Choose nobody when someone did the task on you',points:'−1'},
      {label:'Correctly choose nobody',points:'0'},
    ]}/>
    <p>Choose from the people you accused. Count the people who personally did the task, even if the murder failed. Missing another attacker costs nothing when you name someone.</p>
  </>;
  return <>
    {(!twoPlayer||allModes)&&<><table className="role-score-table killer-score-table"><caption>Successful murder{allModes?' (3+ players)':''}</caption>
      <thead><tr><th>Court outcome</th><th>You did the task</th>{!solo&&<th>Accomplice</th>}</tr></thead>
      <tbody>{[
        ['No votes against you, no Killer caught, at least one Innocent voted','+6','+3'],
        ...(!solo?[['No votes against you, another Killer caught','+4','+2']]:[]),
        ['You received votes, but someone received more','+3','+1'],
        ['You were caught, including a tie for most votes','+1','−1'],
        ['No Innocents voted','+4','+1'],
      ].map(([label,did,helped])=><tr key={label}><th scope="row">{label}</th><td>{did}</td>{!solo&&<td>{helped}</td>}</tr>)}</tbody></table>
      <p>These totals apply to each Killer who reports the confirmed victim. An accomplice reported that person but did not personally complete the task.</p></>}
    {(twoPlayer||allModes)&&(rulesVersion>=DUEL_SCORING_RULES_VERSION?<ScoreTable title="Two players" rows={[{label:'Complete and report the task, uncaught / caught',points:'+3 / −1'}]}/>:<p><b>Two players:</b> complete and report the task for +3. Earn 1 more if the Innocent voted No killer.</p>)}
    <ScoreTable title="Other outcomes" rows={[
      {label:'No successful murder: uncaught / caught',points:'0 / −2'},
      {label:'Miss your report, even if caught',points:'−2'},
      ...(!solo?[{label:'Buy the teammate reveal (once)',points:'−2 extra'},{label:'Personally do the task on another Killer',points:'−2 extra'}]:[]),
    ]}/>
  </>;
}
