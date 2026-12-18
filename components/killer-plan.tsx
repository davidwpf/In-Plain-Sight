export function KillerPlan({killerCount}:{killerCount:number}){
  if(killerCount===1)return null;

  return <div className="killer-plan">
    <section>
      <h4>Working together</h4>
      <p>Choose one victim together. Any or all of you can do the task to earn more points.</p>
      <p><b>{killerCount===2?'Both Killers':'At least two Killers'} must report the same victim at Court.</b></p>
    </section>
  </div>;
}
