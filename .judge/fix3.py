# -*- coding: utf-8 -*-
"""Third round: the three questions that still had an option somebody could argue for."""
exec(open('.judge/fix1.py',encoding='utf-8').read())
fill('n2-g-110',1,{'っこない':'たて'})
q('n5-q-conjunctions-10',{'しかし':'まだ'},explain=(
 'では takes up what the customer said and moves on to a new suggestion. どうして asks "why", とても means "very", and まだ means "still"; none of them can start this sentence.',
 '「では」承接客人的話，接著提出新的建議。「どうして」是問『為什麼』，「とても」是『非常』，「まだ」是『還』，都不能放在這句話的開頭。'))
q('n5-q-ending-particles-07',{'か':'へ'},explain=(
 'You are telling your friend something they do not know, so よ. を, に and へ mark nouns and cannot end a sentence.',
 '你是在告訴朋友他不知道的事，所以用「よ」。「を」「に」「へ」都要接在名詞後面，不能放在句尾。'))
save()
