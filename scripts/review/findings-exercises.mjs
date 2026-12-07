// Writes scripts/review/out/findings/exercises.json from the triaged results of
// questions.ts (out/questions.json), logic.ts, context.ts and samples.ts.
//   node scripts/review/findings-exercises.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const here = new URL('.', import.meta.url)
const q = JSON.parse(readFileSync(new URL('./out/questions.json', here), 'utf8'))
const totals = q.questionsGenerated.totals
const generated = Object.values(totals).reduce((a, b) => a + b, 0)
const LOGIC_CHECKS = 62 // checks printed by logic.ts over its six modes

// ---------- word pairs a teacher would accept as the same answer (picked by hand) ----------
const PICKS = {
  N5: [['開く（あく）', '開ける（あける）'], ['あれ', 'それ'], ['生徒', '学生']],
  N4: [
    ['妻', '家内'], ['娘', 'お嬢さん'], ['夫', 'ご主人'], ['あげる', '差し上げる'], ['差し上げる', 'くださる'], ['もらう', 'いただく'],
    ['いらっしゃる', 'おいでになる'], ['やめる', '止める'], ['引っ越す', '移る'], ['アルバイト', 'パート'], ['放送', '番組'],
  ],
  N3: [
    ['つぐ', '注ぐ'], ['首都', '都'], ['温度', '気温'], ['出版', '発行'], ['それでも', 'だが'], ['それでも', 'だけど'], ['広がる', '広まる'],
    ['茹でる', '煮る'], ['食物', '食糧'], ['愛（', '恋'], ['愛情', '恋'], ['抱く（だく）', '抱える'], ['抱える', '抱く（いだく）'], ['冷ます', '冷やす'],
    ['のち', '後（ご）'], ['失う', '亡くす'], ['能力', '実力'], ['上司', '目上'], ['グループ', '群'], ['分ける', '割る'], ['つなぐ', '結ぶ'],
    ['済ませる', '終える'], ['少々', '多少'], ['散らす', '撒く'], ['計（', '合計'], ['越す', '越える'], ['生まれ', '誕生'], ['国境', '境'],
    ['それぞれ', '一人一人'], ['人生', '生命'],
  ],
  N2: [
    ['枯れる', 'しぼむ'], ['終了', '〜おしまい'], ['時速', '速力'], ['あてはまる', '当てはめる'], ['裏返す', 'ひっくり返す'], ['限り', '限度'],
    ['広さ', '面積'], ['休養', '一休み'], ['詰まる', 'ふさがる'], ['手入れ', '整備'], ['実習', '稽古'],
    ['いよいよ', 'ようやく'], ['荒い', '乱暴'], ['〜集', 'コレクション'],
  ],
  N1: [
    ['逃れる', '免れる'], ['浪費', '無駄遣い'], ['セール', '売り出し'], ['沈黙', '無言'], ['迅速', '速やか'], ['配分', '配給'], ['配布', '配給'],
    ['育ち', '成育'], ['育ち', '発育'], ['告白', '白状'], ['書き取る', '記す'], ['脅す', '脅かす'], ['子息', 'せがれ'], ['同等', '対等'],
    ['緩む', 'たるむ'], ['華やか', '華々しい'], ['ごまかす', '欺く'], ['とがめる', 'なじる'], ['投げ出す', '放り出す'], ['案じる', '危ぶむ'],
    ['滑らか', '円滑'], ['見逃す', '逃す（'], ['準じる', '即する'], ['巧み', '巧妙'], ['名残', '遺跡'], ['着手', '着工'], ['お産', '出生（しゅっしょう）'],
    ['回収', '徴収'], ['やりとげる', '仕上げる'], ['墜落', '転落'],
  ],
}
const FIRST_GLOSS_RULE = { N5: 16, N4: 18, N3: 116, N2: 54, N1: 128 } // pairs.mjs <level> first

const starts = (label, pick) => {
  const word = label.slice(label.indexOf(' ') + 1)
  return pick.includes('（') ? word.startsWith(pick) : word.startsWith(pick + '（')
}
function resolve(level) {
  const pairs = q.vocabPossiblyAlsoCorrectPairs[level]
  const out = []
  for (const [a, b] of PICKS[level]) {
    const hit = pairs.find((p) => (starts(p.target, a) && starts(p.distractor, b)) || (starts(p.target, b) && starts(p.distractor, a)))
    if (!hit) {
      console.log(`!! ${level}: pair not found: ${a} / ${b}`)
      continue
    }
    const en = (m) => m.split('｜')[0].split(';').slice(0, 3).join(';').trim()
    out.push(`${hit.target} "${en(hit.targetMeaning)}" ↔ ${hit.distractor} "${en(hit.distractorMeaning)}"`)
  }
  return out
}

const f = []
const add = (severity, level, item, location, problem, fix) => f.push({ severity, level, item, location, problem, fix })

// =====================================================================================
// critical
// =====================================================================================

add(
  'critical',
  'all',
  'kanji-reading key differs from the listed reading',
  'src/lib/checkpoint.ts kanjiReadingQuestion() and contextQuestion(); data n3-v-1415, n3-v-1238, n2-v-0098, n2-v-0065, n1-v-0085, n1-v-0170, n1-v-0149',
  'Seven words are listed with one reading, but their example sentence uses the voiced (rendaku) reading, and the kanji-reading question takes its key from the sentence. For six of them a generated question shows the word\'s own listed reading as a WRONG option: n3-v-1415 玉 (listed たま; 「百円玉」 key だま, option たま marked wrong), n3-v-1238 狩り (かり; 「紅葉狩り」 key がり), n2-v-0098 〜歩 (ほ; 「1万歩」 key ぽ), n2-v-0065 〜沿い (そい; 「川沿い」 key ぞい), n1-v-0085 心地 (ここち; 「座り心地」 key ごこち), n1-v-0170 竿 (さお; 「物干し竿」 key ざお). n1-v-0149 細工 (さいく; 「ガラス細工」 ざいく) has the same mismatch. For 玉, 狩り, 心地, 竿 and 細工 the word-in-context question shows the option with the listed reading although the sentence needs the voiced one. Flashcards, typed-reading and listening teach たま; the checkpoint and mock exam then mark たま wrong. (out/questions.json: kanjiRead.exampleReadingDiffers, kanjiRead.distractorIsListedReading, context.readingDiffersFromExample.)',
  'Data: give each of the seven words an example in which it is read as listed (the word on its own, e.g. 玉 as たま), or change the entry to the compound that is actually taught (百円玉 ひゃくえんだま). Code: in kanjiReadingQuestion() never add a candidate equal to the item\'s listed reading (hiragana of v.reading without 〜), and add a content test: for a word whose example target equals the word, the reading of the target in example.furigana must equal v.reading.',
)

