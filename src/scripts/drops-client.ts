// Client behaviour for in-chapter dropnotes: toggle, collapse, and the two reveals.
//
// In-chapter dropnotes are self-contained: the dropnote content is pre-rendered at
// build time into a hidden template inside the page. When clicked, client JavaScript
// clones the template and inserts it immediately before the link's enclosing paragraph.
//
// Zero network requests, zero HTMX.
//
// Everything here touches the DOM, so none of it is unit-tested: node:test has no DOM
// and the project takes no new dependencies, which leaves the browser as the place
// this module is verified. It used to hold two pure helpers, `shouldFade` and
// `insertedNear`, and they were the only unit-testable thing in it — both left over
// from the HTMX era and called by nothing, so both went.

const WORD_DELAY_MS = 60;

/** Slightly longer than the collapse animation, so the fallback only ever fires if
 * no animation did — see the note in collapseExpansion. */
const COLLAPSE_FALLBACK_MS = 400;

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
 * the animation ends, and put the link back to declaring itself closed.
 */
export function collapseExpansion(element: Element, link: Element, done?: () => void): void {
    element.classList.add('collapsing');

    let finished = false;

    const finish = () => {
        if (finished) return;
        finished = true;

        // A fragment the reader reopened has already left the document, and the
        // fragment that replaced it owns the link's state now. Setting the attribute
        // here would tell the reader their dropnote is closed while it sits open on
        // the screen in front of them.
        const stillShown = element.isConnected;
        element.remove();
        if (stillShown) link.setAttribute('aria-expanded', 'false');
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

    // A fragment already collapsing means the reader has asked about this dropnote
    // twice inside one collapse animation, and the second ask is to open it again.
    // It is taken away below and a fresh one built, rather than collapsed a second
    // time, which would swallow the click and leave the dropnote closed.
    const existing = document.getElementById(expansionId);
    if (existing && !existing.classList.contains('collapsing')) {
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

    // After the guards, not before them: a page that cannot be opened this way leaves
    // the collapsing fragment alone rather than taking it away and leaving the link
    // declaring itself open over nothing.
    existing?.remove();

    paragraph.parentNode.insertBefore(expansion, paragraph);

    // The link's own state, and the only place the open/closed fact lives. The
    // stylesheet reads it for the dotted underline, so the reader's eye and a
    // screen reader are told the same thing by the same attribute.
    link.setAttribute('aria-expanded', 'true');

    if (revealMode === 'fade') {
        expansion.classList.add('expansion-fade');
    } else {
        revealWordByWord(expansion);
    }
}

if (typeof document !== 'undefined') {
    // The link's `onclick` names `handleToggle`, so it stays on `window`. There is no
    // delegated listener any more: the `✕` it existed for is gone, and the link is the
    // only control.
    Object.assign(window, { handleToggle });
}
