export function KillerPlan({killerCount,independent}:{killerCount:number;independent:boolean}){
  if(killerCount===1)return null;

  return <div className="killer-plan">
    {independent?<section>
      <h4>Work together</h4>
      <p>Go solo or plot together. When two or more Killers complete the task on the same Innocent, each earns bonus points.</p>
    </section>:<section>
      <h4>Working together</h4>
      <p>Choose one victim together. Any or all of you can do the task to earn more points.</p>
      <p><b>{killerCount===2?'Both Killers':'At least two Killers'} must report the same victim at Court.</b></p>
    </section>}
  </div>;
}
