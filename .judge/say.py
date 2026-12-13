src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
edit('scripts/judge/candidates.ts',
 ("/**\n * May a word be a wrong option in a sentence with a blank?",
  """/** Can a made-up reading be said at all? よっ and けっります cannot: no one would pick them. */
export const sayable = (kana: string): boolean => !/[っッ](?![かきくけこさしすせそたちつてとぱぴぷぺぽカキクケコサシスセソタチツテトパピプペポ])|^[んっゃゅょンッャュョー]|[゛゜]/.test(kana)

/**
 * May a word be a wrong option in a sentence with a blank?"""))
edit('scripts/judge/apply.ts',
 ("      const kr = keep(d.kr, 'abcde', KEEP.kr)\n","      const kr = keep(d.kr, 'abcde', 9).filter(sayable).slice(0, KEEP.kr)\n"),
 ("      const w = keep(r.w, L, KEEP.ko)\n","      const w = keep(r.w, L, 9).filter(sayable).slice(0, KEEP.ko)\n"),
 ("import { ctxFor, neverInContext, taughtWords }","import { ctxFor, neverInContext, sayable, taughtWords }"))