add(
  'critical',
  'all',
  'kanji-reading distractor is another accepted reading',
  'src/lib/checkpoint.ts kanjiReadingQuestion() / mutateReading() (also used by the mock exam, checkpoint, placement and kanji drill)',
  'Wrong options are made by changing voicing / vowel length of the right reading, or by taking "the same kanji read another way elsewhere in the level". Nothing checks that the result is not a second accepted reading of the same word in that sentence. 244 word/option pairs are readings JMdict lists for the same written form (73 in the same dictionary entry); about 25 are right in the sentence shown, so the question has two correct options and marks one wrong: n5-v-0342 背 「妹は母より背が高いです」 key せい, wrong option せ (the usual reading of 背が高い); n3-v-1941 本当 key ほんと, wrong option ほんとう; n3-v-0362 / n3-v-0363 行き (いき ↔ ゆき, each offered as wrong for the other); n3-v-0574 描く 「絵を描いている」 key かいて, wrong えがいて; n3-v-1195 悪口 わるくち / わるぐち; n3-v-0474 得る 「起こり得る」 うる / える; n3-v-1745 端 はし / はじ; n3-v-1647 何か なにか / なんか; n2-v-1496 放る 「放っておく」 ほうって / ほって; n2-v-0425 着替える きがえ / きかえ; n2-v-1325 早口 はやくち / はやぐち; n2-v-1091 ちり紙 ちりがみ / ちりし; n1-v-1185 愛想 「愛想が悪い」 key あいそう, wrong あいそ (the standard reading); n1-v-2515 避ける 「水たまりを避けながら」 よけ / さけ; n1-v-1497 先 「先に一度話した」 key せん, wrong さき; n1-v-1286 依存 いぞん / いそん; n1-v-1018 共存 きょうぞん / きょうそん; n1-v-2282 免れる まぬがれた / まぬかれた; n1-v-1272 行き違い いき / ゆき; n1-v-0597 埋める 「顔を埋めて」 うずめて / うめて; n1-v-2513 欲深い よくふかい / よくぶかい; n1-v-0950 寄贈 きぞう / きそう; n1-v-0889 換算 かんさん / かんざん; n1-v-1154 湿気る しける / しっける; n1-v-2623 万人 ばんにん / まんにん. Most were produced with all four seeds. Full list: out/questions.json → issues["kanjiRead.distractorValidReading"].',
  'Add an optional `readings` array (other accepted readings) to the vocabulary schema and fill it for the words above; in kanjiReadingQuestion() drop every candidate whose reading of the whole target is in `readings`, and in the fallback (`same`) drop readings that come from another vocabulary item with the same `word` unless the two items are in a hand-made "sentence decides" list. Add a build-time check (scripts/review/questions.ts auditKanjiRead does it with JMdict) that fails when a wrong option is a dictionary reading of the same written form in the same entry.',
)

add(
  'critical',
  'all',
  'kanji-writing distractor is an accepted spelling',
  'src/lib/checkpoint.ts kanjiWritingQuestion() (homophone kanji from homophoneKanji()); also the mock exam and checkpoint',
  'For a word written with one kanji plus kana the wrong options are kanji with the same reading, which often gives another correct spelling of the same word; `alt` is not consulted. 88 word/option pairs are spellings of the same JMdict entry that are not marked rare (N5 5, N4 3, N3 56, N2 7, N1 17); about 30 are acceptable in the sentence shown, so two options are right: n5-v-0525 初め → 始め offered as wrong with every seed although 始め is the item\'s own `alt`; n4-v-0593 取り替えて / 取り換えて; n3-v-1970 街 / 町 「友達と街へ買い物に」; n3-v-0647 河 / 川; n3-v-1735 「熱を測って」 / 計って; n3-v-1733 「タイムを計りました」 / 測りました; n3-v-1734 「砂糖を量ります」 / 計ります; n3-v-1219 産みました / 生みました; n3-v-0562 「電池を…替えた」 / 換えた; n3-v-0563 「空気を換えましょう」 / 替えましょう; n3-v-0344 「努力の現れ」 key 現れ, wrong 表れ (表れ is the usual spelling here); n3-v-0533 降ろして / 下ろして; n3-v-1715 「太陽が昇る」 / 上る; n3-v-1962 「雪が混じって」 / 交じって; n2-v-1300 始めに ↔ n2-v-1301 初めに (each offered as wrong for the other; 「始めに、今日の会議の目的を説明します」 is normally 初めに); n2-v-0188 煎る ↔ n2-v-0189 炒る; n2-v-0644 捜した / 探した; n1-v-2521 善し悪し / 良し悪し (良し悪し is the more common spelling); n1-v-2335 身の回り / 身の周り; n1-v-0297 尊い ↔ n1-v-0298 貴い; n1-v-0301 尊ぶ / 貴ぶ; n1-v-0703 お使い / お遣い; n1-v-0684 「本棚に収まった」 / 納まった; n1-v-2520 良し / 善し. Full list: out/questions.json → issues["kanjiWrite.distractorValidSpelling"] (sameEntry: true, rareForm: false) and issues["kanjiWrite.distractorIsAlt"].',
  'In kanjiWritingQuestion(): (1) skip a candidate that equals one of `v.alt` (in the inflected form shown); (2) skip a candidate when the dictionary form with that kanji is another vocabulary word of any level with the same reading (pass a Set of "word|reading" built once from all levels) — this removes the 異字同訓 pairs unless they are put on a reviewed allow-list of pairs the sentence really separates (早い/速い, 暖かい/温かい, 乗せる/載せる …); (3) add the missing spellings to `alt` (取り換える, 身の周り, 良し悪し, お遣い, 始め …). Change the example of n3-v-0344 to one where 現れ is the only spelling, or key 表れ.',
)

