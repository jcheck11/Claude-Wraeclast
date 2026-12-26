import { useEffect } from 'react';
import { synth } from '../audio/synth';
import { useGame, type ModalId } from './store';
import { ArchiveModal } from './components/ArchiveModal';
import { cancelCardSelection, CombatArena } from './components/CombatArena';
import { DeckModal } from './components/DeckModal';
import { EventModal } from './components/EventModal';
import { GemBenchModal } from './components/GemBenchModal';
import { hideTip, TipLayer } from './components/kit';
import { MapView } from './components/MapView';
import { PassiveTreeModal } from './components/PassiveTreeModal';
import { RewardModal } from './components/RewardModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleSetup } from './components/TitleSetup';
import { TopHud } from './components/TopHud';
import { VictoryModal } from './components/VictoryModal';

const MODAL_KEYS: Record<string, ModalId> = { t: 'tree', g: 'bench', d: 'deck' };

function GlobalKeys() {
  useEffect(() => {
    const unlock = (): void => synth.unlock();
    const onKey = (e: KeyboardEvent): void => {
      synth.unlock();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      const { modal, inRun, setModal } = useGame.getState();
      if (e.key === 'Escape') {
        if (document.querySelector('[data-confirm]')) return; // the dialog's own buttons decide
        hideTip();
        if (modal) setModal(null);
        else if (!cancelCardSelection()) setModal('settings');
        return;
      }
      const id = MODAL_KEYS[e.key.toLowerCase()];
      if (typing || !inRun || !id) return;
      e.preventDefault();
      setModal(modal === id ? null : id);
    };
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', onKey);
    return () => { removeEventListener('pointerdown', unlock); removeEventListener('keydown', onKey); };
  }, []);
  return null;
}

export function App() {
  const shown = useGame((s) => s.shown);
  const modal = useGame((s) => s.modal);
  const toast = useGame((s) => s.toastText);
  const phase = shown?.phase;
  const act = shown?.act;
  useEffect(() => { synth.setAmbient(act ?? null); }, [act]);
  return (
    <div className="flex h-full min-w-[960px] flex-col">
      <GlobalKeys />
      {!shown && <TitleSetup />}
      {shown && (
        <>
          <TopHud run={shown} />
          <main className="relative min-h-0 flex-1">
            {phase === 'combat' && shown.combat ? <CombatArena run={shown} /> : <MapView run={shown} />}
            {(phase === 'reward' || phase === 'treasure') && <RewardModal run={shown} />}
            {(phase === 'ancient_intro' || phase === 'event' || phase === 'campfire' || phase === 'merchant') && <EventModal run={shown} />}
            {(phase === 'victory' || phase === 'game_over' || phase === 'endless_choice') && <VictoryModal run={shown} />}
          </main>
        </>
      )}
      {shown && modal === 'tree' && <PassiveTreeModal run={shown} />}
      {shown && modal === 'bench' && <GemBenchModal run={shown} />}
      {shown && modal === 'deck' && <DeckModal run={shown} />}
      {modal === 'archive' && <ArchiveModal />}
      {modal === 'settings' && <SettingsModal />}
      {toast && <div role="status" className="panel anim-rise fixed left-1/2 top-[66px] z-[90] max-w-[560px] -translate-x-1/2 border-gold px-5 py-3 font-semibold">{toast}</div>}
      <TipLayer />
    </div>
  );
}
