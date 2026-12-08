import { SvgForm } from "@/components/studio/SvgForm";

export default async function EditSvgPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <SvgForm editSlug={decodeURIComponent(slug)} />;
}
