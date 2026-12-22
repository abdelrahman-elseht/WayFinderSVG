'use client';

import { useRef } from 'react';
import { X } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { useDialogFocus } from './useDialogFocus';

export type TransitionChoice = {
  /** The type itself: all lifts, or all escalators that run the visitor's way, are one choice. */
  transitionId: 'elevator' | 'escalator';
  type: 'elevator' | 'escalator';
  /** Shown when there is only one of it. */
  name: string;
  available: boolean;
  /** What a closure does to this choice: another way, or why it cannot be chosen now. */
  note?: string;
};

const copy = {
  en: {
    title: 'Choose a floor transition',
    description: 'Start at {start} and choose how to reach {destination}.',
    escalator: 'Escalator route',
    elevator: 'Lift route',
    access: 'Public access and step-free suitability are unverified.',
    unavailable: 'No mapped route to this destination',
    cancel: 'Cancel',
    close: 'Close route choice',
  },
  ar: {
    title: 'اختر وسيلة الانتقال بين الطوابق',
    description: 'ابدأ من {start} واختر طريقة الوصول إلى {destination}.',
    escalator: 'المسار عبر السلم المتحرك',
    elevator: 'المسار عبر المصعد',
    access: 'إمكانية الدخول والاستخدام دون درج غير مؤكدة.',
    unavailable: 'لا يوجد مسار مرسوم إلى هذه الوجهة',
    cancel: 'إلغاء',
    close: 'إغلاق خيارات المسار',
  },
} satisfies Record<Language, Record<string, string>>;

type Props = {
  language: Language;
  options: TransitionChoice[];
  startLabel: string;
  destinationFloor: string;
  onChoose: (transitionId: TransitionChoice['transitionId']) => void;
  onClose: () => void;
};

export function TransitionChoiceDialog({ language, options, startLabel, destinationFloor, onChoose, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const labels = copy[language];

  useDialogFocus(closeRef, onClose);

  return <div className="transition-choice-backdrop" role="presentation" onMouseDown={event => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section className="transition-choice-dialog" role="dialog" aria-modal="true"
      aria-labelledby="transition-choice-title" aria-describedby="transition-choice-description"
      data-testid="transition-choice-dialog" onMouseDown={event => event.stopPropagation()}>
      <header className="transition-choice-header">
        <div>
          <h2 id="transition-choice-title">{labels.title}</h2>
          <p id="transition-choice-description">{labels.description.replace('{start}', startLabel).replace('{destination}', destinationFloor)}</p>
        </div>
        <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label={labels.close}>
          <X size={20} />
        </button>
      </header>
      <div className="transition-choice-options">
        {options.map(option => {
          const escalator = option.type === 'escalator';
          return <button key={option.transitionId} type="button" className="transition-choice-option"
            disabled={!option.available}
            data-testid={`transition-choice-${option.type}`} onClick={() => onChoose(option.transitionId)}>
            {/* The map's own 3D model, rendered once by scripts/assets/render-transition-icons.mjs; decorative because the label says it. */}
            <img className="transition-choice-art" src={escalator ? '/transition/escalator.webp' : '/transition/elevator.webp'} alt="" width={640} height={400} decoding="async" draggable={false} />
            <span className="transition-choice-copy">
              <strong>{escalator ? labels.escalator : labels.elevator}</strong>
              {option.name && <small>{option.name}</small>}
              {option.note ? <small className="transition-choice-unavailable" data-testid={`transition-note-${option.type}`}>{option.note}</small>
                : !option.available && <small className="transition-choice-unavailable">{labels.unavailable}</small>}
            </span>
          </button>;
        })}
      </div>
      <p className="transition-choice-access-note">{labels.access}</p>
      <button type="button" className="text-button transition-choice-cancel" onClick={onClose}>{labels.cancel}</button>
    </section>
  </div>;
}
