import { useEffect, useState } from 'react';

/**
 * Site-wide keyboard support.
 *
 * The site was built mouse-first: cards are real <button>s, but plenty of
 * clickable <div>s, popups that only close from an on-screen ×, and menus that
 * only answered to arrow keys when they happened to focus themselves.
 *
 * This module installs one document-level layer that:
 *  - makes clickable non-button elements reachable with Tab and usable with
 *    Enter / Space,
 *  - closes the top-most popup with Escape,
 *  - moves focus with the arrow keys inside menus, lists, tabs and any
 *    container marked with data-kbnav,
 *  - never changes anything for touch users (nothing here runs on a tap).
 */

type El = HTMLElement;

const NATIVE_INTERACTIVE = /^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY|LABEL|OPTION)$/;
const TEXT_ENTRY = /^(INPUT|TEXTAREA|SELECT)$/;
const NAV_CONTAINER = '[role="menu"],[role="listbox"],[role="radiogroup"],[role="tablist"],[data-kbnav]';
const CLOSE_LABEL = /^(إغلاق|اغلاق|إلغاء|الغاء|إخفاء|اخفاء|close|dismiss|cancel|×|✕|✖|x)$/i;
const ENHANCED_FLAG = 'data-kb-enhanced';
const CLICKABLE_FLAG = 'data-kb-clickable';

export function isTextEntry(el: Element | null): boolean {
  if (!el) return false;
  const node = el as El;
  if (TEXT_ENTRY.test(node.tagName)) return true;
  if (node.isContentEditable) return true;
  return false;
}

function zIndexOf(el: El): number {
  const z = window.getComputedStyle(el).zIndex;
  const n = Number.parseInt(z, 10);
  return Number.isFinite(n) ? n : 0;
}

function isVisible(el: El): boolean {
  const cs = window.getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  if (Number.parseFloat(cs.opacity) === 0) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/** The top-most open popup / modal, if any. */
export function activeOverlay(): El | null {
  const candidates = Array.from(document.querySelectorAll<El>('[class*="fixed"][class*="inset-0"]'))
    .filter((el) => {
      if (el.id === 'root') return false;
      const cs = window.getComputedStyle(el);
      if (cs.pointerEvents === 'none') return false;
      if (zIndexOf(el) < 40) return false;
      return isVisible(el);
    })
    .sort((a, b) => zIndexOf(b) - zIndexOf(a));
  return candidates[0] ?? null;
}

export function isModalOpen(): boolean {
  return activeOverlay() !== null;
}

/** Close the top-most popup: its own close control first, then the backdrop. */
export function closeTopOverlay(): boolean {
  const overlay = activeOverlay();
  if (!overlay) return false;

  const controls = Array.from(overlay.querySelectorAll<El>('button,[role="button"],a[href]'));
  const explicit = controls.find((el) => {
    if (el.hasAttribute('disabled')) return false;
    const label = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim();
    return CLOSE_LABEL.test(label);
  });
  if (explicit) {
    explicit.click();
    return true;
  }

  overlay.click();
  return true;
}

function navItems(container: El): El[] {
  return Array.from(
    container.querySelectorAll<El>(
      'button:not([disabled]),a[href],[tabindex="0"],[role="menuitem"],[role="option"],[role="tab"],[role="radio"]'
    )
  ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex >= 0 && isVisible(el));
}

function moveFocusInContainer(event: KeyboardEvent, active: El): boolean {
  const container = active.closest<El>(NAV_CONTAINER);
  if (!container) return false;

  const items = navItems(container);
  if (items.length === 0) return false;
  const index = items.indexOf(active);

  if (event.key === 'Home' || event.key === 'End') {
    if (index === -1) return false;
    const target = event.key === 'Home' ? items[0] : items[items.length - 1];
    event.preventDefault();
    target.focus();
    return true;
  }

  if (
    event.key !== 'ArrowDown' &&
    event.key !== 'ArrowUp' &&
    event.key !== 'ArrowLeft' &&
    event.key !== 'ArrowRight'
  ) {
    return false;
  }
  if (index === -1) return false;

  const rtl = window.getComputedStyle(container).direction === 'rtl';
  let delta = 0;
  if (event.key === 'ArrowDown') delta = 1;
  else if (event.key === 'ArrowUp') delta = -1;
  else if (event.key === 'ArrowRight') delta = rtl ? -1 : 1;
  else if (event.key === 'ArrowLeft') delta = rtl ? 1 : -1;

  const next = items[(index + delta + items.length) % items.length];
  if (!next || next === active) return false;
  event.preventDefault();
  next.focus();
  return true;
}

function activateClickable(event: KeyboardEvent, active: El): boolean {
  if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return false;
  if (NATIVE_INTERACTIVE.test(active.tagName)) return false;
  if (!active.hasAttribute(CLICKABLE_FLAG)) return false;
  event.preventDefault();
  active.click();
  return true;
}

function enhanceElement(el: El): void {
  if (el.hasAttribute(ENHANCED_FLAG)) return;
  if (!(el instanceof HTMLElement)) return;
  const tag = el.tagName;
  if (NATIVE_INTERACTIVE.test(tag)) return;

  const cs = window.getComputedStyle(el);
  if (cs.pointerEvents === 'none') return;

  // Overlays / backdrops are not controls.
  if (el.matches('.fixed, [class*="inset-0"]')) return;

  // Already focusable or already given a role by the component.
  if (el.hasAttribute('tabindex') || el.hasAttribute('role') || el.hasAttribute('contenteditable')) {
    el.setAttribute(ENHANCED_FLAG, '1');
    return;
  }

  // Wrapper divs that only exist to hold real controls stay out of the tab order.
  if (el.querySelector('button,a[href],input,select,textarea,[tabindex="0"]')) {
    el.setAttribute(ENHANCED_FLAG, '1');
    return;
  }

  const name = (el.getAttribute('aria-label') || el.textContent || '').trim();
  if (!name) return;

  el.setAttribute('tabindex', '0');
  el.setAttribute('role', 'button');
  el.setAttribute(CLICKABLE_FLAG, '1');
  el.setAttribute(ENHANCED_FLAG, '1');
}

function enhanceTree(root: ParentNode): void {
  if (root instanceof HTMLElement && root.matches('[class*="cursor-pointer"],[data-kb-clickable]')) {
    enhanceElement(root);
  }
  root.querySelectorAll<El>('[class*="cursor-pointer"]').forEach(enhanceElement);
}

let installed = false;

export function installKeyboardSupport(): () => void {
  if (installed) return () => undefined;
  installed = true;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Escape') {
      if (closeTopOverlay()) {
        event.preventDefault();
      }
      return;
    }

    const active = document.activeElement as El | null;
    if (!active || active === document.body) return;
    if (isTextEntry(active)) return;

    if (activateClickable(event, active)) return;
    moveFocusInContainer(event, active);
  };

  document.addEventListener('keydown', onKeyDown);

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (node.nodeType === 1) enhanceTree(node as El);
      });
    }
  });

  const start = () => {
    enhanceTree(document.body);
    observer.observe(document.body, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  return () => {
    document.removeEventListener('keydown', onKeyDown);
    observer.disconnect();
    installed = false;
  };
}

/** True only on a desktop-sized screen with a real pointer (never on a phone). */
export function useDesktopKeyboard(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
    const update = () => setEnabled(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return enabled;
}
