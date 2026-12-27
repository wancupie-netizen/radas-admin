import { useState } from 'react';
import { Check, Clipboard } from 'lucide-react';

export function CopyButton({
  text,
  label,
  primary,
}: {
  text: string;
  label: string;
  primary?: boolean;
}) {
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Disalin');
    } catch {
      setMessage('Pilih teks dan salin secara manual');
    }
    setTimeout(() => setMessage(''), 2500);
  }
  return (
    <button
      type="button"
      className={primary ? 'ps-primary' : undefined}
      disabled={!text.trim()}
      onClick={copy}
      aria-live="polite"
    >
      {message === 'Disalin' ? <Check /> : <Clipboard />}
      {message || label}
    </button>
  );
}