add(
  'critical',
  'all',
  'typed reading rejects a correct reading',
  'src/lib/questions.ts vocabTypeQuestion() (no `accept` list) + src/components/Session.tsx line 194 `checkReading(input, q.reading, q.accept ?? [q.word])`',
  'The typed-reading question shows the word in kanji with its meaning and accepts only the one reading stored on the item (or the word itself). A second standard reading with the same meaning is marked wrong, and the wrong answer resets the card and puts the word on the Mistakes list. 188 words have another common reading in JMdict; clear cases: 明日 (n5 あした: あす and みょうにち rejected; the N4 item 明日 あす rejects あした), 何 (stored なん: なに rejected), 四 (よん / し), 七 (しち / なな), 毎月 (stored まいげつ: まいつき rejected), 毎年 (まいねん / まいとし), 日本 (にほん / にっぽん), 工場 (こうじょう / こうば), 寂しい (さびしい / さみしい), 頬 (ほお / ほほ), 悪口 (わるくち / わるぐち), 梅雨 (つゆ / ばいう), 白髪 (しらが / はくはつ), 牧場 (ぼくじょう / まきば), 一昨日 (stored いっさくじつ: おととい rejected), 一昨年 (いっさくねん / おととし), 愛想 (stored あいそう: あいそ rejected), 尊い (とうとい / たっとい), 本文 (ほんぶん / ほんもん), 情緒 (じょうちょ / じょうしょ), 面目 (めんぼく / めんもく). 42 words are in a level twice with two readings (N5 8, N4 1, N3 22, N2 3, N1 8), so the same kanji is asked twice and each time only one reading counts, with the same or nearly the same meaning shown: 九 きゅう / く (both "nine"), 十 じゅう / とお, 私 わたし / わたくし, 抱く だく / いだく, 行き いき / ゆき, 世論 よろん / せろん, 出生 しゅっしょう / しゅっせい, 重複 じゅうふく / ちょうふく, 早急 そうきゅう / さっきゅう, 獣 けもの / けだもの, 手数 てすう / てかず. Typing an `alt` spelling with a Japanese keyboard is also rejected for 129 words (足 → 脚, 人混み → 人込み, 乱用 → 濫用). Lists: out/questions.json → issues["typed.vocab.rejectsCommonAltReading"], ["typed.vocab.rejectsAltSpelling"], typedAnswers.',
  'vocabTypeQuestion(item, pool) should set `accept` to: item.word, item.alt, the new `readings` field of the item (other accepted readings — fill it for the words above), and the readings of every other vocabulary item with the same `word` (all levels). Keep showing the stored reading as the model answer, and when a different accepted reading was typed say so in the feedback ("also read …").',
)

for (const level of ['N4', 'N3', 'N2', 'N1']) {
  const list = resolve(level)
  const st = q.stats[`vocabPairs.${level}`]
  add(
    'critical',
    level,
    `${level} synonym pairs in meaning questions`,
    'src/lib/questions.ts pickDistractors() / sharesMeaning() (word → meaning, meaning → word, listening, mistakes practice, placement); data: the pairs below',
    `sharesMeaning() only removes a wrong option when one gloss string is exactly the same ("wife" vs "(my) wife" is not). ${level} has ${q.vocabPossiblyAlsoCorrectPairs[level].length} ordered word pairs in the same part-of-speech group whose glosses overlap after normalising (${st ? st.strength4plus + ' with a strong overlap; ' + st.generatedHits + ' drawn together in the generated questions' : ''}); most are harmless ("to wear" above / below the waist), but for these ${list.length} a teacher would accept either word for the meaning shown, or either meaning for the word shown, so the question has two right answers when the pair is drawn (for one word the chance is about 3 in the size of its part-of-speech pool per question, so each is rare, but there are many): ${list.join('; ')}.`,
    `Add these id pairs to an exclusion list that pickDistractors() and matchQuestion() check in both directions (for example content/${level.toLowerCase()}/confusable.json → [[idA, idB], …]; "never pair these"). General guard to add as well: in sharesMeaning() compare normalised glosses (lower case, text in brackets removed, leading "to " removed) and treat an equal first gloss in English or in Chinese as shared — that rule alone separates ${FIRST_GLOSS_RULE[level]} ${level} pairs (node scripts/review/pairs.mjs ${level} first). Candidates for review: out/questions.json → vocabPossiblyAlsoCorrectPairs.${level}.`,
  )
}

