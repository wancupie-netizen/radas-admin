import { requireChatGPTUser } from '../../../chatgpt-auth';
import AdminHeader from '../../admin-header';
import Modes from '../modes';
import Workspace from './workspace';
import './motion.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Motion Studio | RADAS Admin' };

export default async function Page() {
  await requireChatGPTUser('/admin/prompt/motion');
  return (
    <>
      <AdminHeader active="prompt" />
      <Modes motion />
      <Workspace />
    </>
  );
}
