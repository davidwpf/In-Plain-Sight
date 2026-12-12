export function KillerPlan({killerCount}:{killerCount:number}){
  const solo=killerCount===1;
  return <div className="killer-plan">
    <section>
      <h4>Your victim</h4>
      <p>Choose one victim for this round. Keep your victim secret until results.</p>
    </section>
    <section>
      <h4>Complete the task</h4>
      <p>{solo?'Report your victim only if you have completed the task on them.':killerCount===2?'At least one of you must complete the task on your victim.':'At least one Killer who reports your victim must have completed the task on them.'}</p>
    </section>
    <section>
      <h4>At Court</h4>
      <p><b>{solo?'Report your kill or that there was no successful murder.':killerCount===2?'Both Killers must report the same victim.':'At least two Killers must report the same victim.'}</b></p>
    </section>
  </div>;
}
