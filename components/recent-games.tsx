import {ChevronDown} from 'lucide-react';

type RecentGame={code:string;gameName:string;playerName:string;expiresAt:number;lastOpenedAt:number;ended?:boolean};
export function RecentGames({games,busy,onOpen}:{games:RecentGame[];busy:boolean;onOpen:(game:RecentGame)=>void}){
  if(!games.length)return null;
  const active=games.filter(game=>!game.ended),ended=games.filter(game=>game.ended);
  const options=(entries:RecentGame[])=>entries.map(game=><option key={game.code} value={game.code}>{game.gameName}{game.playerName?` · ${game.playerName}`:''}</option>);
  return <section className="recent-games" aria-labelledby="recent-games-heading">
    <h2 id="recent-games-heading">Recent games</h2>
    <div className="recent-game-select">
      <select aria-labelledby="recent-games-heading" aria-describedby="recent-games-help" value="" disabled={busy} onChange={event=>{const game=games.find(game=>game.code===event.target.value);if(game)onOpen(game);}}>
        <option value="" disabled>Choose a game</option>
        {active.length>0&&<optgroup label="Active games">{options(active)}</optgroup>}
        {ended.length>0&&<optgroup label="Ended games">{options(ended)}</optgroup>}
      </select>
      <ChevronDown size={18} aria-hidden="true"/>
    </div>
    <p id="recent-games-help">Saved on this device. Games expire after seven days.</p>
  </section>;
}
