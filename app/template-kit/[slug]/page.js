import { access } from "node:fs/promises";
import path from "node:path";
import { notFound, redirect } from "next/navigation";

export default async function TemplateKitSlugPage({ params }) {
  const { slug } = params;
  const localFile = path.join(process.cwd(), "public", "template-kit", slug, "index.html");

  try {
    await access(localFile);
  } catch {
    notFound();
  }

  redirect(`/template-kit/${slug}/index.html`);
}
