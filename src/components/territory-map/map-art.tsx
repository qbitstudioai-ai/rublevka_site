import { getImageProps } from "next/image";
import { mapSourceSize } from "@/content/season-media";
import type { Point } from "@/content/territory-view";

export const mobileTerrainMedia = "(max-width: 670px) and (max-resolution: 2dppx)";

export function terrainOverview(terrain: string) {
  const { props } = getImageProps({ src: terrain, width: 640, height: 640, alt: "", quality: 82 });
  return props.srcSet?.split(" ")[0] ?? terrain;
}

export function MapArt({ boundary, terrain, overview }: {
  boundary: readonly Point[]; terrain?: string; overview?: string;
}) {
  return (
    <g className="map-art" data-map-layer="terrain" aria-hidden="true">
      <foreignObject x="0" y="0" width="906" height="876">
        <picture className="territory-terrain">
          {overview && <source media={mobileTerrainMedia} srcSet={overview} data-map-overview={mobileTerrainMedia} />}
          {!terrain && <>
            <source media="(max-width: 670px)" srcSet="/art/territory/grove-640.avif" data-map-overview="(max-width: 670px)" />
            <source media="(max-width: 1199px)" srcSet="/art/territory/grove-960.avif" data-map-overview="(max-width: 1199px)" />
          </>}
          <img src={terrain ?? "/art/territory/grove-1254.avif"} width={mapSourceSize} height={mapSourceSize} alt="" fetchPriority="high" decoding="async" />
        </picture>
      </foreignObject>
      <polygon className="map-boundary" points={boundary.map((point) => point.join(",")).join(" ")} />
    </g>
  );
}
