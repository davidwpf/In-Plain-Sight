export function RoundTask({results}:{results:any}){
  const task=Object.hasOwn(results,'murderTask')?results.murderTask:results.murderMethod;
  const hasKiller=results.players.some((p:any)=>p.role==='traitor');
  const signal=results.recognitionSignal;
  return <><section className="round-task" aria-label="Murder task">
    <span className="eyebrow">MURDER TASK</span>
    {task?<><h3>{task.title}</h3><p>{task.instruction}</p></>:<p>{hasKiller?'This older round has no saved task.':'No murder task this round.'}</p>}
  </section>{signal&&<section className="round-task recognition-result" aria-label="Recognition signal">
    <span className="eyebrow">RECOGNITION SIGNAL</span>
    <p>{signal.prompt}</p>{signal.reply&&<p>Reply: {signal.reply}</p>}
  </section>}</>;
}
