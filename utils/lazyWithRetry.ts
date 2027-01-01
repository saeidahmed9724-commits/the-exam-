import React from 'react';

/**
 * Code-split screens and the deploy problem.
 *
 * Every push gives the chunks new file names, so a student who still has the
 * old page open asks for a chunk that no longer exists and the import fails —
 * which used to replace the whole app with «حدث خطأ غير متوقع» and a reload
 * button. That is what students saw every time content was edited.
 *
 * This wrapper retries the import once, and if the file is really gone it
 * quietly reloads the page once to pick up the new build — except while an
 * exam is running, where nothing is forced: the exam keeps what it loaded and
 * only the screen that needed the missing file shows a small note.
 */

const EXAM_SESSION_KEY = 'exam_active_solo_session_v1';
const RELOAD_FLAG = 'exam_chunk_reload_at';

export function isExamRunning(): boolean {
  try {
    const raw = localStorage.getItem(EXAM_SESSION_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    return Boolean(saved && Array.isArray(saved.examQuestions) && saved.examQuestions.length > 0);
  } catch {
    return false;
  }
}

function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_FLAG) || '0');
    if (Date.now() - last < 60_000) return false; // never loop on a broken build
    sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
  } catch {
    /* ignore */
  }
  window.location.reload();
  return true;
}

/** Shown in place of one screen when its file cannot be fetched at all. */
const UpdateNote: React.FC = () =>
  React.createElement(
    'div',
    { className: 'w-full max-w-md mx-auto my-8 rounded-2xl border border-white/15 bg-[#190507] p-5 text-center space-y-2' },
    React.createElement('p', { className: 'text-sm font-black text-white' }, 'في تحديث جديد للموقع'),
    React.createElement(
      'p',
      { className: 'text-xs font-bold text-[#E8D6D6]/80 leading-relaxed' },
      'كمّل اللي في إيدك عادي، والشاشة دي هتفتح بعد ما تعمل تحديث للصفحة.'
    ),
    React.createElement(
      'button',
      {
        type: 'button',
        onClick: () => window.location.reload(),
        className: 'main-cta-btn px-5 py-2.5 text-xs font-black cursor-pointer',
      },
      'تحديث الصفحة ↻'
    )
  );

export function lazyWithRetry<T extends React.ComponentType<any>>(loader: () => Promise<{ default: T }>) {
  return React.lazy(async () => {
    try {
      return await loader();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 600));
      try {
        return await loader();
      } catch {
        if (!isExamRunning() && reloadOnce()) {
          // The page is going away; keep Suspense quiet meanwhile.
          return { default: (() => null) as unknown as T };
        }
        return { default: UpdateNote as unknown as T };
      }
    }
  });
}
