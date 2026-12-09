/**
 * Text -> clipboard.
 *
 * navigator.clipboard exists only in a secure context: https and http://localhost. The development server is
 * usually opened as http://0.0.0.0:8089, which is not one: there the old way is used (a textarea, selected,
 * document.execCommand("copy")), which works everywhere when called from a click.
 */
export async function copyText(text) {
    if (navigator.clipboard) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        }
        catch {
            // not allowed (no permission, document not focused): the old way below
        }
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    // out of sight, and no scrolling of the page when it gets the focus
    textarea.style.cssText = "position: fixed; top: 0; left: 0; opacity: 0; pointer-events: none";
    // next to the focused element when it is in an open dialog / popover: outside of it a textarea can not be focused
    const parent = document.activeElement?.closest("dialog[open], :popover-open") || document.body;
    parent.append(textarea);
    const previous = document.activeElement;
    textarea.select();
    try {
        document.execCommand("copy");
    }
    finally {
        textarea.remove();
        previous?.focus?.();
    }
}
