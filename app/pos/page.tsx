import { Suspense } from 'react';
import { AuthenticatedPage } from '../components/AuthenticatedPage';
import RegisterWorkspace from './RegisterWorkspace';

export default function Page() {
  return <Suspense fallback={<p className="p-6">Checking your account…</p>}><AuthenticatedPage roles={['ADMIN', 'MANAGER', 'CASHIER']}><RegisterWorkspace /></AuthenticatedPage></Suspense>;
}
