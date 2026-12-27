import { logout } from './login/actions';
import './admin-header.css';

export default function AdminHeader({
  active,
}: {
  active: 'products' | 'traffic' | 'profit' | 'prompt' | 'ads';
}) {
  return (
    <header className="radas-admin-header">
      <a className="radas-admin-brand" href="/admin">
        RADAS <span>ADMIN</span>
      </a>

      <nav className="radas-admin-nav" aria-label="Admin">
        <a
          href="/admin"
          aria-current={active === 'products' ? 'page' : undefined}
        >
          Urus Produk
        </a>
        <a
          href="/admin/traffic"
          aria-current={active === 'traffic' ? 'page' : undefined}
        >
          Statistik Trafik
        </a>
        <a href="/admin/untung" aria-current={active === 'profit' ? 'page' : undefined}>
          Untung Shopee
        </a>
        <a href="/admin/prompt" aria-current={active === 'prompt' ? 'page' : undefined}>
          AI Prompt Studio
        </a>
        <a href="/admin/ads" aria-current={active === 'ads' ? 'page' : undefined}>
          AI Ads Studio
        </a>
      </nav>

      <form action={logout} className="radas-admin-logout">
        <button type="submit">Log Keluar</button>
      </form>
    </header>
  );
}