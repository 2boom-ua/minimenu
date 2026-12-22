// Text Mini Menu
// Copyright 2boom, 2026

let popup = null;
let popupBox = null;
let menuStyleText = '';

const SHADOW_HOST_CSS = `
    :host {
        display: block !important;
        position: fixed !important;
        z-index: 2147483647 !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        width: auto !important;
        height: auto !important;
        min-width: 0 !important;
        max-width: none !important;
        min-height: 0 !important;
        max-height: none !important;
        overflow: visible !important;
        float: none !important;
        transform: none !important;
        filter: none !important;
        opacity: 1 !important;
        visibility: visible !important;
        background: none !important;
        box-shadow: none !important;
        font: initial !important;
        color: initial !important;
        letter-spacing: normal !important;
        word-spacing: normal !important;
        text-align: left !important;
        text-transform: none !important;
        text-indent: 0 !important;
        white-space: normal !important;
        direction: ltr !important;
    }
    .text-mini-menu {
        position: relative !important;
    }
`;

// [SHADOW] tooltip
const TOOLTIP_HOST_CSS = `
    :host {
        display: block !important;
        position: static !important;
        width: 0 !important;
        height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        overflow: visible !important;
        transform: none !important;
        filter: none !important;
        perspective: none !important;
        contain: none !important;
        will-change: auto !important;
        opacity: 1 !important;
        visibility: visible !important;
        background: none !important;
        box-shadow: none !important;
        font: initial !important;
        color: initial !important;
        direction: ltr !important;
    }
`;

let selectedText = '';
let isClosing = false;
let ignoreNextMouseUp = false;
let lastSelectedText = '';
let popupTimer = null;
let closedByTimer = false;
let clickOnSelectedText = false;
let selectionTimer = null;
let lastSelectionChange = 0;
let isMouseSelection = false;
let isCreatingPopup = false;
let popupGeneration = 0; // [ADDED] incremented on every createPopup() call and on removePopup()
let lastClipboardText = '';
let clipboardCheckTime = 0;
const CLIPBOARD_CACHE_MS = 500;
let lastPopupPosition = null;
let lastSelectionRects = null;
let savedInputElement = null;
let savedMousePosition = null;
let isHorizontalLayout = false;
let copyLongPressTimer = null;
let isCopyLongPress = false;
let popupBuiltForEditable = null;
let popupBuiltForHorizontal = null;

const STORAGE_KEY = 'disabledSites';
const EDITABLE_DISABLED_KEY = 'disabledEditableSites';
const LAYOUT_KEY = 'horizontalLayout';
const THEME_KEY = 'invertTheme';
const COMPACT_KEY = 'compactMode'; // [COMPACT]

const ICON_PATH = 'icons/'
const iconCache = {};
let currentIconMode = 'light';

function preloadIcons() {
    const icons = ['copy.svg', 'cut.svg', 'paste.svg', 'search.svg', 'share.svg'];
    icons.forEach(function(iconName) {
        const url = chrome.runtime.getURL(ICON_PATH + iconName);
        fetch(url)
            .then(function(res) { return res.text(); })
            .then(function(text) {
                iconCache[iconName] = text;
            })
            .catch(function() {});
    });
}

function getCurrentHostname() {
    try {
        let hostname = window.location.hostname;
        if (hostname.startsWith('www.')) {
            hostname = hostname.substring(4);
        }
        return hostname;
    } catch (e) {
        return '';
    }
}

function getLayoutFromStorage(callback) {
    getSyncedValue(LAYOUT_KEY, false).then(function(value) {
        callback(value);
    });
}

// Listen for system theme changes
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function() {
    if (!isExtensionContextValid()) return;
    getSyncedValue(THEME_KEY, false).then(function(isInverted) {
        const isDarkSystem = window.matchMedia('(prefers-color-scheme: dark)').matches;
        currentIconMode = (isDarkSystem && !isInverted) || (!isDarkSystem && isInverted) ? 'dark' : 'light';

        if (popup) {
            removePopup();
            if (selectedText) updateSelectionPopup();
        }
    });
});

function getMessage(key) {
    try {
        return chrome.i18n.getMessage(key) || key;
    } catch (e) {
        return key;
    }
}

