
## What to check: that the text is original

The site's rule: do not copy text or examples from Bunpro, JLPT Sensei, Tae Kim, textbooks or any other copyrighted source. A full comparison is impossible, so this is a spot check.

Your sample: `scripts/review/out/samples/originality.json` holds randomly chosen Japanese example sentences, reading-passage sentences and English explanation sentences from every level, each with its file and id.

For each sample entry:
1. Search the web for the exact sentence in quotation marks (Japanese sentences without furigana markup; for English, a distinctive stretch of 8–12 words in quotation marks). Search only the sentence itself: add no names, no site name and no personal details to the query.
2. A hit on a study site, textbook companion page, dictionary of example sentences (Tatoeba, Weblio, Jisho, Bunpro, JLPT Sensei, Tae Kim, Maggie Sensei, Imabi, Wasabi, Nihongo no Mori and so on) with the same or nearly the same sentence is a finding. Very short everyday sentences (これは本です。) will match everywhere and prove nothing: skip those and say how many you skipped.
3. For a hit, record the URL, the matching text and how close it is. An identical distinctive sentence or explanation from a commercial site or textbook is critical; a near copy is major; a coincidental match of a generic sentence is not a finding.

Also read the grammar explanations of ten sampled points (the `explanationPoints` list in the sample file gives ids) next to the corresponding public pages if a search for a distinctive phrase finds one, and say whether structure and wording look independent.

`checked` is the number of entries you actually searched. In your findings file, add a top-level field `"notes"` saying how many entries were searched, how many were skipped as too generic, and which search tool you used. If you have no web search tool, say so in `notes`, set `checked` to 0 and return no findings.

Use `item` = the id of the sentence's item, and `location` = file and id.
