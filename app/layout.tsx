import type {Metadata} from 'next';
import './globals.css';
import './typography.css';
export const metadata:Metadata={title:'Kill in Plain Sight',manifest:'/manifest.webmanifest',appleWebApp:{capable:true,title:'Kill in Plain Sight',statusBarStyle:'default'},description:'Trust no one. Suspect everyone. A small favour could be a murder attempt. An innocent gesture could be a secret signal. Killers carry out secret tasks while Innocents try to uncover them. Play with friends and family at a get-together, over an evening or across a weekend.',icons:{icon:'/favicon.svg?v=4',apple:[{url:'/apple-touch-icon.png?v=4',sizes:'180x180',type:'image/png'}]}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