add(
  'critical',
  'all',
  'grammar pattern → meaning: near-identical meanings offered together',
  'src/lib/questions.ts grammarPatternQuestion() line 220; data: `similar` of the grammar points below',
  'Wrong options are other points whose English meaning string differs and that are not in `point.similar`. The check is one-way: a point that lists the target as similar, but is not listed back, is still used (286 of the 506 generated hits), and several pairs with practically the same meaning are not cross-listed at all. 301 different pairs of points with a shared gloss were drawn together; these make two right options: N2 n2-g-019 〜ない限り "unless" ↔ n2-g-037 〜ないことには "unless (you first) …"; n2-g-023 〜のみならず ↔ n2-g-025 〜上（に） (both "not only … but also"); n2-g-009 〜つつ／〜つつも ↔ n2-g-040 〜ものの ("although", 雖然…但是…); n2-g-049 〜以上（は）, n2-g-050 〜からには, n2-g-051 〜上は ↔ n2-g-105 〜ことだし ("since", 既然…); n2-g-027 〜すら ↔ n2-g-129 〜に至るまで ("even", 甚至連…); n2-g-061 〜にかけては ↔ n2-g-065 〜ときたら ("when it comes to"); n2-g-036 〜を抜きにして ↔ n2-g-067 〜はさておき ("setting aside"); N3 n3-g-019 〜としても ↔ n3-g-021 〜たって／〜だって ("even if"); n3-g-081 〜ばいいのに, n3-g-082 〜といい ↔ n3-g-114 〜ないかな ("I wish / I hope", 要是…就好了); N1 n1-g-024 〜とて ↔ n1-g-045 〜（よ）うが／〜（よ）うと ↔ n1-g-126 〜ったって ("even if"); n1-g-028 〜の至り ↔ n1-g-128 〜もいいところだ ("the height of"); n1-g-076 〜であれ〜であれ ↔ n1-g-078 〜かれ〜かれ ("whether A or B"); n1-g-066 〜を踏まえて ↔ n1-g-118 〜に照らして ("in light of"); N4 n4-g-028 禁止形 ↔ n4-g-105 〜ちゃだめ (不准…); n4-g-058 〜ところだ ↔ n4-g-010 〜（よ）うとする ("be about to"); n4-g-017 〜たら ↔ n4-g-107 〜場合は (如果…的話); N5 n5-g-041 〜てもいい ↔ n5-g-055 〜ことができる (both 可以… in Chinese). Full list: out/questions.json → issues["grammarPattern.overlap"].',
  'In grammarPatternQuestion() also exclude `p.similar.includes(point.id)`, and exclude a point when a normalised gloss (split on ";" / "；", brackets removed) is shared in either language. Add each pair above to `similar` on both points (a content test should require `similar` to be symmetric).',
)

add(
  'critical',
  'all',
  'kanji meaning question: two kanji with the same meaning',
  'src/lib/kanjiDrill.ts kanjiMeaningQuestion() line 21 (`o.meanings.en[0] !== k.meanings.en[0]`)',
  'Wrong options are any other kanji whose FIRST English meaning differs. 1,170 pairs of kanji in the same level share an English or Chinese meaning (N5 2, N4 27, N3 175, N2 97, N1 869; 129 share one in both languages). Four N1 pairs have exactly the same Chinese text, so the Chinese interface can show two identical options and mark one wrong: 崎 / 岬 「岬角、海角」, 飢 / 餓 「飢餓、挨餓」, 絃 / 弦 「弦、琴弦」, 袈 / 裟 「袈裟」. Other examples: 夕 "evening" with 夜 "night, evening"; 妻 "wife, spouse" with 婦 "woman, lady, wife"; 決 "decide, fix, agree upon" with 定 "determine, fix, decide"; 働 "work" with 職 "post, employment, work"; 加 / 増 (both "add, increase"). The expected share of kanji-meaning questions with two right options is 0.2–0.8% per level (out/questions.json → stats["kanjiMeaning.<level>"], issues["kanjiMeaning.overlap"]).',
  'In kanjiMeaningQuestion() exclude a kanji when ANY meaning is shared in either language: `!o.meanings.en.some((m) => k.meanings.en.includes(m)) && !o.meanings.zhHant.some((m) => k.meanings.zhHant.includes(m))`, and also when the joined Chinese strings are equal. Give the four identical pairs different Chinese glosses.',
)

// =====================================================================================
// major
// =====================================================================================

{
  const list = resolve('N5')
  add(
    'major',
    'N5',
    'N5 pairs with meanings that cannot be told apart',
    'src/lib/questions.ts pickDistractors() / sharesMeaning(); data: the pairs below',
    `N5 has ${q.vocabPossiblyAlsoCorrectPairs.N5.length} ordered pairs with overlapping glosses; nearly all are fine because the brackets separate them (着る / はく, 寒い / 冷たい). For these ${list.length} the meanings shown do not tell the words apart, so a meaning question that draws both is ambiguous: ${list.join('; ')}. (開く / 開ける: the glosses do not say intransitive / transitive.)`,
    'Add the pairs to the same exclusion list as for the other levels (never options of the same question), and say "(something opens)" / "(open something)" in the glosses of 開く / 開ける and similar verb pairs (閉まる / 閉める, 始まる / 始める …).',
  )
}

add(
  'major',
  'all',
  'answers on cards that are not due move the schedule',
  'src/store/progress.ts answer() → src/lib/srs.ts review()',
  'answer() calls review() for every tracked answer, whether or not the card is due. Verified with scripts/review/logic.ts: five correct answers to one word on the same day give intervals 1 → 6 → 15 → 38 → 95 days (card due in 95 days, reps 5). This happens in normal use: a grammar session asks one point up to 4 times (1.6–2.0 answers per point on average; the most-asked point of a session gets 2.2–3.0), so a point met for the first time today is next due in 6, 15 or 38 days instead of tomorrow; a vocabulary session asks about a fifth of its words twice, counting the matching exercise (N5 115 of 497 asked words, N1 408 of 1,870; scripts/review/samples.ts), which sends them 6 days out after the first meeting; repeating a lesson, the conjugation drill or Mistakes practice the same evening multiplies again. The review queue then stays empty while the learner has seen the item only on one day. tests/srs.test.ts covers review() only with one answer per day.',
  'In answer(): for a correct answer (grade >= 3) on a card that exists and is not due (`card.due > today`), do not call review(): keep the card as it is (still count the day and clear the mistake when asked). Apply review() only when the card is new or due; a wrong answer should always apply. Add a store test: three correct answers on day 0 leave iv 1, due day 1.',
)

