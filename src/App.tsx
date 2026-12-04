import { useAppLanguage } from './lib/language';
import { useDisplayContext, triggerHaptic } from './lib/context';

export default function App() {
  const { language, setLanguage, t } = useAppLanguage();
  const { context, layoutMode } = useDisplayContext();

  return (
    <div className="min-h-dvh w-full bg-[#F2F2F2] text-[#0F172A] flex justify-center">
      <main className="w-full max-w-[680px] px-[calc(20*var(--u))] py-[calc(32*var(--u))] flex flex-col justify-between">
        <section className="animate-mk-enter bg-white rounded-[calc(20*var(--u))] p-[calc(24*var(--u))] border border-[#E2E8F0]">
          <div className="inline-flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] py-[calc(6*var(--u))] rounded-full bg-[#276BF2]/10 text-[#276BF2] text-[calc(12*var(--u))] font-semibold mb-[calc(16*var(--u))]">
            <span className="w-[calc(8*var(--u))] h-[calc(8*var(--u))] rounded-full bg-[#276BF2]" />
            <span>{t.appName} • {t.tagline}</span>
          </div>

          <h1 className="text-[calc(24*var(--u))] font-bold tracking-tight text-[#0F172A] mb-[calc(8*var(--u))]">
            {language === 'id'
              ? 'Pondasi MyKas Berhasil Ter-deploy!'
              : 'MyKas Foundation Deployed Successfully!'}
          </h1>

          <p className="text-[calc(14*var(--u))] text-[#64748B] leading-relaxed mb-[calc(20*var(--u))]">
            {language === 'id'
              ? 'Design System, skala responsif Mobile + PWA, isolasi konteks tampilan, dan sistem dua bahasa sudah aktif.'
              : 'Design System, Mobile + PWA responsive scale, display context isolation, and bilingual engine are active.'}
          </p>

          <div className="rounded-[calc(14*var(--u))] bg-[#F2F2F2] p-[calc(14*var(--u))] space-y-[calc(6*var(--u))] text-[calc(13*var(--u))] mb-[calc(20*var(--u))]">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Display Context</span>
              <span className="font-semibold text-[#0F172A]">{context}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Layout Mode</span>
              <span className="font-semibold text-[#276BF2]">{layoutMode}</span>
            </div>
          </div>

          <div className="flex gap-[calc(10*var(--u))]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                setLanguage('id');
              }}
              className={`flex-1 py-[calc(12*var(--u))] rounded-[calc(12*var(--u))] text-[calc(13*var(--u))] font-semibold transition-transform active:scale-[0.98] ${
                language === 'id'
                  ? 'bg-[#276BF2] text-white'
                  : 'bg-[#F2F2F2] text-[#0F172A]'
              }`}
            >
              Bahasa Indonesia
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                setLanguage('en');
              }}
              className={`flex-1 py-[calc(12*var(--u))] rounded-[calc(12*var(--u))] text-[calc(13*var(--u))] font-semibold transition-transform active:scale-[0.98] ${
                language === 'en'
                  ? 'bg-[#276BF2] text-white'
                  : 'bg-[#F2F2F2] text-[#0F172A]'
              }`}
            >
              English
            </button>
          </div>
        </section>

        <footer className="text-center text-[calc(12*var(--u))] text-[#64748B] pt-[calc(24*var(--u))]">
          {t.appName} — Gelombang 1 Ready
        </footer>
      </main>
    </div>
  );
}
