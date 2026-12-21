import {pointsFor} from './points.mjs';
export const TARGETED_AWARENESS_RULES_VERSION=11;
const need=(condition,message)=>{if(!condition)throw new Error(message);};

// Attackers must be drawn from the player's accusations. Roles and actual
// attacks are deliberately not consulted while accepting a private ballot.
export function validateAttackerChoices(action,accused){
 let ids=action.suspectedAttackerIds;
 // An older form's No is unambiguous. With one suspect, its Yes also names
 // that one person. A Yes covering several suspects needs explicit names.
 if(ids===undefined&&typeof action.suspectedAttempt==='boolean'&&(!action.suspectedAttempt||accused.length===1))ids=action.suspectedAttempt?[...accused]:[];
 need(Array.isArray(ids),'Choose who you think tried to murder you, or Nobody tried to murder me.');
 need(ids.every(id=>typeof id==='string'&&accused.includes(id)),'Choose suspected attackers only from the people you accused.');
 need(new Set(ids).size===ids.length,'Choose each suspected attacker only once.');
 need(action.suspectedAttempt===undefined||typeof action.suspectedAttempt==='boolean'&&action.suspectedAttempt===(ids.length>0),'Send one consistent answer about your suspected attackers.');
 return [...ids];
}

export function targetedAwareness(ballot,actualAttackerIds,skipped=false,version=11,twoPlayer=false){
 const answer=skipped||!ballot?null:(ballot.suspectedAttackerIds??[]).length>0;
 const selected=answer===null?[]:[...(ballot.suspectedAttackerIds??[])];
 const matched=selected.filter(id=>actualAttackerIds.includes(id));
 const incorrect=selected.filter(id=>!actualAttackerIds.includes(id));
 const rates=pointsFor(version);
 let points=0;
 if(answer===false&&actualAttackerIds.length)points=rates.wrongAttacker;
 if(answer)points=version>=12
   ? matched.length*(twoPlayer?rates.duelSpot:rates.spot)+incorrect.length*rates.wrongAttacker
   : matched.length>0&&incorrect.length===0?1:-1;
 return {answer,taskCompleted:actualAttackerIds.length>0,points,selectedAttackerIds:selected,matchedAttackerIds:matched,incorrectAttackerIds:incorrect,...(skipped?{skipped:true}:{})};
}