add(
  'major',
  'all',
  'kanji-reading distractors that cannot be Japanese readings',
  'src/lib/checkpoint.ts mutateReading() (long vowel added, small っ added)',
  'mutateReading() adds う after any o/u-row kana and っ before any k/s/t/p kana, without knowing where one kanji\'s reading ends. Judged against the per-kanji readings in src/data/kanji: of the long-vowel additions only 9–16% give a possible reading (N5 102 of 1,082; N1 660 of 4,089) and of the っ additions 7–16% (N5 46 of 656; N1 439 of 2,728). Impossible Sino-Japanese shapes are 4.7% (N5), 6.2% (N4), 8.4% (N3), 10.0% (N2), 10.7% (N1) of all wrong options, and 11%, 14%, 20%, 24%, 26% of the kanji-reading questions contain at least one; another 11–20% of the options are native words with a stray long vowel or っ. Examples: 月 がつ → がつう, 音楽 → おんがくう, 外国人 → がいこうくじん, 宿題 → しゅっくだい, 歴史 → れきっし, 文化 → ぶうんか, 手術 → しゅじゅっつ, 電力 → でんりょうく, 子供 → こどうも, 机 → つうくえ, 猫 → ねっこ. A learner can cross these out without knowing the word, so the question tests less than it seems (279 questions had three implausible options). The existing test "makes plausible wrong readings" passes anyway. Lists: out/questions.json → issues["kanjiRead.implausible.impossible"] (3,092), ["kanjiRead.implausible.native-odd"] (2,880), stats.kanjiReadDistractors.',
  'Restrict mutateReading(): keep voicing changes, long-vowel removal, っ removal and the look-alike swaps; add う only directly after ゃ/ゅ/ょ or to a one-kana reading (しゅ → しゅう, きょ → きょう, こ → こう), and never add っ. For compounds, prefer real wrong readings: split the reading per kanji with the on/kun readings in src/data/kanji (scripts/review/lib/seg.ts chunk() does this) and replace one kanji\'s part by another on-reading of that kanji or by the reading of a similar kanji. Add the plausibility check of scripts/review/lib/seg.ts judge() to the unit tests.',
)

add(
  'major',
  'all',
  'kanji-writing distractors are random kanji',
  'src/lib/checkpoint.ts kanjiWritingQuestion() (`readingAt` only knows one-kanji ruby groups) and homophoneKanji()',
  'Same-reading kanji are offered only when the kanji has its own furigana group; examples write compounds as one group ({宿題|しゅくだい}), so for compounds the generator falls back to a random kanji of the level. Random kanji are 86–92% of all wrong options (N5 5,745 of 6,408; N1 24,520 of 26,640) and 95–98% for compound words. Real questions (seed 42): 宿題 → 夏題 / 汚題 / 六題; 高校 → 昼校 / 高婦 / 高遊; 場所 → 過所 / 軒所 / 席所; 環境 → 戦境 / 環導 / 環磁; 介護 → 貨護 / 仏護 / 験護. JLPT kanji-writing items use kanji with the same reading or a similar shape; these can be answered by recognising one kanji. In the kanji drill, kanjiInWordWritingQuestion() has the related problem that the drilled kanji is the same in all four options in N5 13 of 79, N4 20 of 106, N3 76 of 318, N2 63 of 213, N1 142 of 501 questions, so the question does not test that kanji.',
  'Split the reading of a compound per kanji (per-kanji ruby in the example data, or the on/kun table in src/data/kanji as scripts/review/lib/seg.ts chunk() does) and build candidates per kanji: kanji of this and easier levels with the same on-reading first, then kanji sharing a component; use a random kanji only when fewer than three such candidates exist. In kanjiInWordWritingQuestion() always replace the drilled kanji in at least two of the three wrong options.',
)

add(
  'major',
  'all',
  'word-in-context distractors: wrong word class, or a second word that fits',
  'src/lib/checkpoint.ts contextQuestion() → pickDistractors(…, { differentTopic: true }); posGroup() in src/lib/questions.ts',
  'The blank is cut out of the word\'s ordinary example sentence and the wrong options are words of the same broad group from other topics. (1) The group mixes word classes, so many options are ruled out by grammar alone: measured with scripts/review/context.ts, 30.9% of N5 wrong options are another word class than the answer (51% of N5 questions have at least one, 325 of 2,072 have three), N4 9.9%, N3 5.5%, N2 7.7%, N1 4.5%: い-adjective answer with な-adjective or pre-noun options (「日本語の新聞はまだ（　）です」 難しい / どんな; 「（　）なことを言われて」 生意気 / すまない), noun answer with pronouns, numbers and counters (「（　）は二十歳になります」 来年 / 万; 「（　）の高いアルコール」 濃度 / 〜滴), adverb answer with nouns (万一 / 骨 / 地). Affix entries are shown as options with the wave dash (〜滴, 〜着, 〜がち, あくる〜, 〜通). (2) The sentences were not written as test items, so in short N5 sentences another option often fits: in a hand check of 40 N5 questions 6 had a second acceptable option — 「私は歌がとても（　）です」 下手 / 大好き; 「冬の夜は（　）です」 長い / 大好き; 「好きな（　）は何ですか」 食べ物 / かばん; 「すみません、私の（　）を知りませんか」 めがね / レコード; 「今日の（　）は自分で作りました」 お弁当 / かばん; 「（　）は何がいいですか」 飲み物 / かばん (N4 about 2 of 40; N3–N1 none found in 70). Nine words also have the answer printed elsewhere in the sentence (see the minor finding on repeated words). Samples: out/questions.json → contextSamplesForHandReview.',
  'In contextQuestion(): never use an entry containing 〜 as an option; require the same fine word class as the answer (い-adjective / な-adjective / pre-noun adjectival / する-noun when the blank is followed by する・し・さ / plain noun / counter or number / pronoun / adverb) before falling back; prefer options from the SAME topic tag when they are not on the synonym exclusion list, so that they are plausible. For N5 and N4 do not cut blanks from arbitrary examples: mark the examples that are safe as cloze items (a `cloze: true` flag after review) or write dedicated context items in content/<level>/checkpoint as was done for paraphrase and usage, and draw only from those in the checkpoint and mock exam.',
)

