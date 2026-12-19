export const initials=(name:string)=>name.split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase();
export function timeLeft(end:number|null,now:number){
  const seconds=Math.max(0,Math.ceil(((end??now)-now)/1000));
  const pair=(value:number)=>String(value).padStart(2,'0');
  const hours=Math.floor(seconds/3600);
  return (hours?hours+':':'')+pair(Math.floor(seconds/60)%60)+':'+pair(seconds%60);
}
