const $ = (selector) => document.querySelector(selector);

/** Same-URL panel stack. The AR scene is never part of panel lifecycle. */
export function createPanelManager({ onDetailClose, onFlowChange, onClose }) {
  const stack = [];
  const originalTitle = document.title;
  history.replaceState({ immersiveRoot:true, immersiveDepth:0 }, '');

  function syncLayers() {
    stack.forEach((entry, index) => {
      const element = document.getElementById(entry.id);
      if (!element) return;
      element.style.zIndex = String(50 + index * 10);
      const isTop = index === stack.length - 1;
      element.inert = !isTop;
      element.setAttribute('aria-hidden', String(!isTop));
    });
    for (const button of document.querySelectorAll('[data-open-panel]')) {
      button.setAttribute('aria-pressed', String(stack.some((entry) => entry.id === button.dataset.openPanel)));
    }
  }

  function open(id, { existing = false, flow = null } = {}) {
    const element = document.getElementById(id);
    if (!element || stack.at(-1)?.id === id) return;
    const previousIndex = stack.findIndex((entry) => entry.id === id);
    if (previousIndex >= 0) return;
    const opener = document.activeElement;
    stack.push({ id, existing, opener });
    if (!existing) {
      element.hidden = false;
      element.classList.remove('is-closing');
      requestAnimationFrame(() => element.classList.add('is-visible'));
    }
    history.pushState({ immersivePanel:id, immersiveDepth:stack.length }, '');
    syncLayers();
    onFlowChange?.(flow || element.querySelector('h2')?.textContent || 'AR 体验');
  }

  /** 摘除栈中任意一层的面板条目，并同步层级、关闭回调与 inert 状态。 */
  function removeEntry(index) {
    const entry = stack.splice(index, 1)[0];
    if (!entry) return null;
    const element = document.getElementById(entry.id);
    if (entry.existing) onDetailClose?.();
    else if (element) {
      element.classList.remove('is-visible');
      element.classList.add('is-closing');
      setTimeout(() => {
        if (!stack.some((item) => item.id === entry.id)) {
          element.hidden = true;
          element.classList.remove('is-closing');
        }
      }, 130);
    }
    // 已出栈的面板不再参与层级控制，避免残留 inert 造成无法点击。
    if (element) element.inert = false;
    syncLayers();
    onClose?.(entry.id);
    return entry;
  }

  function removeTop() {
    const entry = stack.at(-1);
    if (!entry) return;
    removeEntry(stack.length - 1);
    const top = stack.at(-1);
    const focusTarget = entry.opener?.isConnected ? entry.opener : top?.opener;
    if (focusTarget?.isConnected) focusTarget.focus({ preventScroll:true });
    onFlowChange?.(top ? document.getElementById(top.id)?.querySelector('h2')?.textContent : '自由探索');
  }

  function closeTop() {
    if (!stack.length) return false;
    if ((history.state?.immersiveDepth || 0) >= stack.length && history.state?.immersiveDepth > 0) history.back();
    else removeTop();
    return true;
  }

  function closeAll() {
    if (!stack.length) return;
    const depth = history.state?.immersiveDepth || 0;
    if (depth > 0) history.go(-depth);
    else while (stack.length) removeTop();
  }

  function closeExisting(id) {
    const index = stack.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    if (index === stack.length - 1) { closeTop(); return; }
    // 面板不在栈顶：直接摘除该条目，避免留下幽灵条目锁死手势与逐层返回。
    removeEntry(index);
    // 历史条目里仍留着被关闭面板的层级标识，用当前栈重写深度，保证返回键仍逐层返回。
    history.replaceState({ immersivePanel:stack.at(-1)?.id || null, immersiveDepth:stack.length }, '');
    const top = stack.at(-1);
    const focusTarget = top?.opener;
    if (focusTarget?.isConnected) focusTarget.focus({ preventScroll:true });
    onFlowChange?.(top ? document.getElementById(top.id)?.querySelector('h2')?.textContent : '自由探索');
  }

  addEventListener('popstate', () => {
    const state = history.state || {};
    let depth = Math.max(0, Number(state.immersiveDepth) || 0);
    const panelId = state.immersivePanel || null;
    // 历史里残留的层级（对应面板已在中途关闭）会让深度偏大一层，按当前栈修正后再逐层关闭。
    if (depth > 0 && panelId && !stack.some((entry) => entry.id === panelId) && stack.length >= depth) depth -= 1;
    while (stack.length > depth) removeTop();
    document.title = originalTitle;
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !stack.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeTop();
  }, true);

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-close-panel]');
    if (!trigger) return;
    const panel = trigger.closest('.immersive-panel');
    if (panel && stack.at(-1)?.id === panel.id) closeTop();
  });

  return {
    open,
    closeTop, closeAll,
    closeExisting,
    isOpen:(id) => stack.some((entry) => entry.id === id),
    get top() { return stack.at(-1)?.id || null; },
    get depth() { return stack.length; },
    debug:() => ({ stack:stack.map((entry) => entry.id), depth:stack.length, historyDepth:history.state?.immersiveDepth || 0 }),
  };
}
