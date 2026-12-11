import { getPestTreatmentGuidance } from '@/agrismart/lib/pestTreatmentGuidance';
import { useLanguage } from '@/agrismart/i18n';

export function PestTreatmentAdvice({ label }: { label: string }) {
  const treatment = getPestTreatmentGuidance(label);
  const { t } = useLanguage();

  return (
    <div className="mt-3 rounded-lg border border-primary-100 bg-white p-3">
      <p className="text-xs font-semibold text-neutral-700">{t('Treatment guidance (screening only)')}</p>
      {treatment.activeIngredient ? (
        <p className="mt-2 text-sm text-neutral-700">
          <span className="font-semibold">{t('Potential active ingredient to verify:')}</span>{' '}
          {treatment.activeIngredient}
        </p>
      ) : (
        <p className="mt-2 text-sm font-semibold text-neutral-700">{t('No specific active ingredient suggested')}</p>
      )}
      <p className="mt-1 text-xs leading-5 text-neutral-600">{t(treatment.guidance)}</p>
      {treatment.registryUrl && (
        <a
          href={treatment.registryUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block text-xs font-medium text-primary-700 underline"
        >
          {t('Check India’s registered pesticide list')}
        </a>
      )}
    </div>
  );
}
