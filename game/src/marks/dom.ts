/** Text goes in as text, never as markup: notes and files come from outside */
export function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string)[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }
export function button(text: string, cls: string, act: () => void) { const b = make('button', cls, text); b.type = 'button'; b.onclick = act; return b; }
/** only what has changed touches the page */
export const write = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