add(
  'major',
  'all',
  'typed answers: the romaji the site shows is rejected',
  'src/lib/kana.ts checkReading() / normalizeKana() (wanakana toHiragana); typed vocabulary and conjugation questions',
  'With "show romaji" on, the site prints Hepburn romaji made by wanakana toRomaji(), but typing that romaji back does not give the stored kana. づ / ぢ: 片付ける is shown as "katazukeru", which converts to かたずける and is marked wrong (46 typed vocabulary words: 小包, 三日月, 縮む, 力強い, 金槌 …; 気付く "kizuku", 基づく, 缶詰, 言葉遣い). Small っ before ち: 熱中 "netchuu" → ねtちゅう, 合致 "gatchi" → がtち. Together 442 typed conjugation questions reject the site\'s own romaji and 256 reject Hepburn zu / ji. 41 words need an apostrophe the learner is never told about (金曜日 "kinyoubi" → きにょうび, 範囲 "hani" → はに, 権威, 田園, 単一), and ローマ字 needs "ro-maji" ("roomaji" is rejected). The answer is counted as a miss (SRS lapse and Mistakes list) although the learner knows the reading. Lists: out/questions.json → issues["typed.vocab.rejectsSiteRomaji"], ["typed.conj.rejectsSiteRomaji"], ["typed.vocab.rejectsHepburnZuJi"], ["typed.conj.rejectsHepburnZuJi"], ["typed.vocab.needsApostrophe"].',
  'In checkReading() also accept the round trip of the site\'s own romaji: `const viaRomaji = normalizeKana(toRomaji(reading)); if (typed === viaRomaji || typed === normalizeKana(toRomaji(reading).replace(/\'/g, ""))) return true` (covers zu / ji for づ / ぢ, "tch", and ん before a vowel or y without the apostrophe), and for katakana words accept a doubled vowel for ー. Show the correct kana in the feedback when the match came through this path, and mention the apostrophe and "du / di" in the typing hint (q.type.hint).',
)

add(
  'major',
  'all',
  'Mistakes list shows blank rows for kanji and topic-quiz items',
  'src/pages/Mistakes.tsx MistakesList (row renderer: `id.includes("#") ? ConjItemRow : v ? VocabCard : g ? GrammarRow : null`); Session summary of missed items in Review / Mistakes sessions',
  'Wrong answers in the kanji drill and in topic quizzes are recorded under the kanji id / quiz-question id, and the list keeps them (isKnownItem() accepts kanji and quiz ids) and counts them on the "Practise" button, but the row renderer only knows conjugation, vocabulary and grammar ids. Such a mistake appears as a row with only "missed n×" and "Remove" and no content, so the learner cannot see what was missed. The practice session itself works (buildMistakesSession uses lookup.other), and a correct answer there removes the entry.',
  'Render a KanjiRow (character, readings, meaning) when all.kanji has the id and a QuizRow (question prompt with its answer) when all.quiz has it; pass the same renderer as `renderMissed` to the Review and Mistakes sessions. Add a component test with one id of each kind.',
)

add(
  'major',
  'all',
  'study path: the conjugation step of N4–N1 does not complete',
  'src/lib/path.ts stepProgress() case "conjugation" (`conj:<level>` in done) and stepHref() ("/conjugation"); src/pages/ConjDrill.tsx line 292; src/store/drill.ts DEFAULT_DRILL.levels = ["N5"]',
  'Every level\'s path has one conjugation step (at N1 it is the second step of the first stage). The step is complete only when `conj:<level>` is in `done`, and the drill marks `conj:<l>` for the levels ticked in the drill options, which default to N5 only. The step links to the reference page /conjugation with no level. An N4–N1 learner who follows the step and passes the drill with the default options gets `conj:N5`; the path step stays open, and because nextStep() returns the first incomplete step, the "next step" on the home page stays on it until the learner works out that the level must be ticked in the drill options. Nothing on the page says so.',
  'Link the step to the drill with the level (`/conjugation/drill?level=N4`), preselect that level in the drill for this run, and call markDone(doneKey.conj(level)) for the level of the link when the 80% mark is reached; or simpler: in stepProgress() treat the step as complete when any `conj:*` key at this level or a harder one is in `done`. Add a test in tests/modules.test.ts for an N4 path with default drill settings.',
)

add(
  'major',
  'all',
  'a failed save freezes the practice session and the import',
  'src/store/progress.ts (zustand persist, default localStorage); src/components/Session.tsx record(); src/pages/Settings.tsx importFile()',
  'persist calls localStorage.setItem inside every `set`. When the browser refuses the write (quota full, storage disabled or blocked) the exception leaves the action. Verified with scripts/review/logic.ts quota: useProgress.getState().answer() throws QuotaExceededError (the answer is in memory, nothing is saved). In Session.record() answer() runs before setResults / setFeedback, so no feedback appears and the question stays on screen; each further click schedules the card again in memory (two more clicks: interval 6 days). replace() throws the same way, so importFile() ends in an unhandled promise rejection with no message and nothing saved. The learner is never told that progress is not being saved. The progress JSON grows with every word, grammar point, kanji and conjugation form studied and shares the localStorage quota of the origin with anything else served from the same origin.',
  'Give persist a storage wrapper: `storage: createJSONStorage(() => safeStorage)` where safeStorage.setItem catches the error, sets a "not saved" flag in a small store and returns; show a banner ("Progress cannot be saved on this device — export a backup") while the flag is set. In Session.record() call setResults / setFeedback before answer(), and wrap importFile() in try / catch with an error message. Add tests with a localStorage whose setItem throws.',
)

