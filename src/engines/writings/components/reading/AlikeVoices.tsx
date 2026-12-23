import { useTranslation } from '@/i18n/useTranslation';
import type { DialogueAnchor } from '@/engines/writings/voice/dialogue';
import type { PairTrait, VoicePair } from '@/engines/writings/voice/similarity';
import type { VoiceReport } from '@/services/voice/report';
import { fill, quoted, smallButton } from './copy';

const SHOWN = 6;

/** Characters who speak alike, with the figures side by side and the lines the other could say. */
export default function AlikeVoices({ report, onOpenLine }: { report: VoiceReport; onOpenLine: (writingId: string, anchor: DialogueAnchor) => void }) {
  const { t, locale } = useTranslation();
  const { pairs, tooFew } = report.similarity;
  const name = (id: string) => report.titles[id] ?? id;
  const alike = pairs.filter((pair) => pair.alike);
  const value = (trait: PairTrait, side: 'a' | 'b') => {
    const raw = trait[side];
    if (trait.key === 'address') return raw === '' ? '—' : raw === 'mixed' ? t('alike.mixed') : t(`charVoice.address.${raw}`);
    if (trait.key === 'catchphrases') return raw === '' ? '—' : quoted(String(raw), locale);
    return typeof raw === 'number' ? raw.toLocaleString(locale) : raw;
  };
  const pairView = (pair: VoicePair) => (
    <li key={`${pair.aId}>${pair.bId}`} data-testid="voice-pair" data-alike={pair.alike} className="py-1.5">
      <details open={pair.alike}>
        <summary className="cursor-pointer text-[12px] text-text-primary">{fill(t('alike.pair'), { a: name(pair.aId), b: name(pair.bId) })}{pair.alike ? <strong className="ml-1 font-semibold">{t('alike.same')}</strong> : <span className="ml-1 text-[11px] text-text-dim">{Math.round(pair.accuracy * 100)} %</span>}</summary>
        <p className="mt-1 text-[11px] text-text-muted">{fill(t('alike.accuracy'), { n: Math.round(pair.accuracy * 100), total: pair.judged })}</p>
        <table className="mt-1 w-full text-[11px]">
          <thead><tr className="text-left text-text-dim"><th /><th className="font-normal">{name(pair.aId)}</th><th className="font-normal">{name(pair.bId)}</th></tr></thead>
          <tbody>
            {pair.traits.map((trait) => (
              <tr key={trait.key} data-close={trait.close} className={trait.close ? 'text-text-primary' : 'text-text-dim'}>
                <th scope="row" className="py-0.5 pr-2 text-left font-normal text-text-muted">{t(`alike.trait.${trait.key}`)}</th>
                <td className="pr-2 tabular-nums" colSpan={trait.key === 'function' ? 2 : 1}>{value(trait, 'a')}</td>
                {trait.key !== 'function' && <td className="tabular-nums">{value(trait, 'b')}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {pair.alike && pair.swaps.length > 0 && (
          <>
            <p className="mt-1.5 text-[11px] text-text-dim">{t('alike.swaps')}</p>
            <ul className="space-y-0.5">
              {pair.swaps.slice(0, SHOWN).map((swap) => {
                const line = report.lines.find(({ id }) => id === swap.lineId);
                return line && <li key={swap.lineId} className="flex items-baseline justify-between gap-2 text-[11px] text-text-muted"><span className="min-w-0"><span className="font-serif text-text-primary">{line.text}</span> <span className="text-text-dim">{fill(t('alike.saidBy'), { name: name(swap.speakerId) })}</span></span>{line.writingId && line.anchor && <button type="button" className={smallButton} onClick={() => onOpenLine(line.writingId!, line.anchor!)}>{t('charVoice.openLine')}</button>}</li>;
              })}
            </ul>
          </>
        )}
      </details>
    </li>
  );
  return (
    <div className="space-y-2" data-testid="voice-alike">
      {pairs.length > 0 && !alike.length && <p className="text-[11px] text-text-dim">{t('alike.none')}</p>}
      <ul className="divide-y divide-border">{pairs.slice(0, 20).map(pairView)}</ul>
      {tooFew.length > 0 && <p className="text-[11px] text-text-dim">{fill(t('alike.tooFew'), { names: tooFew.map((row) => `${name(row.characterId)} (${row.lines})`).join(', ') })}</p>}
    </div>
  );
}
