import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GameRecord } from '../../logic';
import { buildStory, storyText } from '../../logic';
import { ScrollIcon } from '../art/icons';

/** Racconto della partita su una pergamena, con condivisione. */
export function StorySheet({ record, onClose }: { record: GameRecord; onClose: () => void }) {
  const story = useMemo(() => buildStory(record), [record]);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const share = async () => {
    const text = storyText(story);
    try {
      if (navigator.share) {
        await navigator.share({ title: story.title, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setNote('Racconto copiato: incollalo dove vuoi.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setNote('Condivisione non riuscita.');
    }
  };

  let delay = 0;
  const next = () => ({ animationDelay: `${(delay += 70)}ms` });

  const sheet = (
    <div className="story-backdrop" role="dialog" aria-modal="true" aria-label={story.title} onClick={onClose}>
      <article className="story" onClick={(e) => e.stopPropagation()}>
        <header className="story-head">
          <ScrollIcon size={30} />
          <h2>{story.title}</h2>
        </header>
        <div className="story-body">
          <p className="story-intro" style={next()}>
            {story.intro}
          </p>
          {story.chapters.map((c) => (
            <section key={c.title} className={`story-ch ${c.title.startsWith('Notte') ? 'ch-night' : 'ch-day'}`} style={next()}>
              <h3>{c.title}</h3>
              {c.lines.map((l, i) => (
                <p key={i}>{l}</p>
              ))}
            </section>
          ))}
          <p className="story-end" style={next()}>
            {story.ending}
          </p>
          <section className="story-cast" style={next()}>
            <h3>Chi era chi</h3>
            <ul>
              {story.cast.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <p className="small">† = eliminato</p>
          </section>
        </div>
        {note && <p className="story-note">{note}</p>}
        <footer className="story-actions">
          <button className="btn ghost" onClick={onClose}>
            Chiudi
          </button>
          <button className="btn primary" onClick={share}>
            Condividi
          </button>
        </footer>
      </article>
    </div>
  );
  const host = document.querySelector('.app') ?? document.body;
  return createPortal(sheet, host);
}
