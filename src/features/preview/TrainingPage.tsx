import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/ui/primitives';

export default function StubPage(_props: { param: string | null }) {
  return (
    <Page>
      <PageHeader title="Training" subtitle="In Arbeit" />
    </Page>
  );
}
