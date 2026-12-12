import type { CSSProperties } from "react";
import { applyTerritoryLayout, parseTerritoryLayout } from "@/content/territory-layout";
import layoutSource from "@/content/territory-layout.json";
import { territoryBoundary, territoryObjects } from "@/content/territory-map";
import { fitsMapSource } from "@/content/season-media";
import { getSeasonMedia } from "@/server/cms/season";
import { MapArt } from "./map-art";
import { MapBuildings } from "./map-buildings";
import { TerritoryMap } from "./territory-map";

const layout = parseTerritoryLayout(layoutSource);
const objects = applyTerritoryLayout(territoryObjects, layout);
export const mapTitle = "Карта комплекса";

export async function TerritoryContent({ mini = false }: { mini?: boolean }) {
  const asset = await getSeasonMedia("map");
  const terrain = asset && fitsMapSource(asset) ? asset.src : undefined;
  // The backdrop outside the SVG reuses the same image as the terrain layer.
  const backdrop: (CSSProperties & { "--map-grove": string }) | undefined = terrain
    ? { "--map-grove": `url(${JSON.stringify(terrain)})` }
    : undefined;
  return (
    <main className="territory-frame" id="territory-content" style={backdrop}>
      <TerritoryMap objects={objects} mini={mini} intro={
        <header className="territory-intro">
          <h1>{mapTitle}</h1>
          <p>Дома и места отдыха в дубовой роще</p>
        </header>
      }>
        <MapArt boundary={territoryBoundary} terrain={terrain} />
        <MapBuildings objects={territoryObjects} illustrations={layout.illustrations} />
      </TerritoryMap>
    </main>
  );
}
