import {COORDINATION_BONUS} from '../lib/game/independent-murders.mjs';

export function KillerPlan({killerCount,independent}:{killerCount:number;independent:boolean}){
  if(killerCount===1)return null;

  return <div className="killer-plan">
    {independent?<section>
      <h4>Choose one person.</h4>
      <p>Act alone or work together. If two or more Killers complete the task on the same Innocent, each earns <b>+{COORDINATION_BONUS} points</b>.</p>
    </section>:<section>
      <h4>Working together</h4>
      <p>Choose one victim together. Any or all of you can do the task to earn more points.</p>
      <p><b>{killerCount===2?'Both Killers':'At least two Killers'} must report the same victim at Court.</b></p>
    </section>}
  </div>;
}
