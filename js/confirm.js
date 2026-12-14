/* 삭제 확인 팝업 — <dialog> 기반으로 매 삭제마다 한 번씩 확인합니다. */

export function createConfirm({ dialog, title, message, note, accept }) {
  let pending = null;

  dialog.addEventListener('close', () => {
    const resolve = pending;
    pending = null;
    if (resolve) resolve(dialog.returnValue === 'confirm');
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close('cancel');
  });

  return {
    /**
     * @param {{titleText?: string, messageText: string, noteText?: string, acceptLabel?: string}} options
     * @returns {Promise<boolean>}
     */
    ask({ titleText, messageText, noteText = '', acceptLabel = '삭제' }) {
      if (typeof dialog.showModal !== 'function') {
        return Promise.resolve(window.confirm(messageText));
      }
      if (dialog.open) dialog.close('cancel');

      title.textContent = titleText || '작품을 삭제할까요?';
      message.textContent = messageText;
      note.textContent = noteText;
      note.hidden = !noteText;
      accept.textContent = acceptLabel;
      dialog.returnValue = 'cancel';

      return new Promise((resolve) => {
        pending = resolve;
        dialog.showModal();
        const cancel = dialog.querySelector('button[value="cancel"]');
        (cancel || accept).focus();
      });
    },
  };
}
