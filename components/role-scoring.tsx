import {ChevronDown} from 'lucide-react';

type ScoreRow={label:string;points:string};

function ScoreTable({title,rows}:{title:string;rows:ScoreRow[]}){
  return <table className="role-score-table">
    <caption>{title}</caption>
    <thead className="sr-only"><tr><th scope="col">Outcome</th><th scope="col">Points</th></tr></thead>
    <tbody>{rows.map(row=><tr key={row.label}><th scope="row">{row.label}</th><td>{row.points}</td></tr>)}</tbody>
  </table>;
}

export function RoleScoring({killer,solo,twoPlayer,modern,awarenessRules,penaltyRules,onRules}:{
  killer:boolean;solo:boolean;twoPlayer:boolean;modern:boolean;awarenessRules:boolean;penaltyRules:boolean;onRules:()=>void;
}){
  return <details className="role-rules">
    <summary>Scoring and rules<ChevronDown size={18} aria-hidden="true"/></summary>
    <div className="role-rules-body">
      {killer?modern?<>
        <ScoreTable title="Murder points" rows={[
          {label:'Complete a successful murder and escape',points:'+4'},
          {label:'Complete a successful murder but get caught',points:'+1'},
          ...(!solo?[{label:'Report the same victim without doing the task',points:'0'}]:[]),
        ]}/>
        <ScoreTable title="Team bonus" rows={[{label:'No Killer is caught',points:'+2'}]}/>
        <p>Only if you report the successful murder and at least one Innocent votes.</p>
        <ScoreTable title="If your report does not lead to a murder" rows={[
          {label:'You escape',points:'0'},
          {label:'You are caught',points:'−2'},
        ]}/>
        <ScoreTable title="Penalties" rows={[
          {label:'Miss your murder report',points:'−2'},
          ...(penaltyRules&&!solo?[
            {label:'Do the task on another Killer',points:'−2 extra'},
            {label:'Another Killer does the task on you',points:'−1 extra'},
          ]:[]),
        ]}/>
        <p>Missing your report costs −2, even if you are caught.{penaltyRules&&!solo?' A task completed on another Killer must be reported for the extra penalties to apply. The target loses 1 point once per round.':''}</p>
      </>:<p>This round uses previous scoring rules. See How to play for the current rules.</p>:<>
        <ScoreTable title="Your vote" rows={[
          {label:'Vote for a Killer',points:'+4'},
          {label:'Vote for an Innocent',points:'−1'},
          ...(twoPlayer?[
            {label:'Correctly choose No killer this round',points:'+2'},
            {label:'Choose No killer when there is a Killer',points:'−1'},
          ]:[]),
          {label:'Miss the vote',points:modern?'−2':'−1'},
        ]}/>
        {awarenessRules&&<>
          <ScoreTable title="Murder attempts" rows={[
            {label:'Correctly answer Yes',points:'+1'},
            {label:'Answer incorrectly',points:'−1'},
            {label:'Correctly answer No',points:'0'},
          ]}/>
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
