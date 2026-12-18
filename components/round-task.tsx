import type {RoundResult} from "../lib/game/contracts";
export function RoundTask({results}:{results:RoundResult}){
  const task=Object.hasOwn(results,'murderTask')?results.murderTask:results.murderMethod;
  const hasKiller=results.players.some(p=>p.role==='traitor');
  const signal=results.recognitionSignal;
  return <div className="round-evidence"><section className="round-task" aria-label="Murder task">
    <span className="eyebrow">Murder task</span>
    {task?<><h3>{task.title}</h3><p>{task.instruction}</p></>:<p>{hasKiller?'This older round has no saved task.':'No murder task this round.'}</p>}
  </section>{signal&&<section className="round-task recognition-result" aria-label="Recognition signal">
    <span className="eyebrow">Recognition signal</span>
    <p>{signal.prompt}</p>{signal.reply&&<p>Reply: {signal.reply}</p>}
  </section>}</div>;
}
