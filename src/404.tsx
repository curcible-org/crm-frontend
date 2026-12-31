// The web server shows this for an address that is not the app's. Inside the app a wrong page is answered by main.tsx.
import { createRoot } from 'react-dom/client';
import { Trouble } from './app/trouble.tsx';
import './app/all.css';

createRoot(document.getElementById('root')!).render(<main className="alone"><Trouble whole kind="lost" title="Page not found" acts={<a className="btn main" href="/">Go to Wayland</a>}>The address may have a mistake in it, or the page has moved.</Trouble></main>);
