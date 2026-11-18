export function requireElement(selector) {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`Required page element not found: ${selector}`);
  return element;
}

export function requireElements(selector) {
  const elements = [...document.querySelectorAll(selector)];
  if (elements.length === 0) throw new Error(`Required page elements not found: ${selector}`);
  return elements;
}

/** Builds an element in one line. Text is set with `textContent`, so it can never be read as HTML. */
export function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
