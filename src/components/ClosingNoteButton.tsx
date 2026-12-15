export function ClosingNoteButton({ note, onClick }: { note: string; onClick: () => void }) {
  const hasNote = note.trim().length > 0;

  return (
    <button
      type="button"
      className={hasNote ? 'copy-badge-btn closing-note-present' : 'copy-badge-btn'}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      {hasNote ? 'CONTÉM OBSERVAÇÃO' : '+ Obs'}
    </button>
  );
}
