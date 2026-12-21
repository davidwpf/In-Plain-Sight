import {Check} from 'lucide-react';
import type {Person} from '../lib/game/contracts';

export function KillerGuesses({players,limit,points,selected,disabled,onChange}:{
  players:Person[];limit:number;points:number;selected:string[];disabled:boolean;onChange:(ids:string[])=>void;
}){
  return <fieldset className="participation-step killer-guesses" disabled={disabled}>
    <legend>{limit===1?'Who do you think is your fellow Killer?':'Who do you think are your fellow Killers?'}</legend>
    <p className="fine">Choose up to {limit===1?'one player':'two players'}. Each correct guess earns {points} {points===1?'point':'points'}. Each wrong guess costs {points}.</p>
    <div className="attacker-options">
      {players.map(player=>{
        const checked=selected.includes(player.id);
        return <label key={player.id} className={`attacker-option ${checked?'selected':''}`}>
          <input type={limit===1?'radio':'checkbox'} name={limit===1?'killer-guess':undefined}
            checked={checked} disabled={disabled||limit>1&&!checked&&selected.length>=limit}
            onChange={()=>onChange(limit===1?[player.id]:checked?selected.filter(id=>id!==player.id):[...selected,player.id])}/>
          <span>{player.name}</span>
        </label>;
      })}
      <button type="button" className={`attacker-option no-guess ${!selected.length?'selected':''}`}
        aria-pressed={!selected.length} disabled={disabled} onClick={()=>onChange([])}>
        {!selected.length&&<Check size={16}/>} I do not know
      </button>
    </div>
  </fieldset>;
}
