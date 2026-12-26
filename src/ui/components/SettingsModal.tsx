import { useState } from 'react';
import { synth, type AudioSettings } from '../../audio/synth';
import { useGame } from '../store';
import { Btn, Confirm, Modal } from './kit';
import { SpeedToggle } from './TopHud';

const KEYS: [string, string][] = [['1 to 9', 'Select or play a card'], ['E', 'End turn'], ['R', 'Dodge Roll'], ['Tab', 'Swap Weapon Set'], ['Q / W', 'Life / Utility Flask'], ['T', 'Passive tree'], ['G', 'Gem and Crafting Bench'], ['D', 'Deck'], ['Esc', 'Close, or open Settings']];
/** Hosts that show the game inside a frame block downloads, so only offer them on a page of our own. */
const EMBEDDED = window.self !== window.top;

export function SettingsModal() {
  const { setModal, exportSave, importSave, inRun, run, toTitle, dispatch, resetProfile, toast } = useGame();
  const [audio, setAudio] = useState<AudioSettings>(synth.settings);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<'abandon' | 'reset' | 'import' | null>(null);
  const patch = (p: Partial<AudioSettings>): void => { synth.update(p); setAudio(synth.settings); };
  const download = (): void => {
    const url = URL.createObjectURL(new Blob([exportSave()], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'wraeclast-spire-save.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = async (): Promise<void> => {
    const json = exportSave();
    setText(json);
    setError(null);
    try {
      await navigator.clipboard.writeText(json);
      toast('Save copied.');
    } catch {
      toast('Copying was blocked. Select the text below instead.');
    }
  };
  const doImport = (): void => {
    setAsk(null);
    const why = importSave(text);
    setError(why);
    if (!why) toast('Save imported.');
  };
  return (
    <Modal title="Settings" onClose={() => setModal(null)} width="min(860px, 96vw)">
      <div className="grid grid-cols-2 gap-8 p-6">
        <div className="flex flex-col gap-6">
          <section><h3 className="mb-2 font-bold">Game speed</h3><SpeedToggle /></section>
          <section className="flex flex-col gap-3">
            <h3 className="font-bold">Sound</h3>
            {([['masterVolume', 'Master'], ['sfxVolume', 'Effects'], ['ambientVolume', 'Ambience']] as const).map(([k, label]) => (
              <label key={k} className="grid grid-cols-[80px_1fr_40px] items-center gap-3"><span className="text-ash">{label}</span><input type="range" min={0} max={1} step={0.05} value={audio[k]} onChange={(e) => patch({ [k]: Number(e.target.value) })} style={{ accentColor: '#d0a448' }} /><span className="num text-right text-[12px]">{Math.round(audio[k] * 100)}</span></label>
            ))}
            <label className="flex items-center gap-2"><input type="checkbox" checked={audio.muted} onChange={(e) => patch({ muted: e.target.checked })} style={{ accentColor: '#d0a448' }} />Mute everything</label>
          </section>
          <section><h3 className="mb-2 font-bold">Shortcuts</h3><dl className="grid grid-cols-[78px_1fr] gap-x-3 gap-y-1 text-[13px]">{KEYS.map(([k, d]) => <div key={k} className="contents"><dt className="num font-bold text-gold">{k}</dt><dd className="text-ash">{d}</dd></div>)}</dl></section>
        </div>
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-2">
            <h3 className="font-bold">Save data</h3>
            <p className="text-[13px] text-ash">The game saves in this browser after every action. Export a copy to back it up or move it.</p>
            <div className="flex flex-wrap gap-2">{!EMBEDDED && <Btn onClick={download}>Export to file</Btn>}<Btn data-copy-save onClick={() => void copy()}>Copy save</Btn><Btn data-export-text onClick={() => { setText(exportSave()); setError(null); }}>Show as text</Btn><label className="btn cursor-pointer">Open file<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void e.target.files?.[0]?.text().then((x) => { setText(x); setError(null); }); e.target.value = ''; }} /></label></div>
            <textarea data-save-text className="field num h-[110px] resize-none text-[11px]" aria-label="Save data as JSON" placeholder="Paste exported JSON here" value={text} onChange={(e) => { setText(e.target.value); setError(null); }} />
            {error && <p role="alert" className="text-[#ff958a]">{error}</p>}
            <Btn data-import disabled={!text.trim()} onClick={() => setAsk('import')}>Import this save</Btn>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="font-bold">Run</h3>
            {inRun && <Btn data-to-title onClick={toTitle}>Save and return to title</Btn>}
            {inRun && run && run.phase !== 'game_over' && <Btn onClick={() => setAsk('abandon')}>End this run</Btn>}
            <Btn onClick={() => setAsk('reset')}>Reset all progress</Btn>
          </section>
        </div>
      </div>
      {ask === 'import' && <Confirm title="Replace your current save?" body="Your profile and any run in progress will be overwritten by this data." yes="Replace" onNo={() => setAsk(null)} onYes={doImport} />}
      {ask === 'abandon' && <Confirm title="End this run?" body="You keep the Atlas Shards earned so far. The run cannot be resumed." yes="End run" onNo={() => setAsk(null)} onYes={() => { setAsk(null); setModal(null); dispatch({ type: 'CONCLUDE_RUN' }); }} />}
      {ask === 'reset' && <Confirm title="Erase everything?" body="Shards, tiers, Ascendancy points, Archive unlocks and the current run will be deleted from this browser." yes="Erase" onNo={() => setAsk(null)} onYes={() => { setAsk(null); resetProfile(); }} />}
    </Modal>
  );
}
