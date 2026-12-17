import type { CSSProperties } from "react";
import { applyTerritoryLayout, parseTerritoryLayout } from "@/content/territory-layout";
import layoutSource from "@/content/territory-layout.json";
import { territoryBoundary, territoryObjects } from "@/content/territory-map";
import { fitsMapSource } from "@/content/season-media";
import { getSeasonMedia } from "@/server/cms/season";
import { MapArt, terrainOverview } from "./map-art";
import { MapBuildings } from "./map-buildings";
import { TerritoryMap } from "./territory-map";

const layout = parseTerritoryLayout(layoutSource);
const objects = applyTerritoryLayout(territoryObjects, layout);
export const mapTitle = "Карта комплекса";

export async function TerritoryContent({ mini = false }: { mini?: boolean }) {
  const asset = await getSeasonMedia("map");
  const terrain = asset && fitsMapSource(asset) ? asset.src : undefined;
  const overview = terrain ? terrainOverview(terrain) : undefined;
  // The backdrop outside the SVG reuses the same image as the terrain layer.
  const backdrop: (CSSProperties & Record<`--map-season-${string}`, string>) | undefined = terrain
    ? {
      "--map-season-terrain": `url(${JSON.stringify(terrain)})`,
      "--map-season-overview": `url(${JSON.stringify(overview)})`,
    }
    : undefined;
  return (
    <main className="territory-frame" id="territory-content" style={backdrop}>
      <TerritoryMap objects={objects} mini={mini} intro={
        <header className="territory-intro">
          <h1>{mapTitle}</h1>
          <p>Дома и места отдыха в дубовой роще</p>
        </header>
      }>
        <MapArt boundary={territoryBoundary} terrain={terrain} overview={overview} />
        <MapBuildings objects={territoryObjects} illustrations={layout.illustrations} />
      </TerritoryMap>
    </main>
  );
}
