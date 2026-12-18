export const initials=(name:string)=>name.split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase();
export const timeLeft=(end:number|null,now:number)=>{const seconds=Math.max(0,Math.ceil(((end??now)-now)/1000));return `${Math.floor(seconds/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`;};
