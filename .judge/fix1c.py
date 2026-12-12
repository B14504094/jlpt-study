# -*- coding: utf-8 -*-
exec(open('.judge/fix1.py',encoding='utf-8').read())
fill('n5-g-014',2,{'します':'するました','しません':'しませんた'},furigana='{学校|がっこう}で{勉強|べんきょう}を（　）。',en='I studied at school.',zhHant='我在學校念了書。')
q('n5-q-conjunctions-06',{'高いですだから、おいしいです。':'{高|たか}いですそして、おいしいです。'},
  explain=("けど joins two halves directly after です. しかし and そして start a new sentence, so they cannot hang on です the way けど does.","「けど」可以直接接在「です」後面，把前後兩句連起來。「しかし」和「そして」要放在新句子的開頭，不能像「けど」那樣接在「です」後面。"))
save()
