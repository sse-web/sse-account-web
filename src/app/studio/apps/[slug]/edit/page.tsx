import { AppForm } from "@/components/studio/AppForm";

export default async function EditStudioAppPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AppForm editSlug={decodeURIComponent(slug)} />;
}
