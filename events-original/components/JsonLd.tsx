import { serializeGraph } from "../lib/shared/published-metadata";

export function JsonLd({ nodes }: { nodes: readonly object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeGraph(nodes) }} />;
}
