src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
edit('scripts/coverage.ts',
 ("import { LISTENING_FORMAT, PASSAGE_FORMAT, mockSupply } from '../src/lib/mock.ts'\n",
  "import type { CheckedFile, CheckedVocab } from '../src/lib/checked.ts'\nimport { LISTENING_FORMAT, PASSAGE_FORMAT, mockSupply } from '../src/lib/mock.ts'\n"),
 ("    const grammar = optional<GrammarFile>(join(DATA, 'grammar', `${lv}.json`))\n    return [",
  "    const grammar = optional<GrammarFile>(join(DATA, 'grammar', `${lv}.json`))\n    // A mock exam can only use words with judged options, so the words are counted with their option sets.\n    const sets = optional<CheckedFile>(join(DATA, 'checked', `${lv}.json`))?.vocab ?? {}\n    return ["),
 ("        vocab: optional<VocabItem[]>(join(DATA, 'vocab', `${lv}.json`)) ?? [],",
  "        vocab: (optional<VocabItem[]>(join(DATA, 'vocab', `${lv}.json`)) ?? []).map((v): VocabItem => (sets[v.id] ? { ...v, checked: sets[v.id] as unknown as CheckedVocab } : v)),"))
