import React, { useLayoutEffect, useRef } from 'react';

export default function EditorDialog({ titleId, onCancel, children }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="card editor editor-dialog"
      aria-labelledby={titleId}
      onCancel={event => {
        event.preventDefault();
        onCancel();
      }}
    >
      {children}
    </dialog>
  );
}