add(
  'major',
  'all',
  'unreadable or unexpected saved progress is dropped or crashes the app',
  'src/store/progress.ts persist options ({ name, version: 1 }: no `migrate`, no `merge`, no validation); src/App.tsx (no error boundary)',
  'Verified with scripts/review/logic.ts: (1) corrupt — a truncated JSON string under jlpt.progress.v1 is ignored without notice, the app starts empty and the first answer overwrites the old text, so nothing can be recovered; (2) shape — valid JSON of the wrong shape is loaded as is ({ cards: null, unlocked: "N5" }), and dueIds(cards) in the layout then throws "Cannot convert undefined or null to object"; with no error boundary every page is blank and the Settings page (export / reset) cannot be reached; (3) version — a save with another persist version is discarded ("couldn\'t be migrated since no migrate function was provided") and overwritten by the next write, so the first release that raises `version` wipes every learner\'s progress unless a migrate function is added at the same time. The settings store has a `merge`; the progress store has none.',
  'Add `merge: (saved, current) => …` that validates the saved state with the zod schema already used for import (ExportSchema.shape.progress) and falls back field by field to EMPTY_PROGRESS; before discarding or replacing an unreadable or other-version save, copy the raw text to `jlpt.progress.v1.backup-<date>` and offer it on the Settings page; add a `migrate` function now (identity for version 1) so that a later version bump cannot silently drop data; wrap the routes in an error boundary whose fallback offers "export raw data" and "reset". Add tests for the three cases.',
)

add(
  'major',
  'all',
  'two open tabs overwrite each other\'s progress',
  'src/store/progress.ts (persist writes the whole state; no `storage` event listener)',
  'Each tab keeps its own copy of the progress from the moment it was opened and writes the whole object on every answer. Verified with scripts/review/logic.ts: after another tab saved a new card and an unlocked level, the next answer in this tab saved a state without them (saved cards: a, c; unlocked: N5). A learner who leaves the site open in a second tab or in an installed copy and studies in both loses whatever the other one recorded, including a passed checkpoint.',
  'Listen for the `storage` event on PROGRESS_KEY and call `useProgress.persist.rehydrate()` (zustand\'s documented pattern), and also rehydrate on `visibilitychange` when the tab becomes visible; optionally merge per card (keep the card with the later due date / higher reps) instead of replacing.',
)

add(
  'major',
  'all',
  'important logic without tests',
  'tests/ (9 files, 225 tests, all passing)',
  'No test imports the progress store, so answer(), the Mistakes actions, recordCheckpoint() (unlock and badge), markDone() (best score), replace() and reset(), and all persistence behaviour are untested; the same-day scheduling fault, the storage faults and the two-tab overwrite above were found by scripts/review/logic.ts, not by the suite. Also untested: contextQuestion(), kanjiWritingQuestion(), vocabTypeQuestion() / the accept list, matchQuestion(), the conjugation path step, checkReading() against the romaji the site prints, the Session and Test components (order of recording and feedback, timer), and import validation limits (ease 1.0, fractional intervals and a due date 9e15 days away are accepted). The test "makes plausible wrong readings" passes although 11–26% of kanji-reading questions contain an impossible reading, and no test checks that a wrong option is not another correct reading or spelling.',
  'Add tests/store.test.ts (the flows of scripts/review/logic.ts: new card → answers → schedule; wrong → Mistakes → practise → cleared; checkpoint 70% → unlock; placement → unlock; export → reset → import; storage that throws; corrupt, wrong-shape and other-version saves) and a content test that runs the key and uniqueness checks of scripts/review/questions.ts (answer key re-derived from the source; no wrong option that is the listed reading, an `alt` spelling or a `readings` entry) over every item of every level.',
)

// =====================================================================================
// minor
// =====================================================================================

add(
  'minor',
  'all',
  'streak ignores tests, reading and listening',
  'src/store/progress.ts answer() is the only writer of `days`; src/components/Test.tsx, src/pages/Checkpoint.tsx, Mock.tsx, Placement.tsx, Skills.tsx never call it',
  'The daily streak counts answers given in practice sessions only. A day spent on a checkpoint, a full mock exam, the placement test, or reading / listening practice records nothing in `days`, so the streak on the home page breaks although the learner studied.',
  'Add a `touchDay(n = 1)` action that only increments `days[dayKey()]` and call it when a test is finished (Test onFinish) and when a reading or listening item is answered.',
)

add(
  'minor',
  'all',
  'ease never recovers; first miss counts as a lapse',
  'src/lib/srs.ts review() / gradeFromAnswer()',
  'A right answer is grade 4 (ease +0) and a wrong one grade 1 (ease −0.54), so ease only falls unless the learner presses "easy" on a flashcard: after two wrong answers ever the ease is 1.42, after three 1.3, and it stays there (intervals 1 → 6 → 8 → 10 → 13 → 17 days, verified in scripts/review/logic.ts). A word answered wrong the first time it is ever shown already gets lapses 1 and the ease penalty.',
  'Grade a wrong answer as 2 (−0.32), do not lower ease or count a lapse when the card is new (reps 0 and no previous successful review), and let a correct typed answer or a correct answer on an overdue card count as grade 5 (+0.1) so that ease can climb back.',
)

add(
  'minor',
  'all',
  'the answer is printed elsewhere in the sentence',
  'src/lib/checkpoint.ts kanjiReadingQuestion(), kanjiWritingQuestion(), contextQuestion(); data: examples that repeat the word',
  'When the example repeats the word or its kanji, only the first occurrence is blanked or stripped of furigana. Kanji reading: the second occurrence keeps its furigana, which gives the answer (16 words: n2-v-0405 関西 「関西出身…関西弁」, n2-v-0823 書籍, n1-v-0288 原子, n1-v-1401 推理, n3-v-2065 棟, n3-v-0130 上, n2-v-0093 〜部, n2-v-0052 〜女, n2-v-0084 〜道, n4-v-0384 押し入れ …). Kanji writing: the same 16 words show the kanji in the sentence. Word in context: 9 words have the answer in the sentence (「（　）出身の同僚は、今でも関西弁で話します」, 「水素（　）二つと酸素原子一つ」, 「（　）小説を読みながら、犯人が誰かを推理する」, 「A（　）とB棟」, 「紙の（　）より、電子書籍」, n2-v-0235 円周 / 円周率, n3-v-1343 田 / 田植え). Lists: out/questions.json → issues["kanjiRead.readingLeaked"], ["context.answerVisibleInSentence"], ["kanjiWrite.kanjiVisibleElsewhere"] (sameGroup: true).',
  'In the three generators return undefined (skip the word) when the target text occurs more than once in example.ja or when another furigana group of the sentence has the same base as a group of the target; or rewrite the 16 examples so the word appears once.',
)

