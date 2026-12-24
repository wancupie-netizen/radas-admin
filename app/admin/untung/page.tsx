import { history, save, unitCost } from './ledger';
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

  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  const rows = await history();
  return <>
    <AdminHeader active="profit" />
    <main className="profit">
      <section>
        <small>DHAB GOLD · 30 ML</small>
        <h1>Untung Shopee</h1>
        <p>Masukkan jumlah selepas potongan Shopee dan voucher. Untuk beberapa pesanan, campurkan bayaran dan kira semua botol.</p>
        <Calculator unitCost={unitCost} today={today} initial={rows} saveAction={save} />
        <p>Anggaran sebelum kos iklan dan komisen tambahan yang belum ditolak.</p>
      </section>
    </main>
  </>;
}
