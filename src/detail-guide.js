const STATUS_LABELS = {
  basic: '展品外观',
  partial: '细节观察',
  placeholder: '展品观察',
  'design-note': '文创设计',
};

/** A single non-modal explanation panel shared by the product and AR pages. */
export function createDetailGuide({ onReset, onShow, onHide }) {
  const panel = document.querySelector('#detail-panel');
  const overall = document.querySelector('#overall-view');
  const closeButton = document.querySelector('#detail-close');
  let active = null;
  let trigger = null;

  function show(hotspot, sourceButton) {
    active = hotspot;
    trigger = sourceButton || trigger;
    document.querySelector('#detail-title').textContent = hotspot.label;
    document.querySelector('#detail-knowledge').textContent = hotspot.knowledge;
    document.querySelector('#detail-design').textContent = hotspot.design;
    document.querySelector('#detail-source').textContent = STATUS_LABELS[hotspot.sourceStatus] || '资料说明';
    document.querySelector('#detail-source').dataset.status = hotspot.sourceStatus;
    panel.hidden = false;
    overall.hidden = false;
    document.body.classList.add('has-detail');
    panel.setAttribute('aria-hidden', 'false');
    onShow?.(hotspot);
  }

  function hide({ restoreFocus = false } = {}) {
    const wasVisible = !panel.hidden;
    panel.hidden = true;
    panel.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-detail');
    if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll:true });
    if (wasVisible) onHide?.();
  }

  function clear() {
    active = null;
    trigger = null;
    overall.hidden = true;
    hide();
  }

  function reset() {
    const previousTrigger = trigger;
    clear();
    onReset?.();
    if (previousTrigger?.isConnected) previousTrigger.focus({ preventScroll:true });
  }

  closeButton.addEventListener('click', () => hide({ restoreFocus:true }));
  for (const button of document.querySelectorAll('[data-reset-view]')) button.addEventListener('click', reset);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !active) return;
    if (!panel.hidden) hide({ restoreFocus:true });
    else reset();
  });

  return {
    show,
    clear,
    reset,
    get active() { return active; },
    get panelVisible() { return !panel.hidden; },
  };
}
