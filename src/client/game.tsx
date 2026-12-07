import './index.css';

import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { showToast } from '@devvit/web/client';
import type { GameResponse } from '../shared/api';
import { fetchGame, submitWalk } from './lib/api';
import { PlayView } from './game/PlayView';
import { ResultsView } from './game/ResultsView';
import { Button, Wordmark } from './game/ui';

export const App = () => {
  const [game, setGame] = useState<GameResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [justFinished, setJustFinished] = useState(false);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    fetchGame()
      .then((g) => {
        if (alive) setGame(g);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : 'Could not load the meadow');
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  const finish = async (path: number[]) => {
    if (!game) return;
    setSaving(true);
    try {
      const res = await submitWalk(path);
      setJustFinished(true);
      setGame({ ...game, results: res.results, me: res.me });
      if (!res.saved) showToast('Your walk was not saved. Log in to keep your streak.');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not save your walk');
    } finally {
      setSaving(false);
    }
  };

  if (error) {
    return (
      <div className="tg-sky flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <Wordmark />
        <p className="text-sage">{error}</p>
        <Button onClick={retry}>Try again</Button>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="tg-sky flex h-full flex-col items-center justify-center gap-5" aria-busy="true">
        <Wordmark size="lg" />
        <div className="tg-skeleton h-72 w-56 rounded-3xl" />
        <p className="text-sm text-mist">Lighting the meadow…</p>
      </div>
    );
  }

  if (game.results) {
    const results = game.results;
    return (
      <ResultsView
        puzzle={game.puzzle}
        results={results}
        me={game.me}
        isToday={game.isToday}
        nextDayName={game.nextDayName}
        subreddit={game.subreddit}
        subscribed={game.subscribed}
        justFinished={justFinished}
        onCommented={() => setGame({ ...game, results: { ...results, mine: { ...results.mine, commented: true } } })}
        onSubscribed={() => setGame({ ...game, subscribed: true })}
      />
    );
  }

  return <PlayView puzzle={game.puzzle} isToday={game.isToday} saving={saving} onFinish={(p) => void finish(p)} />;
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