function getIconUrl(iconName) {
    if (!isExtensionContextValid()) {
        removePopup();
        return '';
    }

    try {
        const fileName = iconName.replace(ICON_PATH, '');
        
        if (!iconCache[fileName]) {
            return chrome.runtime.getURL(iconName);
        }

        let svgText = iconCache[fileName];
        
        // Always replace #242424 with the target color
        const targetColor = (currentIconMode === 'dark') ? '#fafafa' : '#242424';
        svgText = svgText.replace(/#242424/gi, targetColor);

        const encoded = encodeURIComponent(svgText).replace(/'/g, '%27').replace(/"/g, '%22');
        return `data:image/svg+xml;charset=utf-8,${encoded}`;

    } catch (e) {
        removePopup();
        return '';
    }
}

function createIconButton(iconPath, altText) {
    const button = document.createElement('button');
    button.className = 'menu-btn';
    button.setAttribute('aria-label', altText); // [A11Y]

    const iconUrl = getIconUrl(iconPath);
    if (!iconUrl) {
        return button;
    }

    const icon = document.createElement('span');
    icon.className = 'menu-icon';
    icon.style.cssText = `
        display: inline-block !important;
        background-image: url('${iconUrl}') !important;
        background-size: contain !important;
        background-repeat: no-repeat !important;
        background-position: center !important;
        flex-shrink: 0 !important;
        color: var(--text-color) !important;
        cursor: pointer !important;
    `;
    icon.setAttribute('aria-hidden', 'true'); // [A11Y]

    button.appendChild(icon);

    return button;
}

function createLabeledButton(iconPath, altText, labelText) {
    const wrapper = document.createElement('div');
    wrapper.className = 'menu-btn-wrapper';

    const button = document.createElement('button');
    button.className = 'menu-btn';
    button.setAttribute('aria-label', labelText || altText); // [A11Y]

    const iconUrl = getIconUrl(iconPath);
    if (!iconUrl) {
        return wrapper;
    }

    const iconWrapper = document.createElement('span');
    iconWrapper.className = 'icon-wrapper';
    iconWrapper.style.cssText = `
        display: var(--icon-display, inline-flex) !important; /* [CHANGED] */
        align-items: center !important;
        justify-content: center !important;
        flex-shrink: 0 !important;
        background: transparent !important;
        border: none !important;
        padding: 0 !important;
        margin: 0 !important;
        box-shadow: none !important;
    `;

    const icon = document.createElement('span');
    icon.className = 'menu-icon';
    icon.style.cssText = `
        display: inline-block !important;
        background-image: url('${iconUrl}') !important;
        background-size: contain !important;
        background-repeat: no-repeat !important;
        background-position: center !important;
        flex-shrink: 0 !important;
        color: var(--text-color) !important;
        transform: translateZ(0) !important;
        cursor: pointer !important;
    `;
    icon.setAttribute('aria-hidden', 'true'); // [A11Y]

    iconWrapper.appendChild(icon);

    const label = document.createElement('span');
    label.className = 'btn-label';
    label.style.cssText = `
        all: initial !important;
        display: var(--label-display, inline) !important;
        font-size: var(--label-font-size, 14.5px) !important;
        font-family: Tahoma, "Segoe UI Variable", "Segoe UI", sans-serif !important; /* [CHANGED] */
        font-weight: var(--label-font-weight, 400) !important; /* [CHANGED] */
        color: var(--text-color) !important;
        white-space: nowrap !important;
        background: transparent !important;
        border: none !important;
        padding: 0 !important;
        margin: 0 !important;
        box-shadow: none !important;
        text-shadow: none !important;
        line-height: 1.0 !important;
        letter-spacing: normal !important;
        text-transform: none !important;
        cursor: pointer !important;
        position: relative !important;
        top: var(--label-offset-y, 0px) !important;
    `;
    label.textContent = labelText;

    button.appendChild(iconWrapper);
    button.appendChild(label);
    wrapper.appendChild(button);

    wrapper.addEventListener('mouseenter', function() {
        button.style.setProperty('background-color', 'var(--bg-btn-hover)', 'important');
    });

    wrapper.addEventListener('mouseleave', function() {
        button.style.setProperty('background-color', 'transparent', 'important');
    });

    return wrapper;
}

function isSelectionInEditable() {
    const active = document.activeElement;
    if (!active) return false;
    if (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') return true;
    if (active.isContentEditable) return true;
    return false;
}

function getInputSelectedText() {
    const active = savedInputElement || document.activeElement;
    if (!active) return '';
    if (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') {
        const start = active.selectionStart || 0;
        const end = active.selectionEnd || 0;
        return active.value.substring(start, end);
    }
    if (active.isContentEditable) {
        const selection = window.getSelection();
        return selection ? selection.toString() : '';
    }
    const selection = window.getSelection();
    return selection ? selection.toString() : '';
}

async function getClipboardText() {
    const now = Date.now();
    if (now - clipboardCheckTime < CLIPBOARD_CACHE_MS) {
        return lastClipboardText;
    }
    try {
        const text = await navigator.clipboard.readText();
        lastClipboardText = text || '';
        clipboardCheckTime = now;
        return lastClipboardText;
    } catch {
        lastClipboardText = '';
        return ''; // [CHANGED] failure is not cached, the next call retries immediately
    }
}

async function hasClipboardText() {
    const text = await getClipboardText();
    return text && text.length > 0;
}

function handlePasteAction(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    const active = savedInputElement || document.activeElement;

    if (!active) {
        removePopup();
        return;
    }

    navigator.clipboard.readText().then(function(text) {
        if (!text) {
            removePopup();
            return;
        }

        removePopup();

        setTimeout(function() {
            active.focus();

            if (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') {
                const start = active.selectionStart || 0;
                const end = active.selectionEnd || 0;
                const value = active.value;
                const newValue = value.substring(0, start) + text + value.substring(end);
                active.value = newValue;
                active.selectionStart = start + text.length;
                active.selectionEnd = start + text.length;
                active.dispatchEvent(new Event('input', { bubbles: true }));
                active.dispatchEvent(new Event('change', { bubbles: true }));
            } else if (active.isContentEditable) {
                document.execCommand('insertText', false, text);
            }
        }, 50);
    }).catch(function(err) {
        console.error('[MiniMenu] Paste error:', err);
        removePopup();
    });
}

function handleCutAction(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    const active = savedInputElement || document.activeElement;

    if (!active) {
        removePopup();
        return;
    }

    const text = getInputSelectedText();

    if (!text) {
        removePopup();
        return;
    }

    if (active && typeof active.focus === 'function') {
        active.focus();
    }

    let cut = false;
    try { cut = document.execCommand('cut'); } catch (e) {}

    if (!cut) {
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
            const start = active.selectionStart || 0;
            const end = active.selectionEnd || 0;
            const value = active.value;
            active.value = value.substring(0, start) + value.substring(end);
            active.selectionStart = start;
            active.selectionEnd = start;
            active.dispatchEvent(new Event('input', { bubbles: true }));
            active.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (active && active.isContentEditable) {
            document.execCommand('delete');
        }
        navigator.clipboard.writeText(text).catch(function(err) {
            console.error('[MiniMenu] clipboard write error:', err);
        });
    }

    removePopup();
    const selection = window.getSelection();
    if (selection) {
        selection.removeAllRanges();
    }
}

function getSelectionHtml() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return '';
    const div = document.createElement('div');
    for (let i = 0; i < sel.rangeCount; i++) {
        div.appendChild(sel.getRangeAt(i).cloneContents());
    }
    return div.innerHTML;
}

async function copyLikeCtrlC(plainOverride) {
    if (plainOverride === undefined) {
        try {
            if (document.execCommand('copy')) return true;
        } catch (e) {}
    }

    const plain = plainOverride !== undefined
        ? plainOverride
        : window.getSelection().toString();
    const html = plainOverride !== undefined ? '' : getSelectionHtml();

    try {
        if (window.ClipboardItem && navigator.clipboard.write) {
            const data = { 'text/plain': new Blob([plain], { type: 'text/plain' }) };
            if (html) data['text/html'] = new Blob([html], { type: 'text/html' });
            await navigator.clipboard.write([new ClipboardItem(data)]);
            return true;
        }
    } catch (e) {}

    try {
        await navigator.clipboard.writeText(plain);
        return true;
    } catch (e) {
        console.error('[MiniMenu] copy failed:', e);
        return false;
    }
}

async function copyPlainLikeCtrlC(fallbackText) {
    let native = false;
    try { native = document.execCommand('copy'); } catch (e) {}

    if (native) {
        try {
            const plain = await navigator.clipboard.readText();
            if (plain) {
                await navigator.clipboard.writeText(plain);
                return true;
            }
        } catch (e) {}
    }

    return copyLikeCtrlC(fallbackText);
}

function handleCopyAction() {
    const text = getInputSelectedText();
    if (!text) {
        return;
    }

    copyLikeCtrlC().then(function() {
        removePopup();
        const selection = window.getSelection();
        if (selection) {
            selection.removeAllRanges();
        }
    });
}

function handleCleanCopyAction() {
    var text = getInputSelectedText();
    if (!text) {
        return;
    }

    copyPlainLikeCtrlC(text).then(function(ok) {
        removePopup();
        var selection = window.getSelection();
        if (selection) {
            selection.removeAllRanges();
        }
        if (!ok) return;
        var message = getMessage('copied_clean') || 'Copied as plain text!';
        showTooltip(message);
    });
}

async function showTooltip(message) {
    var tooltip = document.createElement('div');
    tooltip.className = 'copy-tooltip';
    
    // [ADDED] Apply inverted theme to tooltip if needed
    const isInverted = await getSyncedValue(THEME_KEY, false);
    if (isInverted) {
        tooltip.classList.add('inverted');
    }
    tooltip.textContent = message;
    tooltip.style.cssText = `
        position: fixed !important;
        background: var(--bg-popup) !important;
        border: 1px solid var(--border-popup) !important;
        border-radius: 10px !important;
        padding: 6px 10px !important;
        font-size: 14px !important;
        font-family: Tahoma, "Segoe UI Variable", "Segoe UI", sans-serif !important; /* [CHANGED] */
        font-weight: 400 !important;
        line-height: 1.2 !important;
        white-space: nowrap !important;
        box-sizing: border-box !important;
        color: var(--text-color) !important;
        box-shadow: var(--tooltip-shadow,
            0 8px 16px rgba(0, 0, 0, 0.14),
            0 0 2px rgba(0, 0, 0, 0.12)) !important; /* [CHANGED] */
        z-index: 2147483647 !important;
        pointer-events: none !important;
        opacity: 0 !important;
        transition: opacity 0.2s ease !important;
    `;

    if (lastPopupPosition) {
        tooltip.style.left = lastPopupPosition.left + 'px';
        tooltip.style.top = lastPopupPosition.top + 'px';
    } else {
        tooltip.style.left = '50%';
        tooltip.style.top = '50%';
        tooltip.style.transform = 'translate(-50%, -50%)';
    }

    // [SHADOW] host + shadow-root
    injectStyles();
    var tooltipHost = document.createElement('div');
    var tooltipShadow = tooltipHost.attachShadow({ mode: 'closed' });
    var tooltipStyle = document.createElement('style');
    tooltipStyle.textContent = menuStyleText.replace(/:root/g, ':host') + TOOLTIP_HOST_CSS;
    tooltipShadow.appendChild(tooltipStyle);
    tooltipShadow.appendChild(tooltip);
    document.body.appendChild(tooltipHost);

    requestAnimationFrame(function() {
        tooltip.style.opacity = '1';
    });

    setTimeout(function() {
        tooltip.style.opacity = '0';
        setTimeout(function() {
            if (tooltipHost.parentNode) {          // [SHADOW]
                tooltipHost.parentNode.removeChild(tooltipHost);
            }
        }, 200);
    }, 1500);
}

function handleSearchAction() {
    if (!selectedText) return;
    const text = selectedText;
    removePopup();

    const selection = window.getSelection();
    if (selection) {
        selection.removeAllRanges();
    }

    chrome.runtime.sendMessage({
        action: 'search_text',
        text: text
    });
}

function handleMarkdownCopyAction() {
    if (!selectedText) return;
    const text = selectedText;
    const url = window.location.href;
    removePopup();

    const selection = window.getSelection();
    if (selection) {
        selection.removeAllRanges();
    }

    const markdown = `[${text}](${url})`;
    navigator.clipboard.writeText(markdown).then(function() {
        var message = getMessage('copied_markdown') || 'Copied as Markdown!';
        showTooltip(message);
    }).catch(function(err) {
        console.error('[MiniMenu] Markdown copy error:', err);
    });
}

function handleShareAction() {
    if (!selectedText) return;
    const text = selectedText;
    const title = document.title || ' ';
    const url = window.location.href;
    removePopup();

    const selection = window.getSelection();
    if (selection) {
        selection.removeAllRanges();
    }

    if (typeof navigator.share === 'function') {
        navigator.share({
            title: title,
            text: text,
            url: url
        }).catch(function(error) {
            if (error.name !== 'AbortError') {
                console.error('[MiniMenu] Share error:', error);
            }
        });
    } else {
        const markdown = `[${text}](${url})`;
        navigator.clipboard.writeText(markdown).then(function() {
            var message = getMessage('copied_markdown') || 'Copied as Markdown!';
            showTooltip(message);
        }).catch(function(err) {
            console.error('[MiniMenu] Markdown copy error:', err);
        });
    }
}

function destroyPopup() {
    if (popup) {
        popup.remove();
        popup = null;
    }
    popupBox = null;   // [SHADOW]
    popupBuiltForEditable = null;
    popupBuiltForHorizontal = null;
}

function resetPopupTimer() {
    if (popupTimer) {
        clearTimeout(popupTimer);
        popupTimer = null;
    }
    if (popup) {
        popupTimer = setTimeout(function() {
            closedByTimer = true;
            removePopup();
        }, 10000);
    }
}

// minimenu.js - function injectStyles (only CSS comments added)
function injectStyles() {
    if (menuStyleText) {
        return;
    }

    const style = document.createElement('style'); 
    style.textContent = `
    /* Default (light) theme colors */
    :root {
            --bg-popup: #ffffff;
            --border-popup: #e3e3e3;
            --bg-btn-hover: #e5e5e5;
            --divider-color: #dcdcdc;
            --text-color: #242424;
        }

        /* Dark system theme colors */
        @media (prefers-color-scheme: dark) {
            :root {
                --bg-popup: #1f1f1f;
                --border-popup: #4a4a4a;
                --bg-btn-hover: #404040;
                --divider-color: #383838;
                --text-color: #fafafa;
            }
        }

        /* [ADDED] Inverted theme */
        #text-mini-menu.inverted {
            --bg-popup: #1f1f1f;
            --border-popup: #4a4a4a;
            --bg-btn-hover: #404040;
            --divider-color: #383838;
            --text-color: #fafafa;
        }

        /* Inverted theme in dark system mode (menu becomes light) */
        @media (prefers-color-scheme: dark) {
            #text-mini-menu.inverted {
                --bg-popup: #ffffff;
                --border-popup: #e3e3e3;
                --bg-btn-hover: #e5e5e5;
                --divider-color: #dcdcdc;
                --text-color: #242424;
            }
        }
        
        /* [ADDED] Tooltip inverted theme */
        .copy-tooltip.inverted {
            --bg-popup: #1f1f1f;
            --border-popup: #4a4a4a; /* [CHANGED] */
            --text-color: #fafafa;
            --tooltip-shadow: 0 8px 16px rgba(0, 0, 0, 0.28), 0 0 2px rgba(0, 0, 0, 0.14); /* [ADDED] */
        }

        /* [ADDED] Tooltip shadow in dark system mode */
        @media (prefers-color-scheme: dark) {
            .copy-tooltip {
                --tooltip-shadow: 0 8px 16px rgba(0, 0, 0, 0.28), 0 0 2px rgba(0, 0, 0, 0.14);
            }
        }

        /* Tooltip inverted theme in dark system mode */
        @media (prefers-color-scheme: dark) {
            .copy-tooltip.inverted {
                --bg-popup: #ffffff;
                --border-popup: #ececec;
                --text-color: #242424;
                --tooltip-shadow: 0 8px 16px rgba(0, 0, 0, 0.14), 0 0 2px rgba(0, 0, 0, 0.12); /* [ADDED] */
            }
        }

        /* Same box model for the menu and all its children */
        #text-mini-menu, #text-mini-menu * {
            box-sizing: border-box !important;
        }

        /* =========================================
        BASE STYLES (Shared for both modes)
        ========================================= */
        
        /* Popup container: fixed position, always on top */
        .text-mini-menu {
            position: fixed !important;
            display: flex !important;
            background: var(--bg-popup) !important;
            border: 1px solid var(--border-popup) !important;
            border-radius: 12px !important;
            padding: 4px 4px !important;
            box-shadow:
                0 8px 16px rgba(0, 0, 0, 0.14),
                0 0 2px rgba(0, 0, 0, 0.12) !important;
            z-index: 2147483647 !important;
            pointer-events: auto !important;
        }
        
        /* Inverted in light system mode (menu becomes dark) */
        .text-mini-menu.inverted {
            box-shadow:
                0 8px 16px rgba(0, 0, 0, 0.28),
                0 0 2px rgba(0, 0, 0, 0.14) !important;
        }
        
        /* Popup shadow in dark system mode */
        @media (prefers-color-scheme: dark) {
            .text-mini-menu {
                box-shadow:
                    0 8px 16px rgba(0, 0, 0, 0.28),
                    0 0 2px rgba(0, 0, 0, 0.14) !important;
            }
        
            /* Inverted in dark system mode (menu becomes light) */
            .text-mini-menu.inverted {
                box-shadow:
                    0 8px 16px rgba(0, 0, 0, 0.14),
                    0 0 2px rgba(0, 0, 0, 0.12) !important;
            }
        }

        /* Wrapper around a button: rounded corners, smooth background, no shrinking */
        .menu-btn-wrapper {
            display: flex !important;
            align-items: center !important;
            justify-content: flex-start !important;
            border-radius: 9px !important;
            transition: background-color 120ms ease !important;
            flex-shrink: 0 !important;
        }

        /* Button reset: transparent, no border/outline, fixed height */
        .menu-btn {
            display: flex !important;
            align-items: center !important;
            justify-content: flex-start !important;
            height: 30px !important;
            margin: 0 !important;
            background: transparent !important;
            border: none !important;
            border-radius: 9px !important;
            cursor: pointer !important;
            outline: none !important;
            box-shadow: none !important;
            flex-shrink: 0 !important;
        }

        /* No width limits for buttons */
        #text-mini-menu .menu-btn {
            min-width: 0 !important;
            max-width: none !important;
        }

        /* Button hover background */
        .menu-btn:hover {
            background-color: var(--bg-btn-hover) !important;
        }

        /* Base display for state containers */
        .menu-state {
            display: flex !important;
        }

        /* Default state: icon-only buttons, visible by default */
        .default-state {
            display: flex !important;
        }

        /* Hover state: buttons with labels, hidden by default */
        .hover-state {
            display: none !important;
        }

        /* =========================================
           VERTICAL MODE (Default)
           ========================================= */

        /* Vertical container: groups stacked in a column */
        .text-mini-menu:not(.horizontal) {
            flex-direction: column !important;
            gap: 12px !important;
        }

        /* Vertical button list */
        .text-mini-menu:not(.horizontal) .menu-state {
            flex-direction: column !important;
            gap: 4px !important;
        }

        /* Full-width vertical buttons */
        .text-mini-menu:not(.horizontal) .menu-btn {
            gap: 12px !important;
            padding: 4px 10px !important;
            width: 100% !important;
        }

        /* Vertical icon size */
        .text-mini-menu:not(.horizontal) .menu-icon,
        .text-mini-menu:not(.horizontal) .icon-wrapper {
            width: 18px !important;
            height: 18px !important;
        }

        /* On hover: hide the icon-only state */
        .text-mini-menu:not(.horizontal):hover .default-state {
            display: none !important;
        }

        /* On hover: show the state with labels */
        .text-mini-menu:not(.horizontal):hover .hover-state {
            display: flex !important;
        }

        /* [COMPACT] */
        /* Compact mode: hide button labels */
        .text-mini-menu.compact {
            --label-display: none;
        }

        /* Compact vertical: keep the icon-only state on hover */
        .text-mini-menu.compact:not(.horizontal):hover .default-state {
            display: flex !important;
        }

        /* Compact vertical: never show the labeled state on hover */
        .text-mini-menu.compact:not(.horizontal):hover .hover-state {
            display: none !important;
        }

        /* =========================================
           HORIZONTAL MODE
           ========================================= */
           
        /* [ADDED] Label font size in horizontal mode */
        .text-mini-menu.horizontal {
            --label-font-size: 14.5px;
        }

        /* Horizontal container: row layout, label vertical offset variable */
        .text-mini-menu.horizontal {
            --label-offset-y: -1px;
            flex-direction: row !important;
            gap: 12px !important;
        }
        
        /* [ADDED] Horizontal, not compact: hide icons (text only) */
        .text-mini-menu.horizontal:not(.compact) {
            --icon-display: none;
        }        

        /* Horizontal button row */
        .text-mini-menu.horizontal .menu-state {
            flex-direction: row !important;
            gap: 1px !important;
        }

        /* Wrappers must not shrink in a row */
        .text-mini-menu.horizontal .menu-btn-wrapper {
            flex-shrink: 0 !important;
        }

        /* Auto-width labeled buttons */
        .text-mini-menu.horizontal .menu-btn {
            flex-direction: row-reverse !important;
            width: auto !important;
            padding: 12px 12px !important;
            gap: 10px !important;
        }

        /* Horizontal icon size */
        .text-mini-menu.horizontal .menu-icon,
        .text-mini-menu.horizontal .icon-wrapper {
            width: 17px !important;
            height: 17px !important;
        }
        
        /* [COMPACT] */
        /* Compact horizontal: slightly larger icons */
        .text-mini-menu.horizontal.compact .menu-icon,
        .text-mini-menu.horizontal.compact .icon-wrapper {
            width: 17px !important;
            height: 17px !important;
        }
        
        /* Compact horizontal buttons: wider side padding */
        .text-mini-menu.horizontal.compact .menu-btn {
            flex-direction: row-reverse !important;
            width: auto !important;
            padding: 8px 10px !important;
            gap: 10px !important;
        }

        /* =========================================
           DIVIDER (Horizontal mode only)
           ========================================= */

        /* Divider: hidden by default */
        .menu-divider {
            display: none !important;
            width: 1px !important;
            height: 12px !important;
            align-self: center !important;
            background-color: var(--divider-color) !important;
            margin: 0 2px !important;
            flex-shrink: 0 !important;
        }

        /* Show dividers in horizontal mode */
        .text-mini-menu.horizontal .menu-divider {
            display: block !important;
        }

        /* [ADDED] Hide dividers in compact horizontal mode */
        .text-mini-menu.horizontal.compact .menu-divider {
            display: block !important;
        }
        
        /* [ADDED] Restore spacing between buttons in compact horizontal mode */
        .text-mini-menu.horizontal.compact .menu-state {
            gap: 2px !important;
        }        
        `;
    menuStyleText = style.textContent;   // [SHADOW]
}

function calculatePopupPosition(rects) {
    if (!rects || rects.length === 0) return null;

    const firstRect = rects[0];
    const lastRect = rects[rects.length - 1];

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    const popupWidth = popup ? popup.offsetWidth : 150;
    const popupHeight = popup ? popup.offsetHeight : 120;

    const gap = 8;
    const padding = 5;

    // Center of a whole visual line: merges rects of inline pieces (<strong>, <code>, <a>) that sit on the same line
    const lineCenterX = function(startIndex, step) { // [ADDED]
        const base = rects[startIndex]; // [ADDED]
        let minLeft = base.left; // [ADDED]
        let maxRight = base.right; // [ADDED]
        for (let i = startIndex + step; i >= 0 && i < rects.length; i += step) { // [ADDED]
            const r = rects[i]; // [ADDED]
            const overlap = Math.min(r.bottom, base.bottom) - Math.max(r.top, base.top); // [ADDED]
            if (overlap < Math.min(r.height, base.height) / 2) break; // [ADDED]
            if (r.left < minLeft) minLeft = r.left; // [ADDED]
            if (r.right > maxRight) maxRight = r.right; // [ADDED]
        } // [ADDED]
        return (minLeft + maxRight) / 2; // [ADDED]
    }; // [ADDED]

    const firstCenterX = lineCenterX(0, 1); // [CHANGED]
    const lastCenterX = lineCenterX(rects.length - 1, -1); // [CHANGED]
    const avgCenterX = (firstCenterX + lastCenterX) / 2;

    // NOTE: all coordinates below are viewport-relative (like getClientRects()),
    // because the popup is positioned with `position: fixed`. Previously this
    // added window.scrollX/scrollY to convert to document coordinates for use
    // with `position: absolute`, but that breaks on pages (e.g. booking.com)
    // where an ancestor of <body> has `transform`/`filter`/`contain`/`will-change`,
    // which creates a new containing block and makes document-coordinate math wrong.
    let top;
    let anchorY;

    const topAbove = firstRect.top - popupHeight - gap;
    const fitsAbove = topAbove >= padding;

    const topBelow = lastRect.bottom + gap;
    const fitsBelow = topBelow + popupHeight <= viewportHeight - padding;

    if (fitsAbove) {
        top = topAbove;
        anchorY = firstRect.top;
    } else if (fitsBelow) {
        top = topBelow;
        anchorY = lastRect.bottom;
    } else {
        const spaceAbove = firstRect.top - padding;
        const spaceBelow = viewportHeight - padding - lastRect.bottom;
        if (spaceAbove >= spaceBelow) {
            top = topAbove;
            anchorY = firstRect.top;
        } else {
            top = topBelow;
            anchorY = lastRect.bottom;
        }
    }

    if (top < padding) {
        top = padding;
    }
    if (top + popupHeight > viewportHeight - padding) {
        top = viewportHeight - popupHeight - padding;
    }

    let left = avgCenterX - popupWidth / 2;

    if (left < padding) {
        left = padding;
    } else if (left + popupWidth > viewportWidth - padding) {
        left = viewportWidth - popupWidth - padding;
    }

    lastPopupPosition = { top, left };
    return {
        top: top,
        left: left,
        anchorX: avgCenterX,
        anchorY: anchorY
    };
}

function getSelectionRects() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        return null;
    }

    let range;
    try {
        range = selection.getRangeAt(0);
    } catch (e) {
        return null;
    }

    const rects = range.getClientRects();
    if (!rects || rects.length === 0) {
        return null;
    }

    return rects;
}

