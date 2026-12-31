import { requireChatGPTUser } from '../../chatgpt-auth';
import AdminHeader from '../admin-header';
import Modes from './modes';
import Studio from './studio';
import './studio.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'AI Prompt Studio | RADAS Admin' };

export default async function Page() {
  await requireChatGPTUser('/admin/prompt');
  return (
    <>
      <AdminHeader active="prompt" />
      <Modes />
      <Studio />
    </>
  );
}

