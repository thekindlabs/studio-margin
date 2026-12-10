# Chrome Web Store listing: copy and paste

## Store listing tab

**Name** (taken from the manifest): Studio Margin

**Summary** (taken from the manifest): A warm notepad that stays open beside any site. Multiple notes,
favourites, search, flowcharts and wallpapers.

**Category:** Productivity > Workflow & Planning

**Language:** English

**Description:**

```text
Studio Margin is a notepad that sits beside any website, so you can take notes without leaving the page. It's made for design students who research, sketch ideas and plan work in the browser.

NOTES
• Keep notes for everywhere, per website, or per tab
• Several notes at once, with colours, favourites and search
• Right-click selected text on a page to save it with its source

FLOWCHARTS
• Drag shapes onto a canvas and connect them
• Label decisions with Yes and No
• Open a chart in a full tab when you need more room

MAKE IT YOURS
• Light and dark themes, accent colours, density and font size
• A wallpaper or tint for each note

TAKE IT WITH YOU
• Copy text straight into FigJam
• Export notes and flowcharts as text, Markdown, Mermaid or SVG

PRIVATE BY DEFAULT
Your notes are stored on your own device. There is no account, no server and no tracking.
```

**Images** (in this folder):

| Dashboard field | File |
|---|---|
| Store icon (128x128) | `../icons/icon128.png` |
| Screenshots (1280x800) | `screenshots/` |
| Small promo tile (440x280) | `promo-440x280.png` |

**Support URL:** https://github.com/thekindlabs/studio-margin/issues

## Privacy tab

**Single purpose:**

```text
A notepad in the browser side panel for writing notes and simple flowcharts while browsing.
```

**Permission justifications:**

| Permission | Paste this |
|---|---|
| sidePanel | Shows the notepad beside the page, which is the extension's main interface. |
| storage | Saves the user's notes and settings on their device. |
| unlimitedStorage | Notes and user-uploaded wallpaper images can exceed the default local storage limit. |
| tabs | Reads the active tab's address and title so notes can be kept per website or per tab, and can follow the user when they switch tabs. Nothing is transmitted. |
| contextMenus | Adds a right-click item that saves the selected text into the user's note. |

**Remote code:** No, I am not using remote code.

**Data usage** (what to tick, given how the extension works):

- Tick **Web history**: website names are stored locally for per-site notes.
- Tick **Website content**: selected text is stored when the user chooses to add it.
- Leave the other categories unticked.
- Tick all three certification statements (no selling, no unrelated use, no creditworthiness use).

**Privacy policy URL:** https://github.com/thekindlabs/studio-margin/blob/main/PRIVACY.md
(this link works only after `PRIVACY.md` is on `main` on GitHub)

## Distribution tab

**Visibility:** Unlisted while friends are reviewing (anyone with the link can install), then Public.

## Test instructions (for the reviewer)

```text
No account is needed. Click the toolbar icon to open the side panel. Type a note, switch tabs, and the note remains. In settings, "Notes shown per" switches between global, site and tab notes. Open the Flowchart tab and click Box to add a shape. Select text on any page, right-click, and choose "Add selection to Studio Margin".
```
