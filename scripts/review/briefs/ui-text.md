
## What to check: every interface string, in both languages

Files to read in full: `src/i18n/zh-Hant.json` and `src/i18n/en.json` (the same keys in both), plus `index.html`, `public/manifest*` or the PWA manifest in `vite.config.ts` (app name, description, language), and any text in `src/pages/About.tsx`. A script has already confirmed that both files have the same keys and placeholders; its notes are in `scripts/review/out/i18n.json` (unused keys, Latin words left in Chinese strings).

Read as a native Taiwanese editor and as an English copy editor. For every key:
- Chinese: natural interface wording as used in Taiwan apps (設定, 儲存, 匯出, 匯入, 載入, 搜尋, 檔案, 資料, 螢幕, 連結, 預設, 支援, 離線, 複習, 測驗, 登入…), never mainland wording (设置／設置, 保存, 导出／導出, 加載, 搜索, 文件, 數據, 屏幕, 鏈接, 默認, 支持 for "support" is fine in both, 離線 fine), Traditional characters only, full-width punctuation with Chinese, no leftover English that should be translated, consistent words for the same thing across keys (always the same word for lesson, review, mistake, checkpoint, mock exam, streak, furigana, romaji).
- English: natural, consistent capitalisation style, consistent terms, no typos.
- Both languages say the same thing, and placeholders such as `{count}` sit in a natural place. Plural handling: "1 words" and similar are minor.
- Japanese inside strings: correct, with the right reading where one is given.
- Labels are short enough for a button on a 375 px wide phone screen (very long labels are minor, with a shorter suggestion).
- The app name, the page title and description, the `lang` attribute, and the manifest fields are right in both languages.
- Text that promises something the app does not do, or that is factually wrong about the JLPT, is major.

Use `item` = the key name, and `location` = the file and key.