function positionPopup() {
    if (!isExtensionContextValid() || !popup) return;

    let rects = getSelectionRects(); // [CHANGED]

    // [ADDED] Empty field after dblclick: no selection, so use a zero-width rect at the start of the field
    if (!rects && savedMousePosition && savedInputElement && savedInputElement.isConnected) {
        const fieldRect = savedInputElement.getBoundingClientRect();
        const fieldStyle = window.getComputedStyle(savedInputElement);
        let lineHeight = parseFloat(fieldStyle.lineHeight);
        if (isNaN(lineHeight)) {
            lineHeight = (parseFloat(fieldStyle.fontSize) || 14) * 1.2;
        }
        const startLeft = fieldRect.left + (parseFloat(fieldStyle.borderLeftWidth) || 0) + (parseFloat(fieldStyle.paddingLeft) || 0);
        const startTop = fieldRect.top + (parseFloat(fieldStyle.borderTopWidth) || 0) + (parseFloat(fieldStyle.paddingTop) || 0);
        rects = [{
            top: startTop,
            bottom: startTop + lineHeight,
            left: startLeft,
            right: startLeft,
            width: 0,
            height: lineHeight
        }];
    }

    if (!rects) {
        removePopup();
        return;
    }

    if (lastSelectionRects) {
        const prevRects = lastSelectionRects;
        const sameRects = rects.length === prevRects.length &&
            Array.from(rects).every((r, i) => {
                const p = prevRects[i];
                return r && p &&
                    r.top === p.top &&
                    r.left === p.left &&
                    r.width === p.width &&
                    r.height === p.height;
            });
        if (sameRects && lastPopupPosition) {
            popup.style.position = 'fixed';
            popup.style.left = lastPopupPosition.left + 'px';
            popup.style.top = lastPopupPosition.top + 'px';
            return;
        }
    }
    lastSelectionRects = rects;

    const position = calculatePopupPosition(rects);
    if (!position) {
        removePopup();
        return;
    }

    popup.style.position = 'fixed';
    popup.style.left = position.left + 'px';
    popup.style.top = position.top + 'px';
    lastPopupPosition = { top: position.top, left: position.left };
}

