type Child = Node | string | false | null | undefined;

type Props = Partial<Record<string, string | number | boolean | ((event: Event) => void)>>;

/**
 * Tiny element factory. Keys starting with "on" become event listeners, the
 * rest become attributes. Text is always inserted as text, never as HTML.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'function') element.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value !== undefined && value !== false) element.setAttribute(key, String(value));
  }
  element.append(...children.filter((child) => child !== false && child != null));
  return element;
}
