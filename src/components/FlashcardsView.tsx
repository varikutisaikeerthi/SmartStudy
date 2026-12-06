import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, ChevronLeft, ChevronRight, Plus, RotateCw, Trash2 } from 'lucide-react';
import type { Flashcard, FlashcardDeck, Subject } from '../types';

interface FlashcardsViewProps {
  decks: FlashcardDeck[];
  flashcards: Flashcard[];
  subjects: Subject[];
  onCreateDeck: (payload: { title: string; description: string; subject_id: string | null }) => Promise<FlashcardDeck>;
  onDeleteDeck: (id: string) => Promise<void>;
  onCreateCard: (deckId: string, payload: { front: string; back: string }) => Promise<void>;
  onUpdateCard: (id: string, payload: { mastered?: boolean; increment_review?: boolean }) => Promise<void>;
  onDeleteCard: (id: string) => Promise<void>;
}

export function FlashcardsView({
  decks,
  flashcards,
  subjects,
  onCreateDeck,
  onDeleteDeck,
  onCreateCard,
  onUpdateCard,
  onDeleteCard,
}: FlashcardsViewProps) {
  const [selectedDeckId, setSelectedDeckId] = useState<string>(decks[0]?.id || '');
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const [showNewDeck, setShowNewDeck] = useState(false);
  const [deckTitle, setDeckTitle] = useState('');
  const [deckDesc, setDeckDesc] = useState('');
  const [deckSubjectId, setDeckSubjectId] = useState(subjects[0]?.id || '');
  const [savingDeck, setSavingDeck] = useState(false);

  const [showNewCard, setShowNewCard] = useState(false);
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [savingCard, setSavingCard] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if ((!selectedDeckId || !decks.some((d) => d.id === selectedDeckId)) && decks.length > 0) {
      setSelectedDeckId(decks[0].id);
      setCardIndex(0);
      setIsFlipped(false);
    }
  }, [decks, selectedDeckId]);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) || null,
    [decks, selectedDeckId],
  );

  const deckCards = useMemo(
    () => flashcards.filter((c) => c.deck_id === selectedDeckId),
    [flashcards, selectedDeckId],
  );

  useEffect(() => {
    if (cardIndex >= deckCards.length && deckCards.length > 0) {
      setCardIndex(deckCards.length - 1);
    } else if (deckCards.length === 0) {
      setCardIndex(0);
    }
    setIsFlipped(false);
  }, [deckCards.length, selectedDeckId]);

  const activeCard = deckCards[cardIndex] || null;
  const masteredCount = deckCards.filter((c) => c.mastered).length;

  const handleSelectDeck = (id: string) => {
    setSelectedDeckId(id);
    setCardIndex(0);
    setIsFlipped(false);
    setError(null);
  };

  const handleCreateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!deckTitle.trim()) {
      setError('Please enter a deck title.');
      return;
    }
    setSavingDeck(true);
    try {
      const created = await onCreateDeck({
        title: deckTitle.trim(),
        description: deckDesc.trim(),
        subject_id: deckSubjectId || null,
      });
      setDeckTitle('');
      setDeckDesc('');
      setShowNewDeck(false);
      handleSelectDeck(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create deck.');
    } finally {
      setSavingDeck(false);
    }
  };

  const handleCreateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeck) return;
    setError(null);
    if (!cardFront.trim() || !cardBack.trim()) {
      setError('Please enter both front and back text for the flashcard.');
      return;
    }
    setSavingCard(true);
    try {
      await onCreateCard(activeDeck.id, {
        front: cardFront.trim(),
        back: cardBack.trim(),
      });
      setCardFront('');
      setCardBack('');
      setShowNewCard(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add flashcard.');
    } finally {
      setSavingCard(false);
    }
  };

  const handleReview = async (mastered: boolean) => {
    if (!activeCard) return;
    await onUpdateCard(activeCard.id, { mastered, increment_review: true });
    setIsFlipped(false);
    if (cardIndex < deckCards.length - 1) {
      setCardIndex((prev) => prev + 1);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Flashcards
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Active recall decks organized by your study subjects.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewDeck((prev) => !prev)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New Deck</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {showNewDeck && (
        <form
          onSubmit={handleCreateDeck}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
        >
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Create Flashcard Deck
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="deck-title" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Deck Title
              </label>
              <input
                id="deck-title"
                type="text"
                maxLength={80}
                value={deckTitle}
                onChange={(e) => setDeckTitle(e.target.value)}
                placeholder="Organic Chemistry Functional Groups"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label htmlFor="deck-subject" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Subject
              </label>
              <select
                id="deck-subject"
                value={deckSubjectId}
                onChange={(e) => setDeckSubjectId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="">General</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="deck-desc" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Short Note
              </label>
              <input
                id="deck-desc"
                type="text"
                maxLength={200}
                value={deckDesc}
                onChange={(e) => setDeckDesc(e.target.value)}
                placeholder="Midterm review terms"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewDeck(false)}
              className="min-h-[42px] px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingDeck}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              {savingDeck ? 'Creating...' : 'Create Deck'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Deck Selector Sidebar */}
        <aside className="lg:col-span-4 space-y-3">
          {decks.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No flashcard decks yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Create a deck to start studying key concepts.
              </p>
            </div>
          ) : (
            decks.map((deck) => {
              const cards = flashcards.filter((c) => c.deck_id === deck.id);
              const mastered = cards.filter((c) => c.mastered).length;
              const subj = subjects.find((s) => s.id === deck.subject_id);
              const isSelected = deck.id === selectedDeckId;

              return (
                <div
                  key={deck.id}
                  className={`rounded-2xl border p-4 transition-colors ${
                    isSelected
                      ? 'bg-white dark:bg-slate-900 border-blue-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectDeck(deck.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <p className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {deck.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                        {subj ? subj.name : 'General'} · {mastered}/{cards.length} mastered
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDeck(deck.id)}
                      aria-label={`Delete deck ${deck.title}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </aside>

        {/* Active Study Deck Area */}
        <section className="lg:col-span-8 space-y-5">
          {activeDeck ? (
            <>
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {activeDeck.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {deckCards.length === 0
                        ? 'No cards in this deck yet'
                        : `Card ${cardIndex + 1} of ${deckCards.length} · ${masteredCount} mastered`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewCard((prev) => !prev)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Card</span>
                  </button>
                </div>

                {showNewCard && (
                  <form
                    onSubmit={handleCreateCard}
                    className="mb-6 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
                  >
                    <div>
                      <label htmlFor="card-front" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Front (Question or Term)
                      </label>
                      <input
                        id="card-front"
                        type="text"
                        maxLength={400}
                        value={cardFront}
                        onChange={(e) => setCardFront(e.target.value)}
                        placeholder="What is the Fundamental Theorem of Calculus?"
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="card-back" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Back (Answer or Explanation)
                      </label>
                      <textarea
                        id="card-back"
                        rows={2}
                        maxLength={800}
                        value={cardBack}
                        onChange={(e) => setCardBack(e.target.value)}
                        placeholder="Connects differentiation and integration..."
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowNewCard(false)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingCard}
                        className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {savingCard ? 'Adding...' : 'Save Card'}
                      </button>
                    </div>
                  </form>
                )}

                {activeCard ? (
                  <div className="space-y-6">
                    {/* 3D Flip Card */}
                    <div className="perspective-1000">
                      <button
                        type="button"
                        onClick={() => setIsFlipped((prev) => !prev)}
                        className="w-full min-h-[240px] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-2xl"
                        aria-label={isFlipped ? 'Show card question' : 'Flip card to reveal answer'}
                      >
                        <div
                          className={`relative w-full min-h-[240px] transition-transform duration-500 preserve-3d ${
                            isFlipped ? 'rotate-y-180' : ''
                          }`}
                        >
                          {/* Front */}
                          <div className="absolute inset-0 backface-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-6 sm:p-8 flex flex-col justify-between">
                            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                              <span>Front · Question</span>
                              <span className="inline-flex items-center gap-1">
                                <RotateCw className="w-3.5 h-3.5" />
                                Click to flip
                              </span>
                            </div>
                            <p className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white text-center my-auto px-2">
                              {activeCard.front}
                            </p>
                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                              <span>{activeCard.mastered ? 'Mastered' : 'In Review'}</span>
                              <span className="tabular-nums">Reviewed {activeCard.review_count} times</span>
                            </div>
                          </div>

                          {/* Back */}
                          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 p-6 sm:p-8 flex flex-col justify-between">
                            <div className="flex items-center justify-between text-xs font-medium text-blue-700 dark:text-blue-300">
                              <span>Back · Answer</span>
                              <span className="inline-flex items-center gap-1">
                                <RotateCw className="w-3.5 h-3.5" />
                                Click to flip back
                              </span>
                            </div>
                            <p className="text-base sm:text-lg font-medium text-slate-900 dark:text-white text-center my-auto px-2 leading-relaxed">
                              {activeCard.back}
                            </p>
                            <div className="text-xs text-blue-700 dark:text-blue-300 text-center">
                              Rate your recall below
                            </div>
                          </div>
                        </div>
                      </button>
                    </div>

                    {/* Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={cardIndex === 0}
                          onClick={() => {
                            setIsFlipped(false);
                            setCardIndex((prev) => Math.max(0, prev - 1));
                          }}
                          aria-label="Previous card"
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          disabled={cardIndex >= deckCards.length - 1}
                          onClick={() => {
                            setIsFlipped(false);
                            setCardIndex((prev) => Math.min(deckCards.length - 1, prev + 1));
                          }}
                          aria-label="Next card"
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleReview(false)}
                          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Needs Review
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReview(true)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Check className="w-4 h-4" />
                          <span>Mastered</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-center">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      This deck has no cards yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Click &quot;Add Card&quot; above to add your first question and answer.
                    </p>
                  </div>
                )}
              </div>

              {/* Card List inside Deck */}
              {deckCards.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                      All Cards in Deck
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {deckCards.map((c, idx) => (
                      <div key={c.id} className="px-5 py-3 flex items-center justify-between gap-4">
                        <button
                          type="button"
                          onClick={() => {
                            setCardIndex(idx);
                            setIsFlipped(false);
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                            {c.front}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {c.back} · {c.mastered ? 'Mastered' : 'Learning'}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCard(c.id)}
                          aria-label="Delete flashcard"
                          className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