async function updateSelectionPopup() {
    if (isCreatingPopup) return;
    if (!selectedText) return;
    
    const hostname = getCurrentHostname();
    if (hostname) {
        const disabled = await getSyncedValue(STORAGE_KEY, []);
        if (disabled && disabled.includes(hostname)) {
            if (popup) removePopup();
            return;
        }
    }

    // Re-check after await: another call may have started creating the popup meanwhile
    if (isCreatingPopup) return; // [ADDED]

    // If a popup already exists and was built for the same editable-state
    // and layout, the button set would come out identical — a full
    // destroy+recreate is unnecessary work (rebuilding every icon button)
    // for what is really just a position update. Reuse it and reposition.
    if (popup && popupBuiltForEditable === isSelectionInEditable() && popupBuiltForHorizontal === isHorizontalLayout) {
        // The selection itself changed, so any cached rects from the previous
        // selection are no longer valid — force positionPopup() to recompute
        // from scratch instead of possibly comparing against stale cache
        // (that cache exists for repeated calls on an *unchanged* selection,
        // e.g. on scroll/resize, not for a switch to different text).
        lastSelectionRects = null;
        positionPopup();
        resetPopupTimer();
        return;
    }

    isCreatingPopup = true;

    try {
        if (popup) {
            destroyPopup();
        }
        await createPopup();
    } finally {
        isCreatingPopup = false;
    }
}



