// Client behaviour for in-chapter dropnotes: toggle, collapse, and the two reveals.
//
// In-chapter dropnotes are self-contained: the dropnote content is pre-rendered at
// build time into a hidden template inside the page. When clicked, client JavaScript
// clones the template and inserts it immediately before the link's enclosing paragraph.
//
// Zero network requests, zero HTMX.

const WORD_DELAY_MS = 60;

/** Slightly longer than the collapse animation, so the fallback only ever fires if
 * no animation did — see the note in collapseExpansion. */
const COLLAPSE_FALLBACK_MS = 400;

/** The least an element must offer for this module's decisions. Structural, so it is testable without a DOM. */
export interface RevealElement {
    id: string;
    getAttribute(name: string): string | null;
    classList?: { add(token: string): void };
}

/**
 * Whether a dropnote asked to fade rather than be revealed word by word.
 * Travels here as `data-drop-reveal="fade"` on the template/wrapper.
 */
export function shouldFade(element: { getAttribute(name: string): string | null }): boolean {
    return element.getAttribute('data-drop-reveal') === 'fade';
}

/**
 * Finds an expansion sibling beside a target.
 */
export function insertedNear(target: {
    nextElementSibling: unknown;
    previousElementSibling: unknown;
}): RevealElement | null {
    for (const side of [target.nextElementSibling, target.previousElementSibling]) {
        const candidate = side as RevealElement | null | undefined;

        if (candidate && typeof candidate.id === 'string' && candidate.id.endsWith('-exp')) {
            return candidate;
        }
    }

    return null;
}

function wrapTextNodes(node: Node, counter: { index: number }): void {
    if (node.nodeType === Node.TEXT_NODE) {
        const fragment = document.createDocumentFragment();

        for (const token of (node.textContent ?? '').split(/(\s+)/)) {
            if (token === '' || /^\s+$/.test(token)) {
                fragment.appendChild(document.createTextNode(token));
                continue;
            }

            const span = document.createElement('span');
            span.className = 'word';
            span.textContent = token;
            span.style.animationDelay = `${counter.index * WORD_DELAY_MS}ms`;
            counter.index += 1;
            fragment.appendChild(span);
        }

        node.parentNode?.replaceChild(fragment, node);
        return;
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
        for (const child of Array.from(node.childNodes)) wrapTextNodes(child, counter);
    }
}

/** Tokenise a fragment's text into staggered `.word` spans. */
export function revealWordByWord(element: Element): void {
    wrapTextNodes(element, { index: 0 });
}

/**
 * Collapse is a DOM-only operation: mark the fragment as collapsing, remove it when
 * the animation ends, and re-enable the link.
 */
export function collapseExpansion(element: Element, link: Element, done?: () => void): void {
    element.classList.add('collapsing');

    let finished = false;

    const finish = () => {
        if (finished) return;
        finished = true;
        element.remove();
        link.classList.remove('expanded');
        done?.();
    };

    element.addEventListener('animationend', finish, { once: true });
    window.setTimeout(finish, COLLAPSE_FALLBACK_MS);
}

/**
 * Click handler for a dropnote link. Exposed on `window` because the markup's `onclick`
 * attribute refers to it by name.
 */
export function handleToggle(event: Event, expansionId: string): void {
    event.preventDefault();
    event.stopPropagation();

    const link = event.currentTarget;
    if (!(link instanceof Element)) return;

    const existing = document.getElementById(expansionId);
    if (existing) {
        collapseExpansion(existing, link);
        return;
    }

    const dropnoteId = link.getAttribute('data-dropnote-id') || expansionId.replace(/-exp$/, '');
    const template = document.getElementById(`tmpl-${dropnoteId}`);
    if (!template) {
        console.warn(`Dropnote template "tmpl-${dropnoteId}" not found in page.`);
        return;
    }

    const paragraph = link.closest('p');
    if (!paragraph || !paragraph.parentNode) {
        console.warn(`Enclosing paragraph for dropnote "${dropnoteId}" not found.`);
        return;
    }

    const expansion = document.createElement('div');
    expansion.id = expansionId;
    expansion.className = 'expansion-paragraph';

    const revealMode = template.getAttribute('data-drop-reveal') || 'word';
    expansion.setAttribute('data-drop-reveal', revealMode);

    if (template instanceof HTMLTemplateElement) {
        expansion.appendChild(template.content.cloneNode(true));
    } else {
        for (const child of Array.from(template.childNodes)) {
            expansion.appendChild(child.cloneNode(true));
        }
    }

    paragraph.parentNode.insertBefore(expansion, paragraph);
    link.classList.add('expanded');

    if (revealMode === 'fade') {
        expansion.classList.add('expansion-fade');
    } else {
        revealWordByWord(expansion);
    }
}

/**
 * The in-content collapse control for image dropnotes.
 */
export function handleCollapseControl(event: Event): void {
    const origin = event.target;
    if (!(origin instanceof Element)) return;

    const control = origin.closest('[data-collapse]');
    if (!control) return;

    const expansion = control.closest('[id$="-exp"]');
    if (!expansion) return;

    event.preventDefault();
    const dropnoteId = expansion.id.replace(/-exp$/, '');
    const link = document.querySelector(`[data-dropnote-id="${dropnoteId}"], a[href="#${dropnoteId}"]`);
    collapseExpansion(expansion, link ?? document.createElement('span'));
}

if (typeof document !== 'undefined') {
    document.addEventListener('click', handleCollapseControl);
    Object.assign(window, { handleToggle });
}
