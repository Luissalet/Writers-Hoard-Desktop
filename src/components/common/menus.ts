// The small menus (`<details class="wh-menu">`) behave as menus wherever they
// are: a press outside or Escape closes them, and so does choosing something.
// What is switched on and off from inside (`aria-pressed`) leaves them open.

const openMenus = (): HTMLDetailsElement[] => [...document.querySelectorAll<HTMLDetailsElement>('details.wh-menu[open]')];

export function installMenus(): () => void {
  const press = (event: Event) => { for (const menu of openMenus()) if (!menu.contains(event.target as Node)) menu.open = false; };
  const choose = (event: Event) => {
    const chosen = (event.target as Element | null)?.closest?.('.wh-menu-body button, .wh-menu-body a');
    if (chosen && !chosen.hasAttribute('aria-pressed') && !chosen.closest('.wh-menu-body [role="group"]')) chosen.closest<HTMLDetailsElement>('details.wh-menu')!.open = false;
  };
  const key = (event: KeyboardEvent) => {
    const menu = openMenus().at(-1);
    if (!menu) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      menu.open = false; menu.querySelector<HTMLElement>('summary')?.focus();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' || !menu.contains(document.activeElement)) return;
    const items = [...menu.querySelectorAll<HTMLElement>('.wh-menu-body :is(button,a):not(:disabled)')].filter(item => item.offsetParent), at = items.indexOf(document.activeElement as HTMLElement);
    if (!items.length || (document.activeElement as HTMLElement).matches('select,input,textarea')) return;
    event.preventDefault();
    items[(at + (event.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + items.length) % items.length].focus();
  };
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('click', choose);
  document.addEventListener('keydown', key, true);
  return () => { document.removeEventListener('pointerdown', press, true); document.removeEventListener('click', choose); document.removeEventListener('keydown', key, true); };
}