async function createPopup() {
    if (!isExtensionContextValid()) return;
    if (isClosing) return;

    // Newest call wins: an older call exits silently after any await
    const generation = ++popupGeneration; // [ADDED]
    
    const hostname = getCurrentHostname();
    if (hostname) {
        const disabled = await getSyncedValue(STORAGE_KEY, []);
        if (generation !== popupGeneration) return; // [ADDED]
        if (disabled && disabled.includes(hostname)) {
            return;
        }
        
        const editableDisabled = await getSyncedValue(EDITABLE_DISABLED_KEY, []);
        if (generation !== popupGeneration) return; // [ADDED]
        if (editableDisabled && editableDisabled.includes(hostname) && isSelectionInEditable()) {
            return;
        }
    }

    closedByTimer = false;

    destroyPopup();
    resetPopupTimer();

    injectStyles();

    // [SHADOW] host + shadow-root
    popup = document.createElement('div');
    popup.id = 'text-mini-menu';

    const shadow = popup.attachShadow({ mode: 'closed' });
    const shadowStyle = document.createElement('style');
    shadowStyle.textContent = menuStyleText
        .replace(/:root/g, ':host')
        .replace(/#text-mini-menu/g, '.text-mini-menu')
        + SHADOW_HOST_CSS;
    shadow.appendChild(shadowStyle);

    popupBox = document.createElement('div');
    popupBox.className = 'text-mini-menu';
    shadow.appendChild(popupBox);

    if (isHorizontalLayout) {
        popupBox.classList.add('horizontal');
    }

    const isInverted = await getSyncedValue(THEME_KEY, false);
    if (generation !== popupGeneration) return; // [ADDED]
    if (isInverted) {
        popupBox.classList.add('inverted');
    }

    // [COMPACT]
    const isCompact = await getSyncedValue(COMPACT_KEY, false);
    if (generation !== popupGeneration) return; // [ADDED]
    if (isCompact) {
        popupBox.classList.add('compact');
    }

    // Determine which icon color to use
    const isDarkSystem = window.matchMedia('(prefers-color-scheme: dark)').matches;
    currentIconMode = (isDarkSystem && !isInverted) || (!isDarkSystem && isInverted) ? 'dark' : 'light';

    const searchLabel = getMessage('search');
    const copyLabel = getMessage('copy');
    const shareLabel = getMessage('share') || 'Share';
    const pasteLabel = getMessage('paste') || 'Paste';
    const cutLabel = getMessage('cut') || 'Cut';

    const defaultState = document.createElement('div');
    defaultState.className = 'menu-state default-state';

    let hoverState = null; // [CHANGED] created only for vertical layout
    if (!isHorizontalLayout) { // [ADDED]
        hoverState = document.createElement('div');
        hoverState.className = 'menu-state hover-state';
    } // [ADDED]

    const isEditable = isSelectionInEditable();
    popupBuiltForEditable = isEditable;
    popupBuiltForHorizontal = isHorizontalLayout;

    if (isEditable) {
        if (isHorizontalLayout) {
            // Horizontal: use labeled buttons with icon + text
            const cutBtn = createLabeledButton(ICON_PATH + 'cut.svg', cutLabel, cutLabel);
            defaultState.appendChild(cutBtn);

            const divEditable1 = document.createElement('div');
            divEditable1.className = 'menu-divider';
            defaultState.appendChild(divEditable1);

            const copyBtn = createLabeledButton(ICON_PATH + 'copy.svg', copyLabel, copyLabel);
            defaultState.appendChild(copyBtn);

            const divEditable2 = document.createElement('div');
            divEditable2.className = 'menu-divider';
            defaultState.appendChild(divEditable2);

            const pasteBtn = createLabeledButton(ICON_PATH + 'paste.svg', pasteLabel, pasteLabel);
            defaultState.appendChild(pasteBtn);

            // No selection (empty field): keep only Paste
            if (!selectedText) { // [ADDED]
                cutBtn.remove(); // [ADDED]
                divEditable1.remove(); // [ADDED]
                copyBtn.remove(); // [ADDED]
                divEditable2.remove(); // [ADDED]
            } // [ADDED]

            cutBtn.addEventListener('mousedown', function(e) {
                savedInputElement = document.activeElement;
                e.preventDefault();
                e.stopPropagation();
                handleCutAction(e);
            });

            copyBtn.addEventListener('click', function(e) {
                e.stopPropagation();
            });

            copyBtn.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                e.preventDefault();
                isCopyLongPress = false;
                copyLongPressTimer = setTimeout(function() {
                    isCopyLongPress = true;
                    handleCleanCopyAction();
                }, 500);
            });

            copyBtn.addEventListener('mouseup', function(e) {
                if (e.button !== 0) return;
                clearTimeout(copyLongPressTimer);
                if (!isCopyLongPress) {
                    handleCopyAction();
                }
            });

            copyBtn.addEventListener('mouseleave', function() {
                clearTimeout(copyLongPressTimer);
            });

            pasteBtn.addEventListener('mousedown', function(e) {
                savedInputElement = document.activeElement;
                e.preventDefault();
                e.stopPropagation();
                handlePasteAction(e);
            });

        } else {
            // Vertical: icon only + hover with text
            const cutBtnDefault = createIconButton(ICON_PATH + 'cut.svg', cutLabel);
            defaultState.appendChild(cutBtnDefault);

            const cutBtnHover = createLabeledButton(ICON_PATH + 'cut.svg', cutLabel, cutLabel);
            hoverState.appendChild(cutBtnHover);

            const copyBtnDefault = createIconButton(ICON_PATH + 'copy.svg', copyLabel);
            defaultState.appendChild(copyBtnDefault);

            const copyBtnHover = createLabeledButton(ICON_PATH + 'copy.svg', copyLabel, copyLabel);
            hoverState.appendChild(copyBtnHover);
            
            const pasteBtnDefault = createIconButton(ICON_PATH + 'paste.svg', pasteLabel);
            defaultState.appendChild(pasteBtnDefault);

            const pasteBtnHover = createLabeledButton(ICON_PATH + 'paste.svg', pasteLabel, pasteLabel);
            hoverState.appendChild(pasteBtnHover);

            // No selection (empty field): keep only Paste
            if (!selectedText) { // [ADDED]
                cutBtnDefault.remove(); // [ADDED]
                cutBtnHover.remove(); // [ADDED]
                copyBtnDefault.remove(); // [ADDED]
                copyBtnHover.remove(); // [ADDED]
            } // [ADDED]

            cutBtnDefault.addEventListener('mousedown', function(e) {
                savedInputElement = document.activeElement;
                e.preventDefault();
                e.stopPropagation();
                handleCutAction(e);
            });

            cutBtnHover.addEventListener('mousedown', function(e) {
                savedInputElement = document.activeElement;
                e.preventDefault();
                e.stopPropagation();
                handleCutAction(e);
            });

            copyBtnDefault.addEventListener('click', function(e) {
                e.stopPropagation();
            });

            copyBtnDefault.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                e.preventDefault();
                isCopyLongPress = false;
                copyLongPressTimer = setTimeout(function() {
                    isCopyLongPress = true;
                    handleCleanCopyAction();
                }, 500);
            });

            copyBtnDefault.addEventListener('mouseup', function(e) {
                if (e.button !== 0) return;
                clearTimeout(copyLongPressTimer);
                if (!isCopyLongPress) {
                    handleCopyAction();
                }
            });

            copyBtnDefault.addEventListener('mouseleave', function() {
                clearTimeout(copyLongPressTimer);
            });

            copyBtnHover.addEventListener('click', function(e) {
                e.stopPropagation();
            });

            copyBtnHover.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                e.preventDefault();
                isCopyLongPress = false;
                copyLongPressTimer = setTimeout(function() {
                    isCopyLongPress = true;
                    handleCleanCopyAction();
                }, 500);
            });

            copyBtnHover.addEventListener('mouseup', function(e) {
                if (e.button !== 0) return;
                clearTimeout(copyLongPressTimer);
                if (!isCopyLongPress) {
                    handleCopyAction();
                }
            });

            copyBtnHover.addEventListener('mouseleave', function() {
                clearTimeout(copyLongPressTimer);
            });

            pasteBtnDefault.addEventListener('mousedown', function(e) {
                savedInputElement = document.activeElement;
                e.preventDefault();
                e.stopPropagation();
                handlePasteAction(e);
            });

            pasteBtnHover.addEventListener('mousedown', function(e) {
                savedInputElement = document.activeElement;
                e.preventDefault();
                e.stopPropagation();
                handlePasteAction(e);
            });
        }

    } else {
        // Non-editable
        if (isHorizontalLayout) {
            // Horizontal: use labeled buttons with icon + text
            // Order: Copy, Search, Share
            const copyBtn = createLabeledButton(ICON_PATH + 'copy.svg', copyLabel, copyLabel);
            defaultState.appendChild(copyBtn);

            const divNonEditable1 = document.createElement('div');
            divNonEditable1.className = 'menu-divider';
            defaultState.appendChild(divNonEditable1);

            const searchBtn = createLabeledButton(ICON_PATH + 'search.svg', searchLabel, searchLabel);
            defaultState.appendChild(searchBtn);

            const divNonEditable2 = document.createElement('div');
            divNonEditable2.className = 'menu-divider';
            defaultState.appendChild(divNonEditable2);

            const shareBtn = createLabeledButton(ICON_PATH + 'share.svg', shareLabel, shareLabel);
            defaultState.appendChild(shareBtn);

            shareBtn.addEventListener('click', function(e) {
                e.stopPropagation();
            });

            shareBtn.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                isCopyLongPress = false; // reuse flag
                copyLongPressTimer = setTimeout(function() {
                    isCopyLongPress = true;
                    handleMarkdownCopyAction();
                }, 500);
            });

            shareBtn.addEventListener('mouseup', function(e) {
                if (e.button !== 0) return;
                clearTimeout(copyLongPressTimer);
                if (!isCopyLongPress) {
                    handleShareAction();
                }
            });

            shareBtn.addEventListener('mouseleave', function() {
                clearTimeout(copyLongPressTimer);
            });

            copyBtn.addEventListener('click', function(e) {
                e.stopPropagation();
            });

            copyBtn.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                e.preventDefault();
                isCopyLongPress = false;
                copyLongPressTimer = setTimeout(function() {
                    isCopyLongPress = true;
                    handleCleanCopyAction();
                }, 500);
            });

            copyBtn.addEventListener('mouseup', function(e) {
                if (e.button !== 0) return;
                clearTimeout(copyLongPressTimer);
                if (!isCopyLongPress) {
                    handleCopyAction();
                }
            });

            copyBtn.addEventListener('mouseleave', function() {
                clearTimeout(copyLongPressTimer);
            });

            searchBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                handleSearchAction();
            });

        } else {
            // Vertical: icon only + hover with text
            const shareBtnDefault = createIconButton(ICON_PATH + 'share.svg', shareLabel);
            defaultState.appendChild(shareBtnDefault);

            const shareBtnHover = createLabeledButton(ICON_PATH + 'share.svg', shareLabel, shareLabel);
            hoverState.appendChild(shareBtnHover);

            const copyBtnDefault = createIconButton(ICON_PATH + 'copy.svg', copyLabel);
            defaultState.appendChild(copyBtnDefault);

            const searchBtnDefault = createIconButton(ICON_PATH + 'search.svg', searchLabel);
            defaultState.appendChild(searchBtnDefault);

            const copyBtnHover = createLabeledButton(ICON_PATH + 'copy.svg', copyLabel, copyLabel);
            hoverState.appendChild(copyBtnHover);

            const searchBtnHover = createLabeledButton(ICON_PATH + 'search.svg', searchLabel, searchLabel);
            hoverState.appendChild(searchBtnHover);

            shareBtnDefault.addEventListener('click', function(e) {
                e.stopPropagation();
            });

            shareBtnDefault.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                isCopyLongPress = false;
                copyLongPressTimer = setTimeout(function() {
                    isCopyLongPress = true;
                    handleMarkdownCopyAction();
                }, 500);
            });

            shareBtnDefault.addEventListener('mouseup', function(e) {
                if (e.button !== 0) return;
                clearTimeout(copyLongPressTimer);
                if (!isCopyLongPress) {
                    handleShareAction();
                }
            });

            shareBtnDefault.addEventListener('mouseleave', function() {
                clearTimeout(copyLongPressTimer);
            });

            shareBtnHover.addEventListener('click', function(e) {
                e.stopPropagation();
            });

            shareBtnHover.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                isCopyLongPress = false;
                copyLongPressTimer = setTimeout(function() {
                    isCopyLongPress = true;
                    handleMarkdownCopyAction();
                }, 500);
            });

            shareBtnHover.addEventListener('mouseup', function(e) {
                if (e.button !== 0) return;
                clearTimeout(copyLongPressTimer);
                if (!isCopyLongPress) {
                    handleShareAction();
                }
            });

            shareBtnHover.addEventListener('mouseleave', function() {
                clearTimeout(copyLongPressTimer);
            });

            copyBtnDefault.addEventListener('click', function(e) {
                e.stopPropagation();
            });

            copyBtnDefault.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                e.preventDefault();
                isCopyLongPress = false;
                copyLongPressTimer = setTimeout(function() {
                    isCopyLongPress = true;
                    handleCleanCopyAction();
                }, 500);
            });

            copyBtnDefault.addEventListener('mouseup', function(e) {
                if (e.button !== 0) return;
                clearTimeout(copyLongPressTimer);
                if (!isCopyLongPress) {
                    handleCopyAction();
                }
            });

            copyBtnDefault.addEventListener('mouseleave', function() {
                clearTimeout(copyLongPressTimer);
            });

            copyBtnHover.addEventListener('click', function(e) {
                e.stopPropagation();
            });

            copyBtnHover.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                e.preventDefault();
                isCopyLongPress = false;
                copyLongPressTimer = setTimeout(function() {
                    isCopyLongPress = true;
                    handleCleanCopyAction();
                }, 500);
            });

            copyBtnHover.addEventListener('mouseup', function(e) {
                if (e.button !== 0) return;
                clearTimeout(copyLongPressTimer);
                if (!isCopyLongPress) {
                    handleCopyAction();
                }
            });

            copyBtnHover.addEventListener('mouseleave', function() {
                clearTimeout(copyLongPressTimer);
            });

            searchBtnDefault.addEventListener('click', function(e) {
                e.stopPropagation();
                handleSearchAction();
            });

            searchBtnHover.addEventListener('click', function(e) {
                e.stopPropagation();
                handleSearchAction();
            });
        }
    }

    if (isHorizontalLayout) {
        popupBox.appendChild(defaultState);   // [SHADOW]
    } else {
        popupBox.appendChild(defaultState);   // [SHADOW]
        popupBox.appendChild(hoverState);     // [SHADOW]
    }

    popup.addEventListener('mouseenter', function() {
        resetPopupTimer();
    });

    popup.addEventListener('mouseleave', function() {
        resetPopupTimer();
    });

    popup.addEventListener('mousemove', function() {
        resetPopupTimer();
    });

    document.body.appendChild(popup);

    requestAnimationFrame(function() {
        positionPopup();
        resetPopupTimer();
    });
}

