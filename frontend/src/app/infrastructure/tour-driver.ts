import type { Driver, PopoverDOM } from 'driver.js';
import type { TourStep } from '../application/tour';

export type TourSession = { isActive: () => boolean; destroy: () => void };

/**
 * Adapter between the tour steps and driver.js. The library is loaded lazily so it stays out of
 * the initial bundle.
 */
export async function runTour(
  steps: TourStep[],
  options: { onClosed: () => void; restoreFocusTo: () => HTMLElement | null },
): Promise<TourSession> {
  const { driver } = await import('driver.js');
  const active = document.activeElement;
  const previouslyFocused =
    active instanceof HTMLElement && active !== document.body ? active : null;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  const describe = (popover: PopoverDOM, session: () => Driver) => {
    const { wrapper, title, description, closeButton, footerButtons } = popover;
    const id = `tour-${Math.random().toString(36).slice(2, 8)}`;
    title.id = `${id}-title`;
    description.id = `${id}-description`;
    wrapper.setAttribute('role', 'dialog');
    wrapper.setAttribute('aria-modal', 'true');
    wrapper.setAttribute('aria-labelledby', title.id);
    wrapper.setAttribute('aria-describedby', description.id);
    closeButton.setAttribute('aria-label', 'Cerrar recorrido');
    if (!footerButtons.querySelector('.tour-skip-btn')) {
      const skip = document.createElement('button');
      skip.type = 'button';
      skip.className = 'tour-skip-btn';
      skip.textContent = 'Omitir recorrido';
      skip.addEventListener('click', () => session().destroy());
      footerButtons.prepend(skip);
    }
    wrapper.onkeydown = (event) => {
      if (event.key !== 'Tab') return;
      const focusable = [
        ...wrapper.querySelectorAll<HTMLButtonElement>('button:not([disabled]):not([hidden])'),
      ].filter((button) => button.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !wrapper.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !wrapper.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
  };

  let session: Driver;
  const onKeydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const inField = event.target instanceof Element && event.target.closest('input, textarea, select');
    if (event.key === 'Escape') {
      event.preventDefault();
      session.destroy();
    } else if (!inField && event.key === 'ArrowRight' && session.hasNextStep()) {
      event.preventDefault();
      session.moveNext();
    } else if (!inField && event.key === 'ArrowLeft' && session.hasPreviousStep()) {
      event.preventDefault();
      session.movePrevious();
    }
  };
  session = driver({
    animate: !reduceMotion,
    smoothScroll: !reduceMotion,
    allowClose: true,
    // Keys are handled below: the library ignores arrow keys while focus sits on its own buttons.
    allowKeyboardControl: false,
    overlayClickBehavior: 'close',
    focus: 'popover',
    showProgress: true,
    progressText: 'Paso {{current}} de {{total}}',
    nextBtnText: 'Siguiente',
    prevBtnText: 'Anterior',
    doneBtnText: 'Finalizar',
    closeBtnLabel: 'Cerrar recorrido',
    popoverClass: 'tour-popover',
    onPopoverRender: (popover) => describe(popover, () => session),
    onDestroyed: () => {
      document.removeEventListener('keydown', onKeydown, true);
      options.onClosed();
      // Deferred so it runs after the library has finished tearing down its own overlay.
      setTimeout(() => {
        const target = previouslyFocused?.isConnected ? previouslyFocused : options.restoreFocusTo();
        target?.focus({ preventScroll: true });
      });
    },
    steps: steps.map(({ selector, title, description }) => ({
      element: selector,
      popover: { title, description },
    })),
  });
  document.addEventListener('keydown', onKeydown, true);
  session.drive();
  return { isActive: () => session.isActive(), destroy: () => session.destroy() };
}
