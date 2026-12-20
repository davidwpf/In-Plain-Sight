'use client';
import {useState} from 'react';
import {Check,LoaderCircle} from 'lucide-react';

type Question={id:string;prompt:string};
type Player={id:string;name:string};

export function MostLikelyQuestionCard({data,players,busy,paused,error,onSkip,onAnswer,onClearError}:{
  data:{question:Question;answerId:string|null};players:Player[];busy:boolean;paused:boolean;error:string;
  onSkip:()=>void;onAnswer:(target:string)=>Promise<boolean>;onClearError:()=>void;
}){
  const [choice,setChoice]=useState('');
  const [search,setSearch]=useState('');
  const query=search.trim().toLowerCase();
  const matches=players.filter(player=>player.name.toLowerCase().includes(query));
  return <section className="most-likely-question" aria-label="A question for you">
    <span className="eyebrow">A QUESTION FOR YOU…</span>
    {data.answerId?<>
      <h3>{data.question.prompt}</h3>
      <p className="most-likely-saved"><Check size={18} aria-hidden="true"/> Answer saved. See the result after Court.</p>
    </>:<form onSubmit={event=>{event.preventDefault();if(choice&&!busy&&!paused)void onAnswer(choice);}}>
      <fieldset disabled={busy||paused} aria-describedby="most-likely-help">
        <legend>{data.question.prompt}</legend>
        {players.length>=11&&<input className="player-search" type="search" aria-label="Find a player" placeholder="Find a player" value={search} autoComplete="off"
          onKeyDown={event=>{if(event.key==='Enter')event.preventDefault();}}
          onChange={event=>{setSearch(event.target.value);setChoice('');onClearError();}}/>}
        {!matches.length&&<p role="status">No matching players.</p>}
        <div className="most-likely-choices">{matches.map(player=><label key={player.id} className={`most-likely-choice${choice===player.id?' selected':''}`}>
          <input type="radio" name="most-likely-person" value={player.id} checked={choice===player.id} onChange={()=>{setChoice(player.id);onClearError();}}/>
          <span>{player.name}</span>
        </label>)}</div>
      </fieldset>
      <p id="most-likely-help" className="most-likely-help">Just for fun. No points at stake.</p>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <button className="button primary full" type="submit" disabled={!choice||busy||paused}>{busy?<><LoaderCircle className="spin" size={17} aria-hidden="true"/> Saving answer</>:'Submit answer'}</button>
      <button type="button" className="text-button full skip-question" onClick={onSkip} disabled={busy}>Skip for now</button>
      {paused&&<p className="most-likely-help" role="status">The game is paused. You can answer when it resumes.</p>}
    </form>}
  </section>;
}

export function MostLikelyResult({result}:{result?:{question:Question;winners:Player[]}|null}){
  if(!result?.winners.length)return null;
  return <section className="most-likely-result" aria-label="Most Likely To result">
    <span className="eyebrow">THE GROUP HAS SPOKEN</span>
    <h3>{result.question.prompt}</h3>
    <p>{result.winners.length>1?'A shared title for:':'The title goes to:'}</p><ul>{result.winners.map(player=><li key={player.id}>{player.name}</li>)}</ul>
  </section>;
}
