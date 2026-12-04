import { Suspense } from 'react';
import { AuthenticatedPage } from '../components/AuthenticatedPage';
import SupplierWorkspace from './SupplierWorkspace';

export default function Page() {
  return (
    <Suspense fallback={<p className="p-6">Checking your account…</p>}>
      <AuthenticatedPage roles={['ADMIN', 'SUPPLIER']}>
        <SupplierWorkspace />
      </AuthenticatedPage>
    </Suspense>
  );
}
