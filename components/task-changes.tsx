import {EyeOff,RefreshCw} from 'lucide-react';

export type TaskChangeRequest={id:string;status:'open'|'accepted'|'rejected'|'expired';total:number;acceptedCount:number;requestedByMe:boolean;myDecision:boolean|null;canRespond:boolean};
type Task={title:string;instruction:string};
type RequestState={clock:string|null;request:TaskChangeRequest|null;remaining:number};

function Progress({request,clock}:{request:TaskChangeRequest;clock:string|null}){
  return <div className="task-change-progress">
    <span>{request.acceptedCount} of {request.total} accepted</span>
    {clock&&<strong role="timer" aria-label="Time left to agree">{clock}</strong>}
  </div>;
}

function TaskKept({expired}:{expired:boolean}){
  return <p className="task-change-limit" role="status">
    {expired?'Time ran out.':'Change rejected.'} Keep this task for the rest of the round.
  </p>;
}

export function TaskChangeControls({solo,remaining,request,clock,disabled,onRequest,onReview}:RequestState & {solo:boolean;disabled:boolean;onRequest:()=>void;onReview:()=>void}){
  if(request?.status==='open')return <div className="task-change-pending">
    <div>
      <b>{request.canRespond?'Task change requested':request.total===2?'Waiting for the other Killer':'Waiting for the other Killers'}</b>
      <Progress request={request} clock={clock}/>
      <p className="fine">{request.canRespond?'Open the request to accept or reject it.':'Wait for the decision before acting.'}</p>
    </div>
    <button className="button secondary" onClick={onReview}>View request</button>
  </div>;
  if(request?.status==='rejected'||request?.status==='expired')return <TaskKept expired={request.status==='expired'}/>;
  if(remaining<1)return <p className="task-change-limit" role="status">No change left.</p>;
  return <button className="button secondary task-change-button" disabled={disabled} onClick={onRequest}>
    <RefreshCw size={15} aria-hidden="true"/>
    <span>{solo?'Change task':'Request task change'} · {remaining}&nbsp;left</span>
  </button>;
}

export function TaskChangeDialog({request,clock,task,remaining,paused,busy,error,onDecision,onClose,onHide,onDemoDecision}:RequestState & {task:Task;paused:boolean;busy:boolean;error:string;onDecision:(accept:boolean)=>void;onClose:()=>void;onHide:()=>void;onDemoDecision?:(accept:boolean)=>void}){
  const open=request?.status==='open';
  // At zero the server may already have accepted the last vote or paused.
  // Do not assume an outcome until the next snapshot arrives.
  const checking=clock==='00:00';
  const disabled=busy||paused||checking;
  return <div className="confirmation task-change-dialog">
    {!request?<p>This request is no longer open. Check your current task.</p>:request.status==='accepted'?<>
      <p>Everyone agreed. This is your new task.</p>
      <div className="task-change-current"><b>{task.title}</b><p>{task.instruction}</p></div>
      <p className="fine">{remaining>0?`${remaining} shared change left this round.`:'No change left.'}</p>
    </>:!open?<TaskKept expired={request.status==='expired'}/>:<>
      <Progress request={request} clock={clock}/>
      <p>{request.canRespond?'Another Killer wants to change the task. Reject the change if you have already done it.':request.requestedByMe?request.total===2?'The other Killer needs to open their role and agree.':'Both other Killers need to open their roles and agree.':'You agreed. One more Killer needs to accept.'}</p>
      <div className="task-change-current"><span className="eyebrow">CURRENT TASK</span><b>{task.title}</b><p>{task.instruction}</p></div>
      <p className="fine">Wait for the decision before acting. If anyone rejects or time runs out, this task stays for the rest of the round.</p>
      {request.canRespond&&<p className="fine">A new task may be harder. You cannot go back.</p>}
    </>}
    {open&&(paused||checking)&&<p className="task-change-status" role="status">{paused?'Game paused. The timer will continue when play resumes.':'Checking the decision…'}</p>}
    {open&&error&&<p className="form-error" role="alert">{error}</p>}
    {open&&request.canRespond?<div className="task-change-buttons">
      <button className="button primary full" disabled={disabled} onClick={()=>onDecision(true)}>Accept change</button>
      <button className="button secondary full" disabled={disabled} onClick={()=>onDecision(false)}>Reject change</button>
    </div>:<button className="button primary full" disabled={busy} onClick={onClose}>{open?'Close for now':request?.status==='accepted'?'View new task':'Keep current task'}</button>}
    {open&&onDemoDecision&&<div className="task-change-demo"><p className="fine">Try a response for the other Killers in this demo.</p><div className="task-change-buttons"><button className="button secondary full" disabled={disabled} onClick={()=>onDemoDecision(true)}>Demo: accept change</button><button className="button secondary full" disabled={disabled} onClick={()=>onDemoDecision(false)}>Demo: reject change</button></div></div>}
    <button className="text-button full" onClick={onHide}><EyeOff size={15}/> Hide role</button>
  </div>;
}