function removePopup() {
    if (isClosing) return;

    isClosing = true;
    popupGeneration++; // [ADDED] cancel any popup creation still in progress

    if (popupTimer) {
        clearTimeout(popupTimer);
        popupTimer = null;
    }

    // Save position before destroying
    var savedPosition = lastPopupPosition;

    destroyPopup();

    selectedText = '';
    lastSelectedText = '';
    lastPopupPosition = null;
    lastSelectionRects = null;
    savedInputElement = null;
    savedMousePosition = null;

    // Restore position for tooltip
    lastPopupPosition = savedPosition;

    setTimeout(function() {
        closedByTimer = false;
        isClosing = false;
    }, 100);
}

function isPrintableKey(e) {
    if (!e || !e.key) return false;
    if (e.ctrlKey || e.altKey || e.metaKey) return false;
    if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return false;
    if (e.key === 'Escape' || e.key === 'Tab') return true;
    if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End' || e.key === 'PageUp' || e.key === 'PageDown') return true;
    if (e.key === 'Backspace' || e.key === 'Delete') return true;
    if (e.key.length === 1) return true;
    return false;
}

function isFocusInEditable() {
    const active = document.activeElement;
    if (!active) return false;
    if (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') return true;
    if (active.isContentEditable) return true;
    return false;
}

function handleReposition() {
    if (popup) {
        positionPopup();
    }
}

document.addEventListener('keydown', function(e) {
    if (!isExtensionContextValid()) return;
    if (isClosing) return;
    if (!popup) return;

    if (isFocusInEditable()) return;

    if (e.ctrlKey || e.altKey || e.metaKey) {
        if (e.key === 'c' || e.key === 'C' || e.key === 'a' || e.key === 'A' || e.key === 'f' || e.key === 'F' || e.key === 'v' || e.key === 'V') {
            return;
        }
        return;
    }

    if (isPrintableKey(e)) {
        // Only typing keys are swallowed; navigation keys (Esc, Tab, arrows, Page/Home/End, Space) still reach the page
        const swallow = (e.key.length === 1 && e.key !== ' ') || e.key === 'Backspace' || e.key === 'Delete'; // [ADDED]
        if (swallow) { // [ADDED]
            e.preventDefault();
            e.stopPropagation();
        } // [ADDED]
        removePopup();
    }
}, true);

document.addEventListener('scroll', function() {
    handleReposition();
}, true);

window.addEventListener('resize', function() {
    handleReposition();
});

if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function() {
        handleReposition();
    });
    window.visualViewport.addEventListener('scroll', function() {
        handleReposition();
    });
}

