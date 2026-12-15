type Person={id:string;name:string};
export function AttackerChoices({players,selected,disabled,onChange}:{players:Person[];selected:string[]|null;disabled:boolean;onChange:(ids:string[]|null)=>void}){
 return <fieldset className="participation-step attacker-step" disabled={disabled}>
  <legend>{players.length===1?`Did ${players[0].name} try to murder you?`:'Which of your suspects tried to murder you?'}</legend>
  <div className="attacker-options">
   {players.map(person=>{
    const checked=selected?.includes(person.id)??false;
    return <label key={person.id} className={`attacker-option ${checked?'selected':''}`}>
     <input type={players.length===1?"radio":"checkbox"} name={players.length===1?"attacker":undefined} checked={checked} onChange={()=>{const next=checked?(selected??[]).filter(id=>id!==person.id):[...(selected??[]),person.id];onChange(next.length?next:null);}}/>
     <span>{players.length===1?'Yes':person.name}</span>
    </label>;
   })}
   <label className={`attacker-option ${selected?.length===0?'selected':''}`}>
    <input type={players.length===1?"radio":"checkbox"} name={players.length===1?"attacker":undefined} checked={selected?.length===0} onChange={()=>onChange(selected?.length===0?null:[])}/>
    <span>{players.length===1?'No':'Nobody tried to murder me'}</span>
   </label>
  </div>
 </fieldset>;
}
