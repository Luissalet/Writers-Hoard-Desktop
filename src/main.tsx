import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import {ensureLocalRuntimeTools} from './engines/local/bootstrap'
import { installFamilyGestures } from './services/familyGestures/install'
import { installMenus } from './components/common/menus';

// AI bridge: only the desktop shell has one, and only this window serves it.
// Loaded dynamically so its tool table stays out of the entry chunk (the
// bundle budget gate watches that one), and at module scope rather than in an
// effect so StrictMode cannot wire the IPC listener twice.
async function mountWriter(){
await ensureLocalRuntimeTools();
if (typeof window !== 'undefined' && window.electronAPI?.aiBridge) {
  void import('./services/aiBridge/dispatch')
}
if (window.electronAPI) installFamilyGestures()


installMenus();
// What was left for tonight with nobody there to take it goes along as soon as there is.
setTimeout(() => { void import('./services/marginOrders/orders').then(orders => orders.keepTakingAlong()); }, 8000);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

}
void mountWriter();
