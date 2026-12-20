import {env} from 'cloudflare:workers';
import {cleanGameName,displayNameKey,cleanPlayerName,chosenLogin,findLoginPlayer,validLoginCode} from '../../../lib/game/identity.mjs';
import {makeGame,addPlayer,applyAction,tick,publicView,randomInt,validateRoundMinutes} from '../../../lib/game/engine.mjs';
import {GAME_RETENTION_MS,deleteExpiredGames,validInviteKey,makeInviteKey,hashSecret,validatePlayerCode} from '../../../lib/game/storage.mjs';
import {saveGame,pushKeys,notificationAction} from '../../../lib/notifications/server.mjs';
export const dynamic='force-dynamic';
type AccountPlayer={id:string;name:string;tokenHashes:string[];loginHash?:string;loginVersion?:number};
type StoredGame={
  code:string;name:string;phase:string;authSalt:string;inviteKey?:string;
  players:AccountPlayer[];
  loginAttempts:Record<string,{count:number;since:number;blockedUntil:number}>;
};
type LoginInput={passcode?:unknown;adminPasscode?:unknown};
type Outcome={body:unknown;status:number};
type GameRow={code:string;state:string;version:number;expires_at:number;invite_hash:string|null;notification_round:number};
const headers={'Cache-Control':'no-store, private','Content-Type':'application/json','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const ok=(body:unknown,status=200):Outcome=>({body,status});
const fail=(error:string,status=400):Outcome=>ok({error},status);
const unavailable=()=>fail('This invite is unavailable or the game has expired.',404);
const respond=(o:Outcome)=>new Response(JSON.stringify(o.body),{status:o.status,headers});
function db(){if(!env.DB)throw new Error('The game is unavailable right now. Please try again shortly.');return env.DB;}
const nameTaken=()=>respond(fail('That game name is already taken. Try a different name.',409));
function code(){const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>chars[x%32]).join('');}
function readCode(s:unknown){const v=typeof s==='string'?s.toUpperCase().trim():'';if(!/^[A-Z2-9]{6}$/.test(v))throw new Error('Enter the six-character game code, or open an invite link.');return v;}
function gameView(g:StoredGame,id:string,expiresAt:number){return {...publicView(g,id),inviteKey:g.inviteKey??null,expiresAt};}
async function newLogin(g:StoredGame,chosen?:unknown){
  if(chosen!==undefined){const passcode=validatePlayerCode(chosen);return {passcode,loginHash:await hashSecret(`${g.authSalt}:${passcode}`)};}
  for(let i=0;i<50;i++){const passcode=String(randomInt(1000000)).padStart(6,'0');const loginHash=await hashSecret(`${g.authSalt}:${passcode}`);if(!g.players.some(p=>p.loginHash===loginHash))return {passcode,loginHash};}
  throw new Error('Could not create a player code. Try again.');
}
async function playerLogin(g:StoredGame,body:LoginInput,name:string,admin=false){
  if(body.passcode!==undefined&&body.passcode!=='')return chosenLogin(g,name,body.passcode);
  return newLogin(g,admin?body.adminPasscode:undefined);
}
async function expired(row:GameRow){
  if(row.expires_at>Date.now())return false;
  await db().prepare('DELETE FROM games WHERE code = ? AND expires_at <= ?').bind(row.code,Date.now()).run();return true;
}
async function update(gameCode:string,operation:(g:StoredGame,row:GameRow)=>Outcome|Promise<Outcome>){
  for(let attempt=0;attempt<12;attempt++){
    const row=await db().prepare('SELECT code, state, version, expires_at, invite_hash, notification_round FROM games WHERE code = ?').bind(gameCode).first<GameRow>();
    if(!row||await expired(row))return respond(unavailable());
    const g=JSON.parse(row.state);if(g.schemaVersion!==2)return respond(fail('This is an earlier prototype game. Please create a new game.',410));
    const result=await operation(g,row),state=JSON.stringify(g);if(state===row.state)return respond(result);
    const written=await saveGame(db(),row,g);
    if(written.changed){const response=respond(result);if(written.notify)response.headers.set('X-IPS-Dispatch','1');return response;}
  }return respond(fail('The game has changed. Please try again.',409));
}
async function tokenPlayer(req:Request,g:StoredGame){const token=req.headers.get('Authorization')?.replace(/^Bearer /,'');if(!token)return null;const digest=await hashSecret(token);return g.players.find(p=>p.tokenHashes?.includes(digest));}
async function matchingInvite(row:GameRow,key:unknown,byCode=false){if(key!==undefined&&key!==null&&key!=='')return validInviteKey(key)&&row.invite_hash===await hashSecret(key as string);return byCode||!row.invite_hash;}
export async function GET(req:Request){
  try{
    const query=new URL(req.url).searchParams;
    // Entry metadata contains no players, roles, ballots or credentials.
    // Explicit code mode also supports entering a shared code from the home hub.
    if(query.get('preview')==='1'){
      const key=query.get('invite');let row:GameRow|null;
      if(key){if(!validInviteKey(key))return respond(unavailable());row=await db().prepare('SELECT code, state, version, expires_at, invite_hash FROM games WHERE invite_hash = ?').bind(await hashSecret(key)).first<GameRow>();}
      else{const gameCode=readCode(query.get('code'));row=await db().prepare(query.get('access')==='code'?'SELECT code, state, version, expires_at, invite_hash FROM games WHERE code = ?':'SELECT code, state, version, expires_at, invite_hash FROM games WHERE code = ? AND invite_hash IS NULL').bind(gameCode).first<GameRow>();}
      if(!row||await expired(row))return respond(unavailable());const g=JSON.parse(row.state);
      if(g.schemaVersion!==2)return respond(unavailable());
      return respond(ok({name:g.name,code:row.code,expiresAt:row.expires_at,ended:g.phase==='ended'}));
    }
    const gameCode=readCode(query.get('code'));return await update(gameCode,async(g,row)=>{const p=await tokenPlayer(req,g);if(!p)return fail('Sign back in with your name and player code.',401);tick(g);return ok(gameView(g,p.id,row.expires_at));});
  }catch(e){return respond(fail(e instanceof Error?e.message:'Could not open the game. Please try again.'));}
}
export async function POST(req:Request){
  try{
    const origin=req.headers.get('Origin');if(origin&&origin!==new URL(req.url).origin)return respond(fail('Use the game website to make changes.',403));
    if(Number(req.headers.get('content-length'))>12000)return respond(fail('Request too large.',413));const raw=await req.text();if(raw.length>12000)return respond(fail('Request too large.',413));const body=JSON.parse(raw);
    if(body.type==='create'){
      const name=cleanPlayerName(body.name),gameName=cleanGameName(body.gameName),nameKey=displayNameKey(gameName);if(!displayNameKey(name)||!nameKey)return respond(fail('Enter your name and a name for the game.'));
      const roundMinutes=validateRoundMinutes(body.roundMinutes);if(body.adminPasscode!==undefined)validatePlayerCode(body.adminPasscode);
      await deleteExpiredGames(db());
      // Existing games may share names. Keep all of them playable and reserve
      // their names until the last copy expires. New games use the unique index.
      const legacy=await db().prepare("SELECT json_extract(state, '$.name') AS name FROM games WHERE name_key IS NULL").all<{name:string}>();
      if(legacy.results.some(row=>displayNameKey(row.name)===nameKey))return nameTaken();
      for(let i=0;i<5;i++){
        const gameCode=code(),token=crypto.randomUUID()+crypto.randomUUID(),inviteKey=makeInviteKey(),expiresAt=Date.now()+GAME_RETENTION_MS;
        const player={id:crypto.randomUUID(),name,tokenHashes:[await hashSecret(token)]};
        const g:StoredGame={...makeGame(gameCode,gameName,player,Date.now(),roundMinutes,body.gameType),authSalt:crypto.randomUUID(),inviteKey};
        const login=await playerLogin(g,body,name,true);g.players[0].loginHash=login.loginHash;if('loginVersion' in login&&typeof login.loginVersion==='number')g.players[0].loginVersion=login.loginVersion;
        const r=await db().prepare('INSERT OR IGNORE INTO games (code, state, version, expires_at, invite_hash, name_key) VALUES (?, ?, 0, ?, ?, ?)').bind(gameCode,JSON.stringify(g),expiresAt,await hashSecret(inviteKey),nameKey).run();
        if(r.meta.changes===1)return respond(ok({token,passcode:login.passcode,view:gameView(g,player.id,expiresAt)},201));
        if(await db().prepare('SELECT 1 FROM games WHERE name_key = ?').bind(nameKey).first())return nameTaken();
      }throw new Error('Could not create the game. Please try again.');
    }
    const gameCode=readCode(body.code);
    if(['notificationKey','notificationStatus','enableNotifications','disableNotifications','testNotification'].includes(body.type)){
      const row=await db().prepare('SELECT code, state, version, expires_at, invite_hash, notification_round FROM games WHERE code = ?').bind(gameCode).first<GameRow>();
      if(!row||await expired(row))return respond(unavailable());const g=JSON.parse(row.state),p=await tokenPlayer(req,g);
      if(!p)return respond(fail('Sign back in with your name and player code.',401));
      if(body.type==='notificationKey')return respond(ok({publicKey:(await pushKeys(db())).publicKey}));
      return respond(ok(await notificationAction(db(),g,p,body)));
    }
    if(body.type==='join'){
      const name=cleanPlayerName(body.name);if(!name)return respond(fail('Enter your name.'));const token=crypto.randomUUID()+crypto.randomUUID(),tokenHash=await hashSecret(token),id=crypto.randomUUID();
      return await update(gameCode,async(g,row)=>{if(!await matchingInvite(row,body.invite,body.access==='code'))return unavailable();tick(g);const login=await playerLogin(g,body,name);addPlayer(g,{id,name,loginHash:login.loginHash,...('loginVersion' in login?{loginVersion:login.loginVersion}:{}),tokenHashes:[tokenHash]});return ok({token,passcode:login.passcode,view:gameView(g,id,row.expires_at)});});
    }
    if(body.type==='login'){
      if(!validLoginCode(body.passcode))return respond(fail('Enter your four-digit player code.'));
      const address=req.headers.get('CF-Connecting-IP')||'local-preview';const clientKey=(await hashSecret(`${gameCode}:${address}`)).slice(0,24);
      return await update(gameCode,async(g,row)=>{
        if(!await matchingInvite(row,body.invite,body.access==='code'))return unavailable();
        const now=Date.now(),attempts=g.loginAttempts[clientKey];
        if(attempts?.blockedUntil>now)return fail('Too many incorrect codes. Please wait a minute and try again.',429);
        const p=await findLoginPlayer(g,body.name,body.passcode);
        if(!p){const record=!attempts||now-attempts.since>300000?{count:0,since:now,blockedUntil:0}:attempts;record.count++;if(record.count>=8){record.blockedUntil=now+60000;record.count=0;}g.loginAttempts[clientKey]=record;return fail('Check the game, your name and player code, then try again.',401);}
        delete g.loginAttempts[clientKey];const token=crypto.randomUUID()+crypto.randomUUID();p.tokenHashes=[...(p.tokenHashes||[]).slice(-4),await hashSecret(token)];p.left=false;tick(g);return ok({token,passcode:body.passcode,view:gameView(g,p.id,row.expires_at)});
      });
    }
    return await update(gameCode,async(g,row)=>{const p=await tokenPlayer(req,g);if(!p)return fail('Sign back in with your name and player code.',401);tick(g);const candidate=structuredClone(g);try{applyAction(candidate,p.id,body);}catch(e){return fail(e instanceof Error?e.message:'Could not save that change. Please try again.');}Object.assign(g,candidate);return ok(gameView(g,p.id,row.expires_at));});
  }catch(e){return respond(fail(e instanceof Error?e.message:'Could not save that change. Please try again.'));}
}