add(
  'minor',
  'all',
  'the same word in two questions of one test',
  'src/lib/checkpoint.ts buildCheckpoint(); src/lib/mock.ts (mock builder)',
  'Sections draw their words independently. In 24 of 300 generated checkpoints and 14 of 200 mock exams one vocabulary item was used twice (kanji reading + conjugation, context + usage, kanji reading + usage), e.g. N4 n4-v-0418 in context and usage, n4-v-0287 通う in kanji reading and usage. The second question can show the reading or the meaning asked by the first.',
  'Keep one Set of used item ids for the whole test and skip a candidate whose id is already in it (the usage and conjugation sections are filled last and have enough candidates).',
)

add(
  'minor',
  'all',
  'kanji that are never practised in a word',
  'src/lib/kanjiDrill.ts buildKanjiSession() / kanjiQuestionForId()',
  'A kanji with no usable compound in the vocabulary gets only the meaning question in its lesson and in reviews: N4 60, N3 49, N2 154 and N1 731 kanji (none at N5). For those kanji "learned" means one correct meaning choice out of four.',
  'Fall back to compounds from easier levels and to a reading question built from the kanji\'s own on / kun readings (choose the reading that this kanji has), so that every kanji gets at least one reading question.',
)

add(
  'minor',
  'all',
  'longestStreak() breaks at clock changes in UTC+0 time zones',
  'src/lib/streak.ts longestStreak() (`Math.round(new Date(y, m - 1, d, 12).getTime() / DAY_MS)`)',
  'Local noon is exactly x.5 days in UTC during winter time in Europe/London, Dublin and Lisbon and x.458 in summer time, so the rounded day number repeats or skips at the change. Verified with scripts/review/logic.ts london: ten days in a row across 29 March 2026 give 6, across 25 October 2026 give 5 (currentStreak gives 10). The function is exported and tested but not used by any page yet.',
  'Use a calendar day number that does not depend on the time zone: `Date.UTC(y, m - 1, d) / DAY_MS`. Add the London case to tests/srs.test.ts (set process.env.TZ in the test).',
)

add(
  'minor',
  'all',
  'path completion rules are uneven',
  'src/lib/path.ts stepProgress() (finished(), flag(), learned()); src/pages/Mock.tsx line 107; src/pages/Skills.tsx lines 207 and 276',
  'A listening item is marked done on the first answer even when it is wrong (markDone(id, 0)), a reading passage with any score, and the mock-exam step whatever the result, while vocabulary, grammar, topic and conjugation steps need 80%. Because "learned" is reps >= 1 and one wrong answer sets reps to 0, a finished vocabulary / grammar / kanji step reopens when the learner later misses enough of its items in review, and the home page\'s "next step" jumps back to it.',
  'Count a reading / listening item as done for the path only when its best score is at least 80 (listening: answered correctly), keep the mock step as "taken" but show the score next to it, and for lesson steps use "ever learned" (store a `seen` flag or use lapses + reps) or remember completed step keys in `done` so that a completed step stays completed.',
)

add(
  'minor',
  'all',
  'test timer counts ticks instead of using a deadline',
  'src/components/Test.tsx line 45 (`setInterval(() => setLeft((s) => s - 1), 1000)`)',
  'The remaining time is decreased once per interval callback. Browsers throttle or suspend timers in background tabs and on locked phones, so the clock of a 105-minute N2 section stops while the tab is hidden and the section can last much longer than the time shown. A reload during a mock exam also loses the run (there is no saved state for a test in progress).',
  'Store the deadline (`Date.now() + minutes * 60_000`) when the section starts and compute `left = Math.max(0, Math.round((deadline - Date.now()) / 1000))` on every tick and on `visibilitychange`; keep the run (seed, answers, section, deadline) in sessionStorage so that a reload resumes it.',
)

add(
  'minor',
  'all',
  'import accepts values the app never produces; drill options are not in the backup',
  'src/lib/backup.ts ExportSchema (cardSchema); src/pages/Settings.tsx exportFile(); src/components/Layout.tsx and src/pages/Home.tsx badges',
  'The round trip export → reset → import restores all seven progress fields and the display settings (verified). Validation is looser than the app\'s own rules: ease 1.0 (below the 1.3 floor), an interval of 2.5 days and a due day of 9007199254740991 are accepted. The conjugation-drill options (jlpt.drill.v1) are not exported. The "due" and "mistakes" badges in the layout and on the home page count every stored id, while the Review and Mistakes pages filter with isKnownItem(), so after importing a file with ids that no longer exist the badge shows a number the page cannot show.',
  'cardSchema: `ef: z.number().min(1.3).max(5)`, `iv: z.number().int().min(0).max(36500)`, `due` within 100 years of today; add `drill` to the export (optional on import); compute both badges with the same isKnownItem() filter the pages use.',
)

// ---------- write ----------
const result = {
  module: 'exercises',
  level: 'all',
  unit: 'generated questions and logic paths checked',
  checked: generated + LOGIC_CHECKS,
  generatedQuestions: totals,
  findings: f,
}
mkdirSync(new URL('./out/findings/', here), { recursive: true })
writeFileSync(new URL('./out/findings/exercises.json', here), JSON.stringify(result, null, 2) + '\n')
const n = (s) => f.filter((x) => x.severity === s).length
console.log(`wrote out/findings/exercises.json: checked ${result.checked} (${generated} questions + ${LOGIC_CHECKS} logic checks); critical ${n('critical')}, major ${n('major')}, minor ${n('minor')}`)
