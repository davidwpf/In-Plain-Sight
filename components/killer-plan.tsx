export function KillerPlan({killerCount}:{killerCount:number}){
  if(killerCount===1){
    return <p className="fine killer-report-note">Report the task if you completed it, even if you think you were caught.</p>;
  }

  return <div className="killer-plan">
    <section>
      <h4>Choose one victim together</h4>
      <p>Keep your choice secret until results. <b>Any or all of you can do the task on that person.</b> Each Killer who completes it can earn more points. Extra attempts may draw suspicion.</p>
    </section>
    <section>
      <h4>At Court</h4>
      <p><b>{killerCount===2?'Both Killers must report the same victim.':'At least two Killers must report the same victim.'}</b></p>
      <p>Say whether you did the task yourself, even if you think you were caught.</p>
    </section>
  </div>;
}
