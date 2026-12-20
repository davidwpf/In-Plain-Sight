// Local games, including ended games, retain their names until expiry.
export const testGameName=label=>crypto.randomUUID().slice(0,8)+' '+label.slice(0,31);