document.addEventListener('mousedown', function(e) {
    if (!isExtensionContextValid()) return;

    if (popup && popup.contains(e.target)) {
        return;
    }

    isMouseSelection = true;

    // Multi-click (double/triple): keep the popup, mouseup will update it for the new selection
    if (e.detail >= 2) return; // [ADDED]

    if (isFocusInEditable()) {
        if (popup) {
            removePopup();
        }
        return;
    }

    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) {
        const text = selection.toString().trim();
        if (text && text === lastSelectedText) {
            const range = selection.getRangeAt(0);
            if (range) {
                const rect = range.getBoundingClientRect();
                if (e.clientX >= rect.left && e.clientX <= rect.right &&
                    e.clientY >= rect.top && e.clientY <= rect.bottom) {
                    clickOnSelectedText = true;
                }
            }
            return;
        }
    }

    if (popup && !popup.contains(e.target)) {
        ignoreNextMouseUp = true;
        lastSelectedText = '';
        selectedText = '';
        closedByTimer = false;
        removePopup();
    }
});

document.addEventListener('keydown', function(e) {
    if (e && e.key) {
        if (e.key === 'Shift' || e.key.startsWith('Arrow')) {
            isMouseSelection = false;
        }
    }
});

document.addEventListener('selectionchange', function() {
    if (!isExtensionContextValid()) return;
    if (isClosing) return;

    if (!isMouseSelection) {
        return;
    }

    const now = Date.now();
    if (now - lastSelectionChange < 100) {
        return;
    }
    lastSelectionChange = now;

    if (selectionTimer) {
        clearTimeout(selectionTimer);
    }

    selectionTimer = setTimeout(async function() {
        const text = getInputSelectedText();

        if (!text) {
            if (popup) {
                removePopup();
            }
            return;
        }

        const activeEl = document.activeElement;
        if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable)) {
            savedInputElement = activeEl;
        }

        const hostname = getCurrentHostname();
        if (hostname) {
            const disabled = await getSyncedValue(STORAGE_KEY, []);
            if (disabled && disabled.includes(hostname)) {
                if (popup) removePopup();
                return;
            }
            
            const editableDisabled = await getSyncedValue(EDITABLE_DISABLED_KEY, []);
            if (editableDisabled && editableDisabled.includes(hostname) && isSelectionInEditable()) {
                if (popup) removePopup();
                return;
            }
        }

        if (text === lastSelectedText) {
            if (popup) {
                positionPopup();
                resetPopupTimer();
            }
            return;
        }

        lastSelectedText = text;
        selectedText = text;

        await updateSelectionPopup();
    }, 300);
});

