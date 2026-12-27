import { requireChatGPTUser } from '../../chatgpt-auth';
import AdminHeader from '../admin-header';
import Studio from './studio';
import '../prompt/studio.css';
import './ads.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'AI Ads Studio | RADAS Admin' };

export default async function Page() {
  await requireChatGPTUser('/admin/ads');
  return (
    <>
      <AdminHeader active="ads" />
      <Studio />
    </>
  );
}
