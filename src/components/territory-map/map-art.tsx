import { mapSourceSize } from "@/content/season-media";
import type { Point } from "@/content/territory-view";

export function MapArt({ boundary, terrain }: { boundary: readonly Point[]; terrain?: string }) {
  return (
    <g className="map-art" data-map-layer="terrain" aria-hidden="true">
      <foreignObject x="0" y="0" width="906" height="876">
        <picture className="territory-terrain">
          {!terrain && <>
            <source media="(max-width: 670px)" srcSet="/art/territory/grove-640.avif" />
            <source media="(max-width: 1199px)" srcSet="/art/territory/grove-960.avif" />
          </>}
          <img src={terrain ?? "/art/territory/grove-1254.avif"} width={mapSourceSize} height={mapSourceSize} alt="" fetchPriority="high" />
        </picture>
      </foreignObject>
      <polygon className="map-boundary" points={boundary.map((point) => point.join(",")).join(" ")} />
    </g>
  );
}
