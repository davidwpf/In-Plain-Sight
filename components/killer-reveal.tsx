import {Eye} from 'lucide-react';

type Reveal={cost:number;used:boolean;others:{id:string;name:string}[]};
export function KillerReveal({reveal,disabled,onReveal}:{reveal:Reveal;disabled:boolean;onReveal:()=>void}){
  if(reveal.used)return <div className="killer-reveal-result" role="status">
    <span className="eyebrow">{reveal.others.length===1?'The other Killer':'The other Killers'}</span>
    <p>{reveal.others.map(person=>person.name).join(' and ')}</p>
    <p className="fine">{reveal.cost} points will be deducted with the Court results.</p>
  </div>;
  return <button className="button secondary full killer-reveal-button" disabled={disabled} onClick={onReveal}><Eye size={16}/> Reveal other Killers · −{reveal.cost} points</button>;
}
