import './modes.css';

export default function Modes({ motion = false }: { motion?: boolean }) {
  return (
    <nav className="prompt-modes" aria-label="Mod studio">
      <a href="/admin/prompt" aria-current={!motion ? 'page' : undefined}>
        AI Video Prompt
      </a>
      <a href="/admin/prompt/motion" aria-current={motion ? 'page' : undefined}>
        Motion Studio
      </a>
    </nav>
  );
}
