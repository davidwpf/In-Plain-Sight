import {COORDINATION_BONUS,SPOTTED_COORDINATION_BONUS} from '../lib/game/independent-murders.mjs';

export function KillerPlan({killerCount,independent,spottedRules}:{killerCount:number;independent:boolean;spottedRules:boolean}){
  if(killerCount===1)return null;

  return <div className="killer-plan">
    {independent?<section>
      <h4>Work together</h4>
      <p>Act alone or team up. When two or more Killers do the task on the same Innocent, each earns a bonus.</p>
      <p className="team-bonus"><b>+{COORDINATION_BONUS} {spottedRules?'if unnoticed':'points each'}</b>{spottedRules&&<b>+{SPOTTED_COORDINATION_BONUS} if spotted</b>}</p>
    </section>:<section>
      <h4>Working together</h4>
      <p>Choose one victim together. Any or all of you can do the task to earn more points.</p>
      <p><b>{killerCount===2?'Both Killers':'At least two Killers'} must report the same victim at Court.</b></p>
    </section>}
  </div>;
}
