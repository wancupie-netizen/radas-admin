import { ArrowLeft, ClipboardList, Pencil, Plus } from 'lucide-react';
import { buildSummary, type SummaryInput } from '../../../lib/prompt-summary';
import { CopyButton } from './copy-button';

type Props = {
  data: SummaryInput;
  children: React.ReactNode;
  saving?: boolean;
  edit?: (step: number, target?: string) => void;
  restart?: () => void;
};

export function Summary({ data, edit, restart, children, saving }: Props) {
  const { sections, all } = buildSummary(data);
  return (
    <div className="ps-summary">
      <div className="ps-head">
        <div>
          <h2>
            <ClipboardList />
            Rumusan
          </h2>
          {children}
        </div>
        <CopyButton text={all} label="Salin semua" primary />
      </div>
      {sections.map(({ title, text, copy, step, target }) => (
        <section key={title} aria-label={title}>
          <div className="ps-head">
            <h2>{title}</h2>
            <div className="ps-row">
              {edit && (
                <button
                  disabled={saving}
                  type="button"
                  aria-label={'Edit ' + title}
                  onClick={() => edit(step, target)}
                >
                  <Pencil />
                  Edit
                </button>
              )}
              <CopyButton text={copy ?? text} label={copy ? 'Salin skrip penuh' : 'Salin'} />
            </div>
          </div>
          <div className="ps-summary-text">{text}</div>
        </section>
      ))}
      {edit && restart && (
        <div className="ps-head">
          <button disabled={saving} type="button" onClick={() => edit(4)}>
            <ArrowLeft />
            Kembali ke posting
          </button>
          <button type="button" disabled={saving} onClick={restart}>
            <Plus />
            Produk baharu
          </button>
        </div>
      )}
    </div>
  );
}
