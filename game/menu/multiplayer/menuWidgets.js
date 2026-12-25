// A one-line text box. While it has focus every key goes to it alone. Enter hands the text over
// itself: an unfocused Chromium window moves focus away without firing blur.
export function createTextField({ label, maxLength = 0, placeholder = '', onFocus, onCommit, onCancel, commitOnBlur = true }) {
    const row = document.createElement('label');
    row.className = 'mp-field';

    const caption = document.createElement('span');
    caption.className = 'mp-field__label';
    caption.textContent = label;

    const input = document.createElement('input');
    input.className = 'mp-field__input';
    input.type = 'text';
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.placeholder = placeholder;
    if (maxLength) input.maxLength = maxLength;

    row.append(caption, input);

    let before = '';
    let handedOver = null;

    const start = () => {
        before = input.value;
        handedOver = input.value;
    };
    const commit = () => {
        if (input.value === handedOver) return;
        handedOver = input.value;
        onCommit?.(input.value);
    };

    input.addEventListener('focus', () => {
        start();
        onFocus?.();
    });
    input.addEventListener('input', () => { handedOver = null; });
    input.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
            event.preventDefault();
            input.blur();
            commit(); // after leaving the box: onCommit may put the player back in it
        } else if (event.key === 'Escape') {
            event.preventDefault();
            input.value = before;
            handedOver = before;
            input.blur();
            onCancel?.();
        }
    });
    input.addEventListener('keyup', (event) => event.stopPropagation());
    if (commitOnBlur) {
        input.addEventListener('change', commit);
        input.addEventListener('blur', commit);
    }

    return {
        row,
        input,
        caption,
        get editing() {
            return document.activeElement === input;
        },
        edit() {
            input.focus();
            start(); // focus may not fire in a window without focus
            input.select();
        },
        show(value) {
            if (document.activeElement !== input && input.value !== value) input.value = value;
        },
    };
}

export function createStatusLine(host) {
    const line = document.createElement('div');
    line.className = 'mp-status';

    const dot = document.createElement('span');
    dot.className = 'mp-status__dot';

    const text = document.createElement('span');
    text.className = 'mp-status__text';

    line.append(dot, text);
    host.appendChild(line);

    let shown = null;
    return {
        line,
        show(message, tone = 'info') {
            const key = `${tone}|${message ?? ''}`;
            if (key === shown) return;
            shown = key;
            line.className = `mp-status mp-status--${tone}`;
            line.hidden = !message;
            text.textContent = message ?? '';
        },
    };
}

export function setOptionText(option, text) {
    const label = option.querySelector('.menu-option__label');
    const node = label?.firstChild;
    if (node && node.nodeType === 3) {
        if (node.nodeValue !== text) node.nodeValue = text;
    } else if (label) {
        label.insertBefore(document.createTextNode(text), label.firstChild);
    }
}

export function setMultiplayerNotice(game, text, tone = 'failed') {
    game.multiplayerNotice = text ? { text, tone } : null;
}

export function takeMultiplayerNotice(game) {
    const notice = game.multiplayerNotice ?? null;
    game.multiplayerNotice = null;
    return notice;
}

export function countLobbies(count) {
    return `${count} open ${count === 1 ? 'lobby' : 'lobbies'}`;
}
