import {makeGame,addPlayer,startRound} from './engine.mjs';

export const DEMO_SIZES=[2,6,9];
const names=['Alice','Ben','Charlie','Isla','Jamie','Grace','Noah','Ella'];

export function createDemo(size,role,now=Date.now()){
  if(!DEMO_SIZES.includes(size)||!['traitor','faithful'].includes(role))throw new Error('Choose a demo size and role.');
  const game=makeGame('DEMO24','Saturday game',{id:'demo-me',name:'Sam'},now);
  names.slice(0,size-1).forEach((name,i)=>addPlayer(game,{id:'demo-'+i,name}));
  // A predictable first deal demonstrates one, two or three Killers.
  // Subsequent rounds use the normal draw, including the two-Innocent case.
  startRound(game,now,n=>n-1);
  if(game.roles['demo-me']!==role){
    const other=game.active.find(id=>game.roles[id]===role);
    game.roles[other]=game.roles['demo-me'];
    game.roles['demo-me']=role;
  }
  return game;
}
