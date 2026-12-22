<div align="center">  
    <img src="https://github.com/2boom-ua/minimenu/blob/main/icons/icon-128.png?raw=true" alt="" width="128" height="128">
</div>

# Text Mini Menu

A compact menu that appears when you select text on a webpage. It provides quick access to useful text actions without getting in your way.

![Version](https://img.shields.io/badge/version-3.9-green.svg)


<div align="center">  
    <img src="https://github.com/2boom-ua/minimenu/blob/main/icons/minimenu.png?raw=true" alt="" width="400" height="257">
</div>


## Features

- **Copy** selected text to clipboard — works like Ctrl+C, so formatting (links, bold, lists) is preserved when pasting into rich-text editors.
- **Search** selected text using the browser's default search engine.
- **Share** selected text via native Web Share API (or copy as Markdown link `[text](url)` if Web Share is unavailable).
- **Paste** clipboard content into active input field (available in INPUT, TEXTAREA, contenteditable).
- **Paste on double-click** — double-click an empty input field to get the popup at the click point when the clipboard contains text.
- **Cut** selected text from input field (available in INPUT, TEXTAREA, contenteditable). Uses the native cut command, so undo (Ctrl+Z) keeps working.
- **Smart popup positioning** with multi-line selection support.
- **Auto-reposition** on scroll and window resize.
- **Automatic popup closing** after 10 seconds of inactivity.
- **Closes when you type** — the popup disappears as soon as you start typing.
- **Theme-aware** light/dark mode support.
- **Invert theme** — manually toggle the menu's appearance between light and dark, overriding system preferences. The change is applied immediately.
- **Disable extension on specific domains** — disable the menu on specific sites via context menu.
- **Disable in editable fields on specific domains** — turn off the menu inside input fields for a site while keeping it for regular text.
- **Switch between vertical and horizontal menu layout** — choose your preferred popup style via context menu. The vertical layout shows icons and expands with text labels when you hover the menu; the horizontal layout shows text labels only, in a single row, separated by dividers. The new layout is applied the next time the popup appears.
- **Compact mode (icons only)** — hide text labels via context menu. In the horizontal layout the buttons show only icons and the dividers are hidden; in the vertical layout the menu stays compact and no longer expands with labels on hover. The change is applied to an open popup immediately.
- **Long press on Copy button** — copies the selection as plain text: the same text as a regular copy, but with all formatting (links, bold, lists, colors) removed.
- **Long press on Share button** — copies selected text as a Markdown link (`[text](url)`) to the clipboard.
- **Confirmation toast** — a short notification appears after copying as plain text or as a Markdown link.
- **Isolated from website styles** — the popup is rendered in a Shadow DOM, so a page's CSS cannot distort its size or appearance.
- **Settings sync** — layout, compact mode, theme and disabled-sites lists are stored in your Chrome profile and sync across your devices (falls back to local storage if sync is unavailable).
- **Localized interface** — available in 10 languages: English, Ukrainian, Russian, Polish, German, French, Spanish, Italian, Simplified Chinese, and Traditional Chinese.

## Supported content

| Type | Actions |
|------|---------|
| Regular text (non-editable) | Copy, Search, Share |
| Input fields (INPUT, TEXTAREA, contenteditable) | Cut, Paste, Copy |

## Context menu

Right-click on a page and open **Text Mini Menu**. The items are split into two groups:

| Group | Items |
|-------|-------|
| **Current site** (applies only to the active domain) | Disable / enable on this site; disable / enable in editable fields |
| *(separator)* | |
| **Global** (applies everywhere) | Switch vertical / horizontal layout; Compact mode (icons only) / Show labels; Invert theme / Use system theme |

## Installation

### From Chrome Web Store or Edge Add-ons
[![Available in the Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install-blue?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/text-mini-menu/gealibgfjafhpednkbekefbhomkhdhfi)
[![Available in Microsoft Edge Add-ons](https://img.shields.io/badge/Microsoft%20Edge%20Add--ons-Install-0078D7?logo=microsoftedge&logoColor=white)](https://microsoftedge.microsoft.com/addons/detail/text-mini-menu/ijpbfhbbdngpebnhpmdfbiiaoepfdoip)

### Manual Installation (Developer Mode)

1. Download or clone the repository.
2. Open `chrome://extensions/` or `edge://extensions/`.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the extension folder.

## Permissions

- `search`
- `clipboardWrite`
- `clipboardRead`
- `storage`
- `contextMenus`
- `tabs`

## Project structure

```text
background.js
minimenu.js
storage-utils.js
manifest.json
icons/
_locales/
```

## Browser compatibility

- Chrome
- Edge
- Brave
- Opera
- Vivaldi
- Chromium

## Privacy

- No analytics
- No tracking
- No external servers
- All processing is performed locally

## License

Copyright © 2026 2boom.
