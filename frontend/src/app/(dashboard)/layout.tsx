import { Suspense } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';

export default function AppDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={null}>
      <DashboardLayout>{children}</DashboardLayout>
    </Suspense>
  );
}
