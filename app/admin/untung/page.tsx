import { requireChatGPTUser } from '../../chatgpt-auth';
import { owner } from '../../../lib/content';
import AdminHeader from '../admin-header';
import Calculator from './calculator';
import './profit.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Untung Shopee | RADAS Admin' };

export default async function Page() {
  await requireChatGPTUser('/admin/untung');
  if (!await owner()) return <p>Akses pemilik sahaja.</p>;

  // Sen per bottle: oil, bottle, sticker and mailer. Shipping nets to zero.
  const unitCost = 500 + 100 + 10 + 10;
  return <>
    <AdminHeader active="profit" />
    <main className="profit">
      <section>
        <small>DHAB GOLD · 30 ML</small>
        <h1>Untung Shopee</h1>
        <p>Masukkan jumlah selepas potongan Shopee dan voucher. Untuk beberapa pesanan, campurkan bayaran dan kira semua botol.</p>
        <Calculator unitCost={unitCost} />
        <p>Anggaran sebelum kos iklan dan komisen tambahan yang belum ditolak. Kiraan tidak disimpan.</p>
      </section>
    </main>
  </>;
}
