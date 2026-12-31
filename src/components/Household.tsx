import { useState } from 'react';
import {
  createHousehold, getHouseholdCode, getHouseholdLink, getInvitation, hasDifferentInvitation, hasLocalPlanning, joinHousehold
} from '../data/store';

interface Props {
  existing: boolean;
  onReady: () => void;
  onBack?: () => void;
}

export default function Household({ existing, onReady, onBack }: Props) {
  const [joining, setJoining] = useState(Boolean(getInvitation()) && (!existing || hasDifferentInvitation()));
  const [input, setInput] = useState(getInvitation());
  const [merge, setMerge] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const offerMerge = existing || hasLocalPlanning();

  async function create() {
    setBusy(true);
    setMessage('');
    try {
      await createHousehold();
      onReady();
    } catch {
      setMessage('Impossible de créer le foyer. Vérifiez votre connexion et réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    if (existing && !window.confirm('Changer de foyer ? Vos données actuelles resteront dans l’ancien foyer.')) return;
    setBusy(true);
    setMessage('');
    try {
      await joinHousehold(input, offerMerge && merge);
      onReady();
    } catch (error) {
      setMessage(error instanceof Error && (error.message.includes('invalide') || error.message.includes('introuvable'))
        ? error.message : 'Impossible de rejoindre ce foyer. Vérifiez votre connexion et réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    const url = getHouseholdLink();
    try {
      if (navigator.share) await navigator.share({ title: 'Notre foyer Cuisine', url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage('Lien copié !');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setMessage(`Impossible de partager automatiquement. Copiez ce lien : ${url}`);
    }
  }

  return (
    <section>
      <h1>{existing ? 'Paramètres' : 'Bienvenue dans Cuisine'}</h1>
      {existing ? <>
        {hasDifferentInvitation() && <p>Un lien vers un autre foyer a été ouvert. Vous pouvez choisir de le rejoindre ci-dessous.</p>}
        <p className="intro">Partagez ce code pour retrouver vos repas et vos courses sur un autre téléphone.</p>
        <p className="household-code">{getHouseholdCode() || 'Code indisponible hors connexion'}</p>
        <div className="household-actions">
          <button type="button" className="primary-button" disabled={!getHouseholdCode()} onClick={() => void share()}>Partager</button>
          <button type="button" className="secondary-button" onClick={() => { setJoining(true); setMessage(''); }}>
            Changer de foyer
          </button>
        </div>
        <p className="note">Toute personne possédant ce code peut accéder au foyer. Partagez-le uniquement avec une personne de confiance.</p>
      </> : <>
        <p className="intro">Créez un foyer ou rejoignez celui de votre famille.</p>
        <div className="household-actions">
          <button type="button" className="primary-button" disabled={busy} onClick={() => void create()}>Créer un nouveau foyer</button>
          <button type="button" className="secondary-button" onClick={() => setJoining(true)}>Rejoindre un foyer</button>
        </div>
      </>}
      {joining && <form className="household-join" onSubmit={(event) => { event.preventDefault(); void join(); }}>
        <label htmlFor="household-input">Code ou lien du foyer</label>
        <input id="household-input" className="search" value={input} onChange={(event) => setInput(event.target.value)}
          autoCapitalize="characters" autoCorrect="off" placeholder="K7P-2QX" required />
        {offerMerge && <label className="household-merge">
          <input type="checkbox" checked={merge} onChange={(event) => setMerge(event.target.checked)} />
          Ajouter mes repas prévus et mes courses à ce foyer
        </label>}
        <button type="submit" className="primary-button" disabled={busy}>Rejoindre</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => setJoining(false)}>Annuler</button>
      </form>}
      {message && <p role="status">{message}</p>}
      {existing && <button type="button" className="secondary-button" disabled={busy} onClick={onBack}>Retour</button>}
    </section>
  );
}
