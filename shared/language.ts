import { francAll } from "franc-min";
import { LANGUAGES } from "../src/constants/languages.ts";
const languages = new Set(LANGUAGES.map(language => language.code));

const simplified = /[这为个说国学开车书语汉门见东时实经对现后从与体发电认]/u;
const traditional = /[這為個說國學開車書語漢門見東時實經對現後從與體發電認]/u;
const iso: Record<string, string> = {
  eng:"en", spa:"es", fra:"fr", por:"pt", ita:"it", deu:"de", nld:"nl", rus:"ru", ukr:"uk",
  arb:"ar", pes:"fa", hin:"hi", ben:"bn", tur:"tr", ind:"id", vie:"vi", pol:"pl", swe:"sv",
  ron:"ro", ces:"cs", tha:"th", heb:"he", ell:"el", fin:"fi", nor:"no", dan:"da", hun:"hu",
  jpn:"ja", kor:"ko", cmn:"zh-CN", fil:"fil", urd:"ur", cat:"ca", bul:"bg", tam:"ta", tel:"te",
};
export function detectLanguage(original: string): string | null {
  const value = original.normalize("NFKC").replace(/https?:\/\/\S+/g, "").slice(0, 2000);
  if (/\p{Script=Hiragana}|\p{Script=Katakana}/u.test(value)) return "ja";
  if (/\p{Script=Hangul}/u.test(value)) return "ko";
  if ((value.match(/\p{Script=Han}/gu)?.length ?? 0) >= 4) {
    if (traditional.test(value) && !simplified.test(value)) return "zh-TW";
    if (simplified.test(value)) return "zh-CN";
    return null;
  }
  if ((value.match(/\p{L}/gu)?.length ?? 0) < 10) return null;
  const [best, runner] = francAll(value, { minLength: 10 });
  const code = iso[best?.[0]];
  return code && languages.has(code) && (!runner || best[1] - runner[1] >= 0.035) ? code : null;
}
