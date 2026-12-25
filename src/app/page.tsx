import { Suspense } from 'react';
import { App } from '@/components/app';

export default function Page() {
  return <div className="phone"><Suspense><App /></Suspense></div>;
}