document.addEventListener('mouseup', async function() {
    if (!isExtensionContextValid()) return;

    if (clickOnSelectedText) {
        clickOnSelectedText = false;
        if (popup) {
            removePopup();
        }
        return;
    }

    if (ignoreNextMouseUp) {
        ignoreNextMouseUp = false;
        return;
    }

    if (isClosing) return;

    if (closedByTimer) {
        const selection = window.getSelection();
        if (selection) {
            selection.removeAllRanges();
        }
        if (popup) {
            removePopup();
        }
        return;
    }

    const text = getInputSelectedText();

    if (!text) {
        if (popup) {
            removePopup();
        }
        return;
    }

    if (text === lastSelectedText) {
        if (popup) {
            positionPopup();
            resetPopupTimer();
        }
        return;
    }

    const hostname = getCurrentHostname();
    if (hostname) {
        const disabled = await getSyncedValue(STORAGE_KEY, []);
        if (disabled && disabled.includes(hostname)) {
            if (popup) removePopup();
            return;
        }
        
        const editableDisabled = await getSyncedValue(EDITABLE_DISABLED_KEY, []);
        if (editableDisabled && editableDisabled.includes(hostname) && isSelectionInEditable()) {
            if (popup) removePopup();
            return;
        }
    }

    lastSelectedText = text;
    selectedText = text;

    await updateSelectionPopup();
});

document.addEventListener('dblclick', async function(e) {
    if (!isExtensionContextValid()) {
        return;
    }
    if (isClosing) {
        return;
    }
    if (isCreatingPopup) {
        return;
    }

    const hostname = getCurrentHostname();
    if (hostname) {
        const disabled = await getSyncedValue(STORAGE_KEY, []);
        if (disabled && disabled.includes(hostname)) {
            if (popup) removePopup();
            return;
        }
        
        const editableDisabled = await getSyncedValue(EDITABLE_DISABLED_KEY, []);
        if (editableDisabled && editableDisabled.includes(hostname)) {
            const target = e.target;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
                return;
            }
        }
    }

    const target = e.target;
    if (!target) {
        return;
    }

    const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
    if (!isInput) {
        return;
    }

    const selection = window.getSelection();
    const selText = selection ? selection.toString() : ''; // [CHANGED] no trim: whitespace selection counts as a selection

    if (selText && selText.length > 0) {
        return;
    }

    const hasText = await hasClipboardText();
    if (!hasText) {
        return;
    }

    // Re-check after await: another call may have started creating the popup meanwhile
    if (isCreatingPopup) return; // [ADDED]

    e.preventDefault();

    savedInputElement = target;
    savedMousePosition = { x: e.clientX, y: e.clientY };

    lastSelectedText = '';
    selectedText = '';

    isCreatingPopup = true; // [ADDED]

    try { // [ADDED]
        if (popup) {
            destroyPopup();
        }

        await createPopup();
    } finally { // [ADDED]
        isCreatingPopup = false; // [ADDED]
    } // [ADDED]
});

chrome.storage.onChanged.addListener(function(changes, namespace) {
    if (namespace === 'sync' || namespace === 'local') {
        if (changes[STORAGE_KEY] || changes[EDITABLE_DISABLED_KEY]) {
            const hostname = getCurrentHostname();
            if (hostname) {
                const newSites = changes[STORAGE_KEY] ? changes[STORAGE_KEY].newValue || [] : [];
                const newEditableSites = changes[EDITABLE_DISABLED_KEY] ? changes[EDITABLE_DISABLED_KEY].newValue || [] : [];
                if (newSites.includes(hostname) || (newEditableSites.includes(hostname) && isSelectionInEditable())) {
                    removePopup();
                }
            }
        }
        if (changes[LAYOUT_KEY]) {
            getLayoutFromStorage(function(value) {
                isHorizontalLayout = value;
            });
        }

        // [COMPACT]
        if (changes[COMPACT_KEY]) {
            getSyncedValue(COMPACT_KEY, false).then(function(isCompact) {
                if (popupBox) popupBox.classList.toggle('compact', !!isCompact);
            });
        }
        
        if (changes[THEME_KEY]) {
            getSyncedValue(THEME_KEY, false).then(function(isInverted) {
                const isDarkSystem = window.matchMedia('(prefers-color-scheme: dark)').matches;
                currentIconMode = (isDarkSystem && !isInverted) || (!isDarkSystem && isInverted) ? 'dark' : 'light';

                if (popup) {
                    removePopup();
                    if (selectedText) updateSelectionPopup();
                }
            });
        }
    }
});

function notifyBackground() {
    if (window !== window.top) return; // [ADDED] only the top frame notifies; background ignores other frames anyway
    const hostname = getCurrentHostname();
    if (hostname) {
        chrome.runtime.sendMessage({
            action: 'content_script_ready',
            hostname: hostname
        });
    }
}

getLayoutFromStorage(function(value) {
    isHorizontalLayout = value;
    setTimeout(notifyBackground, 100);
});

preloadIcons();
