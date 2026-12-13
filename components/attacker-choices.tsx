type Person={id:string;name:string};
export function AttackerChoices({players,selected,disabled,onChange}:{players:Person[];selected:string[]|null;disabled:boolean;onChange:(ids:string[]|null)=>void}){
 return <fieldset className="participation-step attacker-step" disabled={disabled}>
  <legend>Who do you think tried to murder you this round?</legend>
  <div className="attacker-options">
   {players.map(person=>{
    const checked=selected?.includes(person.id)??false;
    return <label key={person.id} className={`attacker-option ${checked?'selected':''}`}>
     <input type="checkbox" checked={checked} onChange={()=>{const next=checked?(selected??[]).filter(id=>id!==person.id):[...(selected??[]),person.id];onChange(next.length?next:null);}}/>
     <span>{person.name}</span>
    </label>;
   })}
   <label className={`attacker-option ${selected?.length===0?'selected':''}`}>
    <input type="checkbox" checked={selected?.length===0} onChange={()=>onChange(selected?.length===0?null:[])}/>
    <span>Nobody tried to murder me</span>
   </label>
  </div>
 </fieldset>;
}
