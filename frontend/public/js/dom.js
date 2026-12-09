// Small element builder. Text always goes in as text nodes (never parsed as
// HTML), so page titles or user input cannot inject markup. The page's CSP
// also requires Trusted Types, which blocks innerHTML and friends outright.

/**
 * h('a', { href: '/', class: 'link' }, 'Home') → <a href="/" class="link">Home</a>
 * Props: `class`, `text`, `dataset`, `on<Event>` (functions only) and plain
 * attributes. `true` sets an empty attribute; null/undefined/false skip it.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') {
      el.className = value;
    } else if (key === 'text') {
      el.textContent = value;
    } else if (key === 'dataset') {
      Object.assign(el.dataset, value);
    } else if (/^on[A-Z]/.test(key)) {
      if (typeof value !== 'function') throw new TypeError(`${key} must be a function`);
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (/^on/i.test(key) || key === 'style') {
      // Inline handlers and inline styles are blocked by the CSP anyway.
      throw new TypeError(`Attribute ${key} is not allowed`);
    } else {
      el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue;
    const isText = typeof child === 'string' || typeof child === 'number';
    el.append(isText ? document.createTextNode(String(child)) : child);
  }
  return el;
}

/** Decorative icon: empty alt so screen readers skip it. */
export function icon(src, size, className) {
  return h('img', { src, alt: '', width: size, height: size, class: className, draggable: 'false' });
}
