import type {publicView} from './engine.mjs';
export type Session={code:string;passcode:string;playerId?:string;playerName?:string;gameName?:string;inviteKey?:string|null;expiresAt?:number;demo?:boolean;token?:string};
export type EntryOptions={access?:'code'|'invite';preferredName?:string;mode?:'login'|'choice';keepRemembered?:boolean;exactToken?:boolean};
export type RecentGame={code:string;gameName:string;playerName:string;expiresAt:number;lastOpenedAt:number;ended?:boolean};
export type RoundPlan={round:number;expectedFinalRound:number|null};
export type GameAction={type:string;[field:string]:unknown};
export type Person={id:string;name:string};
export type Standing=Person & {score:number;roundsPlayed:number;rank?:number|null};
export type Player=Standing & {isAdmin:boolean;nextActive:boolean;active:boolean;left:boolean;submitted?:boolean};
export type Finish={winners:Standing[];standings:Standing[];completedRounds:number;hasDiscardedRounds:boolean;awards:{id:string;value:number;title:string;winners:Person[]}[]};
type Task={title:string;instruction:string};
export type RoundResult={
  round:number;rulesVersion?:number;players:(Person & {role:string;votes:number;score:number;delta:number;murdered:boolean;caught?:boolean;suspected?:boolean})[];
  submittedCount:number;totalActive:number;murderedId?:string|null;
  recognitionSignal?:{prompt:string;reply?:string}|null;murderTask?:Task|null;murderMethod?:Task|null;
  mostLikely?:{question:{id:string;prompt:string};winners:Person[]}|null;
  review?:{status:string;resolution:string;submittedCount:number;totalEligible:number;discardVotes:number;keepVotes:number;adminTieBreak:boolean};
};
export type GameView=Omit<ReturnType<typeof publicView>,'players'|'history'|'standings'|'finishSummary'|'results'> & {
  players:Player[];history:RoundResult[];results:RoundResult|null;standings:Standing[];finishSummary:Finish|null;
  inviteKey?:string|null;expiresAt?:number;
};
export type DemoGame={code:string;roundRulesVersion:number;round:number;phase:string;players:(Person & {left?:boolean})[];active:string[];roles:Record<string,string>;
  ballots:Record<string,{targetId:string|null;performed:boolean;killerGuesses?:string[]}>;killerReveals?:Record<string,boolean>;attendance:{id:number};pausedAt:number|null;deadline:number|null;
  dispute?:{status:string};traitorCount:number;mission:{id:string};missionChangeRequest?:{id:string;round:number;missionId:string;status:string;voters:string[];votes:Record<string,boolean>}};

export type LoginResponse={view:GameView;token:string;passcode:string;error?:string};
