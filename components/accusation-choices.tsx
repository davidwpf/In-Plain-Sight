import {Check} from 'lucide-react';

export function AccusationChoices({players,selected,limit,disabled,onChange}:{
  players:{id:string;name:string}[];selected:string[];limit:number;disabled:boolean;onChange:(ids:string[])=>void;
}){
  return <>
    <p className="ballot-selection-help" id="accusation-help">Choose between 1 and {limit} people.</p>
    <div className="ballot-list accusation-list" role="group" aria-label="Choose your suspects" aria-describedby="accusation-help">
      {players.map(player=>{
        const checked=selected.includes(player.id);
        return <button key={player.id} type="button" role="checkbox" aria-checked={checked} className={`ballot ${checked?'selected':''}`} disabled={disabled||!checked&&selected.length>=limit}
          onClick={()=>onChange(checked?selected.filter(id=>id!==player.id):[...selected,player.id])}>
          <span className="avatar">{player.name.trim().slice(0,1).toUpperCase()}</span><b>{player.name}</b><span className="radio-dot accusation-check">{checked&&<Check size={12}/>}</span>
        </button>;
      })}
    </div>
    <p className="ballot-selection-count" role="status">{selected.length} of {limit} selected.</p>
  </>;
}
